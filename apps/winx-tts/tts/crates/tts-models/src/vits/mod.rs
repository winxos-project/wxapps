//! Modelo VITS (camino de inferencia).
//!
//! Mapea a: `TTS/tts/models/vits.py` (`Vits.inference`).
//!
//! Pipeline de `infer`:
//! 1. `text_encoder(tokens) -> (m_p, logs_p, x_mask)`
//! 2. `duration_predictor(x) -> log_durations` -> duraciones enteras
//! 3. length regulator: expandir `m_p`, `logs_p` a frames segun duraciones
//! 4. `z_p = m_p + exp(logs_p) * noise * noise_scale`
//! 5. `z = flow.reverse(z_p, y_mask, g)`
//! 6. `waveform = decoder(z * y_mask, g)`
//!
//! ESQUELETO (ROADMAP Fase 4): firmas fijadas, cuerpos numericos pendientes.
//! No verificado aun contra la API exacta de candle.

pub mod decoder;
pub mod duration_predictor;
pub mod flow;
pub mod text_encoder;

use candle_core::{Device, DType, Result, Tensor};
use candle_nn::VarBuilder;
use tts_core::config::VitsArgs;

use decoder::HifiGanGenerator;
use duration_predictor::DurationPredictor;
use flow::ResidualCouplingBlocks;
use text_encoder::TextEncoder;

/// Parametros de sintesis (equivalen a los kwargs de `Vits.inference`).
#[derive(Debug, Clone)]
pub struct VitsSynthesisOptions {
    /// Escala de duracion (>1 = mas lento).
    pub length_scale: f32,
    /// Escala de ruido del prior (`noise_scale`).
    pub noise_scale: f32,
    /// Escala de ruido del stochastic duration predictor (`noise_scale_w`).
    pub noise_scale_dp: f32,
    /// Hablante (multi-speaker); `None` en single-speaker.
    pub speaker_id: Option<usize>,
    /// Semilla del RNG de muestreo.
    pub seed: u64,
}

impl Default for VitsSynthesisOptions {
    fn default() -> Self {
        Self {
            length_scale: 1.0,
            noise_scale: 0.667,
            noise_scale_dp: 0.8,
            speaker_id: None,
            seed: 0,
        }
    }
}

/// Modelo VITS cargado para inferencia.
pub struct VitsModel {
    cfg: VitsArgs,
    device: Device,
    text_encoder: TextEncoder,
    duration_predictor: DurationPredictor,
    flow: ResidualCouplingBlocks,
    decoder: HifiGanGenerator,
    /// Embedding de hablante (solo multi-speaker).
    speaker_emb: Option<candle_nn::Embedding>,
}

impl VitsModel {
    /// Carga el modelo desde un `VarBuilder` (safetensors) y su config.
    ///
    /// Prefijos de pesos esperados (ver `docs/coqui-mapping.md`):
    /// `text_encoder.*`, `duration_predictor.*`, `flow.*`,
    /// `waveform_decoder.*`, `emb_g.*` (speaker).
    pub fn load(vb: VarBuilder, cfg: &VitsArgs, device: &Device) -> Result<Self> {
        let text_encoder = TextEncoder::load(vb.pp("text_encoder"), cfg)?;
        let duration_predictor =
            DurationPredictor::load(vb.pp("duration_predictor"), cfg)?;
        let flow = ResidualCouplingBlocks::load(vb.pp("flow"), cfg)?;
        let decoder = HifiGanGenerator::load(vb.pp("waveform_decoder"), cfg)?;
        let speaker_emb = if cfg.num_speakers > 1 && cfg.speaker_embedding_channels > 0 {
            Some(candle_nn::embedding(
                cfg.num_speakers,
                cfg.speaker_embedding_channels,
                vb.pp("emb_g"),
            )?)
        } else {
            None
        };
        Ok(Self {
            cfg: cfg.clone(),
            device: device.clone(),
            text_encoder,
            duration_predictor,
            flow,
            decoder,
            speaker_emb,
        })
    }

    /// Sintetiza una waveform (f32, [-1,1], shape `[n_samples]`) a partir de IDs.
    pub fn infer(&self, tokens: &[i64], opts: &VitsSynthesisOptions) -> Result<Tensor> {
        let _ = &self.cfg;
        let device = &self.device;
        let t_text = tokens.len();
        let x = Tensor::from_vec(tokens.to_vec(), (1, t_text), device)?;

        let g = self.speaker_g(opts)?;
        let g_ref = g.as_ref();

        // 1) Text encoder → hidden + prior (m_p, logs_p) + máscara.
        let (x_hidden, m_p, logs_p, x_mask) = self.text_encoder.forward(&x, g_ref)?;

        // 2) Duración por token → enteros.
        let logw = self
            .duration_predictor
            .forward(&x_hidden, &x_mask, g_ref, opts.noise_scale_dp)?; // [1, 1, T_text]
        let logw_vec: Vec<f32> = logw.flatten_all()?.to_vec1()?;
        let durations = crate::ops::durations_from_logw(&logw_vec, opts.length_scale);
        let t_frames = crate::ops::total_frames(&durations);
        if t_frames == 0 {
            return Tensor::zeros((1,), DType::F32, device);
        }

        // 3) Alineación monotónica `path` [1, T_text, T_frames] y expansión del prior
        //    (length regulator): m_p_f = m_p · path, igual para logs_p.
        let (tt, tf, path_data) = crate::ops::generate_path(&durations);
        let path = Tensor::from_vec(path_data, (1, tt, tf), device)?;
        let m_p_f = m_p.matmul(&path)?; // [1, C, T_frames]
        let logs_p_f = logs_p.matmul(&path)?; // [1, C, T_frames]
        let y_mask = Tensor::ones((1, 1, t_frames), DType::F32, device)?;

        // 4) Muestreo del prior: z_p = m_p + noise * exp(logs_p) * noise_scale.
        let c = m_p_f.dim(1)?;
        let noise_vec = crate::ops::gaussian_noise(opts.seed, c * t_frames);
        let noise = Tensor::from_vec(noise_vec, (1, c, t_frames), device)?;
        let std = logs_p_f.exp()?;
        let term = noise.broadcast_mul(&std)?.affine(opts.noise_scale as f64, 0.0)?;
        let z_p = m_p_f.broadcast_add(&term)?;

        // 5) Flow inverso, 6) decoder (HiFi-GAN).
        let z = self.flow.reverse(&z_p, &y_mask, g_ref)?;
        let o = self.decoder.forward(&z.broadcast_mul(&y_mask)?, g_ref)?; // [1, 1, n_samples]
        o.flatten_all()
    }

    /// Embedding de hablante `g` (`[1, C, 1]`) o `None`.
    fn speaker_g(&self, opts: &VitsSynthesisOptions) -> Result<Option<Tensor>> {
        match (&self.speaker_emb, opts.speaker_id) {
            (Some(emb), Some(sid)) => {
                let idx = Tensor::new(&[sid as u32], &self.device)?;
                let g = emb.forward(&idx)?; // [1, C]
                Ok(Some(g.unsqueeze(2)?)) // [1, C, 1]
            }
            _ => Ok(None),
        }
    }
}

use candle_nn::Module as _;
