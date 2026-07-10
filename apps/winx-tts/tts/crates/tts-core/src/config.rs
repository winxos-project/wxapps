//! Deserializacion del `config.json` de Coqui (subconjunto necesario para
//! inferencia VITS). Campos desconocidos se ignoran; los ausentes usan
//! valores por defecto razonables.
//!
//! Mapea a: `TTS/tts/configs/vits_config.py`, `TTS/config/shared_configs.py`.

use serde::Deserialize;
use std::path::Path;

use crate::error::{Result, TtsError};

/// Config de audio (`BaseAudioConfig` en Coqui).
#[derive(Debug, Clone, Deserialize)]
pub struct AudioConfig {
    #[serde(default = "default_sample_rate")]
    pub sample_rate: u32,
    #[serde(default = "default_fft")]
    pub fft_size: usize,
    #[serde(default = "default_win")]
    pub win_length: usize,
    #[serde(default = "default_hop")]
    pub hop_length: usize,
    #[serde(default = "default_num_mels")]
    pub num_mels: usize,
    #[serde(default)]
    pub mel_fmin: f32,
    #[serde(default = "default_mel_fmax")]
    pub mel_fmax: f32,
}

fn default_sample_rate() -> u32 {
    22_050
}
fn default_fft() -> usize {
    1024
}
fn default_win() -> usize {
    1024
}
fn default_hop() -> usize {
    256
}
fn default_num_mels() -> usize {
    80
}
fn default_mel_fmax() -> f32 {
    8_000.0
}

impl Default for AudioConfig {
    fn default() -> Self {
        Self {
            sample_rate: default_sample_rate(),
            fft_size: default_fft(),
            win_length: default_win(),
            hop_length: default_hop(),
            num_mels: default_num_mels(),
            mel_fmin: 0.0,
            mel_fmax: default_mel_fmax(),
        }
    }
}

/// Definicion del vocabulario (`characters` en `config.json`).
#[derive(Debug, Clone, Default, Deserialize)]
pub struct CharactersConfig {
    /// Lista de caracteres "normales".
    #[serde(default)]
    pub characters: String,
    /// Signos de puntuacion.
    #[serde(default)]
    pub punctuations: String,
    /// Token de padding.
    #[serde(default)]
    pub pad: String,
    /// Token de fin de secuencia.
    #[serde(default)]
    pub eos: String,
    /// Token de inicio de secuencia.
    #[serde(default)]
    pub bos: String,
    /// Token "blank" intercalado entre simbolos (VITS).
    #[serde(default)]
    pub blank: String,
    /// Si los IDs se derivan de fonemas (`true`) o caracteres (`false`).
    #[serde(default)]
    pub is_unique: bool,
}

/// Hiperparametros del modelo VITS (`model_args` en `config.json`).
///
/// Subconjunto relevante para inferencia. Se ampliara al portar cada capa
/// (ver `ROADMAP.md`, Fase 4).
#[derive(Debug, Clone, Deserialize)]
pub struct VitsArgs {
    #[serde(default = "default_hidden")]
    pub hidden_channels: usize,
    #[serde(default = "default_inter")]
    pub inter_channels: usize,
    #[serde(default = "default_filter")]
    pub filter_channels: usize,
    #[serde(default = "default_heads")]
    pub num_heads: usize,
    #[serde(default = "default_enc_layers")]
    pub num_layers: usize,
    /// Usar Stochastic Duration Predictor (true) o el determinista (false).
    #[serde(default = "default_true")]
    pub use_sdp: bool,
    /// Numero de hablantes (0/1 = single-speaker).
    #[serde(default)]
    pub num_speakers: usize,
    /// Dimension del embedding de hablante (0 = sin embedding).
    #[serde(default)]
    pub speaker_embedding_channels: usize,

    // --- Tamaño de vocabulario (lo fija el cargador desde el vocab; 0 = desconocido). ---
    #[serde(default)]
    pub num_chars: usize,

    // --- WaveNet / Flow (verificar nombres reales en config.json del modelo) ---
    #[serde(default = "default_wn_kernel")]
    pub kernel_size: usize,
    #[serde(default = "default_dilation_rate")]
    pub dilation_rate: usize,
    /// Capas WN dentro de cada coupling del flow (distinto de `num_layers` del encoder).
    #[serde(default = "default_wn_layers")]
    pub n_layers_flow: usize,
    #[serde(default = "default_n_flows")]
    pub n_flows: usize,

