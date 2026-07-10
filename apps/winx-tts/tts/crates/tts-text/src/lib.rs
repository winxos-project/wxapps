//! `tts-text` — frontend de texto del motor: normalizacion, vocabulario,
//! tokenizacion y (futuro) fonemizacion.

pub mod cleaners;
pub mod phonemizer;
pub mod symbols;
pub mod tokenizer;

pub use phonemizer::{
    CommandRunner, EspeakPhonemizer, IdentityPhonemizer, Phonemizer, SystemCommandRunner,
};
pub use symbols::Vocabulary;
pub use tokenizer::{OnUnknown, Tokenizer};

use tts_core::config::CharactersConfig;

/// Construye un `Vocabulary` a partir de la `CharactersConfig` de Coqui,
/// usando el orden por defecto. DEBE validarse contra el modelo (ROADMAP F2);
/// para fiabilidad, preferir cargar el `vocab.json` exportado por el converter.
pub fn vocab_from_characters(c: &CharactersConfig) -> Vocabulary {
    Vocabulary::from_coqui_parts(&c.pad, &c.punctuations, &c.characters, &c.blank)
}
