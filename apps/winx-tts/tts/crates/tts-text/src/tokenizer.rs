//! Tokenizer: texto -> IDs. Modulo std-only (depende solo de `symbols`).
//!
//! Mapea a: `TTS/tts/utils/text/tokenizer.py` (`TTSTokenizer.text_to_ids`).

use crate::symbols::Vocabulary;

/// Politica ante caracteres fuera del vocabulario.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OnUnknown {
    /// Ignorar el caracter (comportamiento por defecto de Coqui).
    Skip,
    /// Devolver error indicando el caracter problematico.
    Error,
}

/// Tokenizer configurable.
#[derive(Debug, Clone)]
pub struct Tokenizer {
    vocab: Vocabulary,
    /// Intercalar el token blank entre simbolos (VITS `add_blank`).
    add_blank: bool,
    on_unknown: OnUnknown,
}

impl Tokenizer {
    pub fn new(vocab: Vocabulary, add_blank: bool, on_unknown: OnUnknown) -> Self {
        Self {
            vocab,
            add_blank,
            on_unknown,
        }
    }

    pub fn vocab(&self) -> &Vocabulary {
        &self.vocab
    }

    /// Convierte texto (ya normalizado por un cleaner) en IDs.
    ///
    /// Si `add_blank`, intercala el blank: `[b, t0, b, t1, ..., tn, b]`
    /// (equivalente a `intersperse` de Coqui).
    pub fn text_to_ids(&self, text: &str) -> Result<Vec<i64>, String> {
        let mut ids: Vec<i64> = Vec::with_capacity(text.len());
        for ch in text.chars() {
            let s = ch.to_string();
            match self.vocab.id_of(&s) {
                Some(id) => ids.push(id as i64),
                None => match self.on_unknown {
                    OnUnknown::Skip => {}
                    OnUnknown::Error => {
                        return Err(format!("caracter fuera de vocabulario: {ch:?}"));
                    }
                },
            }
        }

        if self.add_blank {
            let blank = self
                .vocab
                .blank_id()
                .or_else(|| self.vocab.pad_id())
                .ok_or_else(|| {
                    "add_blank activo pero el vocabulario no define blank ni pad".to_string()
                })? as i64;
            ids = intersperse(&ids, blank);
        }
        Ok(ids)
    }
}

/// `[token, s0, token, s1, ..., sn, token]`.
fn intersperse(seq: &[i64], token: i64) -> Vec<i64> {
    let mut out = vec![token; seq.len() * 2 + 1];
    for (i, &v) in seq.iter().enumerate() {
        out[i * 2 + 1] = v;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vocab() -> Vocabulary {
        // pad="_"(0) ! "?" a b  blank="*"
        Vocabulary::from_coqui_parts("_", "!?", "ab", "*")
    }

    #[test]
    fn sin_blank() {
        let tk = Tokenizer::new(vocab(), false, OnUnknown::Skip);
        assert_eq!(tk.text_to_ids("ab!").unwrap(), vec![3, 4, 1]);
    }

    #[test]
    fn con_blank_intercala() {
        let tk = Tokenizer::new(vocab(), true, OnUnknown::Skip);
        // blank id = 5 ; "ab" -> [3,4] -> [5,3,5,4,5]
        assert_eq!(tk.text_to_ids("ab").unwrap(), vec![5, 3, 5, 4, 5]);
    }

    #[test]
    fn unknown_skip_vs_error() {
        let tk_skip = Tokenizer::new(vocab(), false, OnUnknown::Skip);
        assert_eq!(tk_skip.text_to_ids("aXb").unwrap(), vec![3, 4]);
        let tk_err = Tokenizer::new(vocab(), false, OnUnknown::Error);
        assert!(tk_err.text_to_ids("aXb").is_err());
    }
}