    // --- Duration predictor determinista ---
    #[serde(default = "default_dp_kernel")]
    pub duration_predictor_kernel_size: usize,

    // --- Decoder HiFi-GAN ---
    #[serde(default = "default_resblock_kernels")]
    pub resblock_kernel_sizes: Vec<usize>,
    #[serde(default = "default_resblock_dilations")]
    pub resblock_dilation_sizes: Vec<Vec<usize>>,
    #[serde(default = "default_upsample_rates")]
    pub upsample_rates: Vec<usize>,
    #[serde(default = "default_upsample_kernels")]
    pub upsample_kernel_sizes: Vec<usize>,
    #[serde(default = "default_upsample_init")]
    pub upsample_initial_channel: usize,
}

fn default_wn_kernel() -> usize {
    5
}
fn default_dilation_rate() -> usize {
    1
}
fn default_wn_layers() -> usize {
    4
}
fn default_n_flows() -> usize {
    4
}
fn default_dp_kernel() -> usize {
    3
}
fn default_resblock_kernels() -> Vec<usize> {
    vec![3, 7, 11]
}
fn default_resblock_dilations() -> Vec<Vec<usize>> {
    vec![vec![1, 3, 5], vec![1, 3, 5], vec![1, 3, 5]]
}
fn default_upsample_rates() -> Vec<usize> {
    vec![8, 8, 2, 2]
}
fn default_upsample_kernels() -> Vec<usize> {
    vec![16, 16, 4, 4]
}
fn default_upsample_init() -> usize {
    512
}

fn default_hidden() -> usize {
    192
}
fn default_inter() -> usize {
    192
}
fn default_filter() -> usize {
    768
}
fn default_heads() -> usize {
    2
}
fn default_enc_layers() -> usize {
    6
}
fn default_true() -> bool {
    true
}

impl Default for VitsArgs {
    fn default() -> Self {
        Self {
            hidden_channels: default_hidden(),
            inter_channels: default_inter(),
            filter_channels: default_filter(),
            num_heads: default_heads(),
            num_layers: default_enc_layers(),
            use_sdp: true,
            num_speakers: 0,
            speaker_embedding_channels: 0,
            num_chars: 0,
            kernel_size: default_wn_kernel(),
            dilation_rate: default_dilation_rate(),
            n_layers_flow: default_wn_layers(),
            n_flows: default_n_flows(),
            duration_predictor_kernel_size: default_dp_kernel(),
            resblock_kernel_sizes: default_resblock_kernels(),
            resblock_dilation_sizes: default_resblock_dilations(),
            upsample_rates: default_upsample_rates(),
            upsample_kernel_sizes: default_upsample_kernels(),
            upsample_initial_channel: default_upsample_init(),
        }
    }
}

/// Config completa de un modelo (raiz de `config.json`).
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ModelConfig {
    #[serde(default)]
    pub model: String,
    #[serde(default)]
    pub audio: AudioConfig,
    #[serde(default)]
    pub model_args: VitsArgs,
    #[serde(default)]
    pub characters: CharactersConfig,
}

impl ModelConfig {
    /// Carga y deserializa un `config.json`.
    pub fn from_json_file<P: AsRef<Path>>(path: P) -> Result<Self> {
        let path = path.as_ref();
        let data = std::fs::read_to_string(path)
            .map_err(|e| TtsError::Config(format!("no se pudo leer {}: {e}", path.display())))?;
        let cfg: ModelConfig = serde_json::from_str(&data)?;
        Ok(cfg)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_son_vits_ljspeech() {
        let a = AudioConfig::default();
        assert_eq!(a.sample_rate, 22_050);
        assert_eq!(a.hop_length, 256);
        let m = VitsArgs::default();
        assert_eq!(m.hidden_channels, 192);
        assert!(m.use_sdp);
    }

    #[test]
    fn parsea_config_parcial() {
        let json = r#"{
            "model": "vits",
            "audio": { "sample_rate": 16000, "hop_length": 200 },
            "model_args": { "num_speakers": 2, "use_sdp": false }
        }"#;
        let cfg: ModelConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.model, "vits");
        assert_eq!(cfg.audio.sample_rate, 16000);
        assert_eq!(cfg.audio.hop_length, 200);
        // campo ausente -> default
        assert_eq!(cfg.audio.fft_size, 1024);
        assert_eq!(cfg.model_args.num_speakers, 2);
        assert!(!cfg.model_args.use_sdp);
    }
}
