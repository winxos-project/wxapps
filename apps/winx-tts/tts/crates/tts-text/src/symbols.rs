//! Vocabulario: correspondencia simbolo <-> id. Modulo std-only.
//!
//! Mapea a: `TTS/tts/utils/text/characters.py` (`BaseCharacters`).
//!
//! El **orden** del vocabulario es critico: debe coincidir exactamente con el
//! del modelo entrenado. Por eso el camino fiable es cargar la lista ordenada
//! exportada por `tools/convert_weights.py` (`vocab.json`) en vez de
//! reconstruirla. `from_coqui_parts` reproduce el orden por defecto de Coqui
//! pero DEBE validarse contra el modelo (ver ROADMAP, Fase 2).

use std::collections::HashMap;

/// Vocabulario de tokens de texto.
#[derive(Debug, Clone)]
pub struct Vocabulary {
    id_to_token: Vec<String>,
    token_to_id: HashMap<String, usize>,
    blank_id: Option<usize>,
    pad_id: Option<usize>,
}

impl Vocabulary {
    /// Construye desde una lista ordenada de tokens (id = indice).
    pub fn from_tokens(tokens: Vec<String>) -> Self {
        let mut token_to_id = HashMap::with_capacity(tokens.len());
        for (i, t) in tokens.iter().enumerate() {
            token_to_id.insert(t.clone(), i);
        }
        Self {
            id_to_token: tokens,
            token_to_id,
            blank_id: None,
            pad_id: None,
        }
    }

    /// Reproduce el orden por defecto de Coqui:
    /// `[pad] + punctuations + characters + [blank]`.
    ///
    /// `pad`/`blank` vacios se omiten. Validar contra el modelo real.
    pub fn from_coqui_parts(pad: &str, punctuations: &str, characters: &str, blank: &str) -> Self {
        let mut tokens: Vec<String> = Vec::new();
        if !pad.is_empty() {
            tokens.push(pad.to_string());
        }
        tokens.extend(punctuations.chars().map(|c| c.to_string()));
        tokens.extend(characters.chars().map(|c| c.to_string()));
        if !blank.is_empty() {
            tokens.push(blank.to_string());
        }
        let mut v = Self::from_tokens(tokens);
        v.pad_id = if pad.is_empty() {
            None
        } else {
            v.token_to_id.get(pad).copied()
        };
        v.blank_id = if blank.is_empty() {
            None
        } else {
            v.token_to_id.get(blank).copied()
        };
        v
    }

    pub fn len(&self) -> usize {
        self.id_to_token.len()
    }

    pub fn is_empty(&self) -> bool {
        self.id_to_token.is_empty()
    }

    pub fn blank_id(&self) -> Option<usize> {
        self.blank_id
    }

    pub fn pad_id(&self) -> Option<usize> {
        self.pad_id
    }

    /// id de un token (caracter como `&str`).
    pub fn id_of(&self, token: &str) -> Option<usize> {
        self.token_to_id.get(token).copied()
    }

    /// token de un id.
    pub fn token_of(&self, id: usize) -> Option<&str> {
        self.id_to_token.get(id).map(|s| s.as_str())
    }

    /// Marca los ids de `blank`/`pad` por su token. Para vocabularios cargados
    /// desde una lista (`from_tokens`/`vocab.json`), que no conocen los tokens
    /// especiales. Tokens vacios o ausentes se dejan sin marcar.
    pub fn set_specials(&mut self, pad: &str, blank: &str) {
        if !pad.is_empty() {
            self.pad_id = self.token_to_id.get(pad).copied();
        }
        if !blank.is_empty() {
            self.blank_id = self.token_to_id.get(blank).copied();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orden_coqui_basico() {
        // pad="_", punct="!?", chars="ab", blank="<BLNK>"
        let v = Vocabulary::from_coqui_parts("_", "!?", "ab", "<BLNK>");
        assert_eq!(v.len(), 6);
        assert_eq!(v.id_of("_"), Some(0));
        assert_eq!(v.id_of("!"), Some(1));
        assert_eq!(v.id_of("?"), Some(2));
        assert_eq!(v.id_of("a"), Some(3));
        assert_eq!(v.id_of("b"), Some(4));
        assert_eq!(v.id_of("<BLNK>"), Some(5));
        assert_eq!(v.blank_id(), Some(5));
        assert_eq!(v.pad_id(), Some(0));
        assert_eq!(v.token_of(3), Some("a"));
    }
}
