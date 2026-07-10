//! Normalizacion de texto ("cleaners"). Modulo std-only.
//!
//! Mapea a: `TTS/tts/utils/text/cleaners.py`.
//!
//! Implementacion parcial (MVP). Falta: expansion completa de numeros/monedas
//! y abreviaturas por idioma (ROADMAP, Fase 2). Mantener paridad con el cleaner
//! que declare el `config.json` del modelo.

/// Colapsa secuencias de espacios en blanco a un unico espacio y recorta bordes.
pub fn collapse_whitespace(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut prev_ws = false;
    for ch in text.chars() {
        if ch.is_whitespace() {
            if !prev_ws {
                out.push(' ');
            }
            prev_ws = true;
        } else {
            out.push(ch);
            prev_ws = false;
        }
    }
    out.trim().to_string()
}

/// Pasa a minusculas (ASCII + Unicode).
pub fn lowercase(text: &str) -> String {
    text.to_lowercase()
}

/// Cleaner basico: minusculas + colapsar espacios. Equivalente a
/// `basic_cleaners` de Coqui.
pub fn basic_cleaners(text: &str) -> String {
    collapse_whitespace(&lowercase(text))
}

/// Variante que conserva mayusculas (algunos modelos las usan).
pub fn collapse_only(text: &str) -> String {
    collapse_whitespace(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn colapsa_espacios() {
        assert_eq!(collapse_whitespace("  hola   mundo \t\n"), "hola mundo");
    }

    #[test]
    fn basico() {
        assert_eq!(basic_cleaners("  HOLA   Mundo "), "hola mundo");
    }
}
