//! `tts-models` — definiciones de modelos de sintesis sobre `candle`.
//!
//! Solo **inferencia** (forward). No incluye posterior encoder, discriminadores
//! ni losses (solo se usan en entrenamiento). Primer modelo: VITS.
//!
//! Estado: ESQUELETO (ROADMAP Fase 4). Las firmas y la estructura estan fijadas;
//! los cuerpos numericos se implementan capa a capa contra volcados de Coqui.

pub mod layers;
pub mod ops;
pub mod vits;

pub use vits::{VitsModel, VitsSynthesisOptions};
