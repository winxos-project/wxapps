//! `tts-core` — fundamentos del motor: errores, configuracion, audio y device.
//!
//! Sin lógica de modelo (vive en `tts-models`) ni de texto (`tts-text`).

pub mod audio;
pub mod config;
pub mod device;
pub mod error;

pub use config::{AudioConfig, CharactersConfig, ModelConfig, VitsArgs};
pub use device::DeviceKind;
pub use error::{Result, TtsError};
