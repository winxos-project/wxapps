//! Predictor de duraciones. Dos variantes según `use_sdp`:
//! - Determinista (convs + LayerNorm) — `glow_tts/duration_predictor.py`.  **Implementado.**
//! - Stochastic Duration Predictor (flows) — `vits/stochastic_duration_predictor.py`.  **Acotado.**
//!
//! En inferencia produce, por token, log-duraciones `[B, 1, T]`.
//!
//! ⚠️ **DRAFT (ROADMAP Fase 4.3) — NO VERIFICADO** contra la API de candle.

use candle_core::{Error as CandleError, Result, Tensor};
use candle_nn::{Conv1d, Conv1dConfig, LayerNorm, Module, VarBuilder};
use tts_core::config::VitsArgs;

use crate::layers::{conv1d_1x1, leaky_relu};

pub enum DurationPredictor {
    Stochastic(StochasticDurationPredictor),
    Deterministic(DeterministicDurationPredictor),
}

impl DurationPredictor {
    pub fn load(vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        if cfg.use_sdp {
            Ok(Self::Stochastic(StochasticDurationPredictor::load(vb, cfg)?))
        } else {
            Ok(Self::Deterministic(DeterministicDurationPredictor::load(vb, cfg)?))
        }
    }

    pub fn forward(
        &self,
        x: &Tensor,
        x_mask: &Tensor,
        g: Option<&Tensor>,
        noise_scale: f32,
    ) -> Result<Tensor> {
        match self {
            Self::Stochastic(m) => m.forward(x, x_mask, g, noise_scale),
            Self::Deterministic(m) => m.forward(x, x_mask, g),
        }
    }
}

/// `LayerNorm` sobre el eje de canales para tensores `[B, C, T]`
/// (transpone a `[B, T, C]`, normaliza el último eje, retranspone).
fn channel_layer_norm(ln: &LayerNorm, x: &Tensor) -> Result<Tensor> {
    let x = x.transpose(1, 2)?.contiguous()?;
    let x = ln.forward(&x)?;
    x.transpose(1, 2)?.contiguous()
}

// ── Determinista ────────────────────────────────────────────────────────────

pub struct DeterministicDurationPredictor {
    conv_1: Conv1d,
    norm_1: LayerNorm,
    conv_2: Conv1d,
    norm_2: LayerNorm,
    proj: Conv1d,
    cond: Option<Conv1d>,
}

impl DeterministicDurationPredictor {
    pub fn load(vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        let in_c = cfg.hidden_channels;
        let filter = cfg.hidden_channels; // VITS suele usar 256; ajustar si el peso no casa
        let k = cfg.duration_predictor_kernel_size;
        let pad = k / 2;
        let conv_cfg = Conv1dConfig {
            padding: pad,
            ..Default::default()
        };
        let conv_1 = candle_nn::conv1d(in_c, filter, k, conv_cfg, vb.pp("conv_1"))?;
        let norm_1 = candle_nn::layer_norm(filter, 1e-5, vb.pp("norm_1"))?;
        let conv_2 = candle_nn::conv1d(filter, filter, k, conv_cfg, vb.pp("conv_2"))?;
        let norm_2 = candle_nn::layer_norm(filter, 1e-5, vb.pp("norm_2"))?;
        let proj = conv1d_1x1(filter, 1, vb.pp("proj"))?;
        let cond = if cfg.speaker_embedding_channels > 0 {
            Some(conv1d_1x1(cfg.speaker_embedding_channels, in_c, vb.pp("cond"))?)
        } else {
            None
        };
        Ok(Self {
            conv_1,
            norm_1,
            conv_2,
            norm_2,
            proj,
            cond,
        })
    }

    pub fn forward(&self, x: &Tensor, x_mask: &Tensor, g: Option<&Tensor>) -> Result<Tensor> {
        let mut x = x.clone();
        if let (Some(cond), Some(g)) = (&self.cond, g) {
            x = x.broadcast_add(&cond.forward(g)?)?;
        }
        let x = self.conv_1.forward(&x.broadcast_mul(x_mask)?)?;
        let x = leaky_relu(&x, 0.1)?; // Coqui usa ReLU; LeakyReLU es aproximación benigna
        let x = channel_layer_norm(&self.norm_1, &x)?;
        let x = self.conv_2.forward(&x.broadcast_mul(x_mask)?)?;
        let x = leaky_relu(&x, 0.1)?;
        let x = channel_layer_norm(&self.norm_2, &x)?;
        let x = self.proj.forward(&x.broadcast_mul(x_mask)?)?;
        x.broadcast_mul(x_mask) // [B, 1, T] log-duraciones
    }
}

// ── Stochastic (acotado) ─────────────────────────────────────────────────────

pub struct StochasticDurationPredictor {
    // pre, convs (DDSConv), flows (log-flow + coupling), post_*, cond …
    // Estructura compleja; portado pendiente (ROADMAP Fase 4.3b).
    _cfg: VitsArgs,
}

impl StochasticDurationPredictor {
    pub fn load(_vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        // TODO(4.3b): cargar pre/convs/flows/post/cond del SDP.
        Ok(Self { _cfg: cfg.clone() })
    }

    pub fn forward(
        &self,
        _x: &Tensor,
        _x_mask: &Tensor,
        _g: Option<&Tensor>,
        _noise_scale: f32,
    ) -> Result<Tensor> {
        // El SDP en reversa muestrea z~N(0,I)*noise_scale y lo pasa por los flows
        // inversos (DDSConv + log-flow). Port pendiente; ver Coqui
        // `stochastic_duration_predictor.py::forward(reverse=True)`.
        Err(CandleError::Msg(
            "Stochastic Duration Predictor (use_sdp=true) aún no portado — \
             usar un modelo con use_sdp=false o implementar ROADMAP 4.3b"
                .into(),
        ))
    }
}
