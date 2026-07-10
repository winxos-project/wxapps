//! Tipos de error del motor.

use thiserror::Error;

/// Error principal del motor TTS.
#[derive(Debug, Error)]
pub enum TtsError {
    #[error("E/S: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON: {0}")]
    Json(#[from] serde_json::Error),

    #[error("audio (wav): {0}")]
    Wav(#[from] hound::Error),

    #[error("tensores (candle): {0}")]
    Tensor(#[from] candle_core::Error),

    /// Config invalida o incompleta.
    #[error("config: {0}")]
    Config(String),

    /// Falta un tensor o tiene shape inesperado al cargar pesos.
    #[error("pesos: {0}")]
    Weights(String),

    /// Entrada de texto/tokenizacion invalida.
    #[error("texto: {0}")]
    Text(String),

    /// Error de reproduccion/salida de audio (reproductor del sistema).
    #[error("audio: {0}")]
    Audio(String),

    /// Funcionalidad aun no portada (mapea a una fase del ROADMAP).
    #[error("no implementado todavia: {0}")]
    NotImplemented(&'static str),
}

/// Alias de resultado del crate.
pub type Result<T> = std::result::Result<T, TtsError>;
