// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 WinX OS Project Contributors

//! Fonemizacion: grafemas -> fonemas (IPA). Necesaria para modelos
//! phoneme-based; los character-based usan `IdentityPhonemizer`.
//!
//! Mapea a: `TTS/tts/utils/text/phonemizers/` (espeak-ng / gruut).
//!
//! `EspeakPhonemizer` invoca el binario `espeak-ng` como subproceso
//! (`espeak-ng -q --ipa=3 -v <voz> "<texto>"`), 100% local (ADR-0003). El
//! runner es inyectable (`CommandRunner`) para poder testear sin el binario y
//! para que `tts-text` no dependa de `std::process` de forma rigida.

use std::process::Command;

/// Interfaz de un fonemizador.
pub trait Phonemizer {
    /// Convierte texto en una cadena de fonemas (separados como espere el
    /// tokenizer del modelo). `lang` es un BCP-47 corto (`es`, `en`, `es_ES`…).
    fn phonemize(&self, text: &str, lang: &str) -> Result<String, String>;
}

/// Fonemizador "identidad" para modelos character-based: devuelve el texto tal
/// cual. Permite usar el mismo pipeline sin fonemizacion real.
#[derive(Debug, Default, Clone, Copy)]
pub struct IdentityPhonemizer;

impl Phonemizer for IdentityPhonemizer {
    fn phonemize(&self, text: &str, _lang: &str) -> Result<String, String> {
        Ok(text.to_string())
    }
}

/// Ejecuta `espeak-ng` (o un comando equivalente) y devuelve su `stdout`.
/// Inyectable para tests (sin el binario) y para sustituir el backend.
pub trait CommandRunner {
    /// Ejecuta `program args...`; devuelve stdout (UTF-8) o un error.
    fn run(&self, program: &str, args: &[&str]) -> Result<String, String>;
}

/// Runner real basado en `std::process::Command`.
#[derive(Debug, Default, Clone, Copy)]
pub struct SystemCommandRunner;

impl CommandRunner for SystemCommandRunner {
    fn run(&self, program: &str, args: &[&str]) -> Result<String, String> {
        let out = Command::new(program)
            .args(args)
            .output()
            .map_err(|e| format!("no se pudo ejecutar {program}: {e}"))?;
        if !out.status.success() {
            return Err(format!(
                "{program} salio con {}: {}",
                out.status,
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        String::from_utf8(out.stdout)
            .map_err(|e| format!("salida de {program} no es UTF-8: {e}"))
    }
}

/// Mapea un codigo de idioma del modelo a una voz de espeak-ng.
/// (`es_ES`→`es`, `en_US`→`en-us`, …). Acotado a lo necesario para el MVP.
fn espeak_voice(lang: &str) -> String {
    let l = lang.to_ascii_lowercase().replace('_', "-");
    match l.as_str() {
        "es" | "es-es" => "es".to_string(),
        "es-mx" | "es-419" => "es-419".to_string(),
        "en" | "en-us" => "en-us".to_string(),
        "en-gb" => "en-gb".to_string(),
        other => other.to_string(), // pasar tal cual (espeak acepta muchos)
    }
}

/// Fonemizador basado en espeak-ng (IPA). Genérico sobre el runner.
#[derive(Debug, Default, Clone)]
pub struct EspeakPhonemizer<R: CommandRunner = SystemCommandRunner> {
    runner: R,
    /// Nombre/ruta del binario (por si no está en PATH).
    program: String,
}

impl EspeakPhonemizer<SystemCommandRunner> {
    /// Usa `espeak-ng` del PATH y el runner del sistema.
    pub fn new() -> Self {
        Self {
            runner: SystemCommandRunner,
            program: "espeak-ng".to_string(),
        }
    }
}

impl<R: CommandRunner> EspeakPhonemizer<R> {
    /// Construye con un runner concreto (DI para tests / backend alternativo).
    pub fn with_runner(runner: R, program: impl Into<String>) -> Self {
        Self {
            runner,
            program: program.into(),
        }
    }

    /// Normaliza la salida de espeak: recorta y colapsa espacios.
    fn clean(raw: &str) -> String {
        raw.split_whitespace().collect::<Vec<_>>().join(" ")
    }
}

impl<R: CommandRunner> Phonemizer for EspeakPhonemizer<R> {
    fn phonemize(&self, text: &str, lang: &str) -> Result<String, String> {
        if text.trim().is_empty() {
            return Ok(String::new());
        }
        let voice = espeak_voice(lang);
        // -q: no audio; --ipa=3: IPA con separador de fonemas; --sep "": sin
        // separador extra entre fonemas (lo controla --ipa). -v: voz.
        let args = ["-q", "--ipa=3", "-v", &voice, text];
        let out = self.runner.run(&self.program, &args)?;
        Ok(Self::clean(&out))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[test]
    fn identidad_devuelve_texto() {
        assert_eq!(IdentityPhonemizer.phonemize("hola", "es").unwrap(), "hola");
    }

    #[test]
    fn mapeo_de_voz() {
        assert_eq!(espeak_voice("es_ES"), "es");
        assert_eq!(espeak_voice("en_US"), "en-us");
        assert_eq!(espeak_voice("en-GB"), "en-gb");
    }

    /// Runner falso que registra la invocación y devuelve una salida fija.
    struct MockRunner {
        out: String,
        seen: RefCell<Vec<String>>,
    }
    impl CommandRunner for MockRunner {
        fn run(&self, program: &str, args: &[&str]) -> Result<String, String> {
            let mut v = self.seen.borrow_mut();
            v.push(program.to_string());
            v.extend(args.iter().map(|s| s.to_string()));
            Ok(self.out.clone())
        }
    }

    #[test]
    fn espeak_pasa_voz_y_limpia_salida() {
        let mock = MockRunner {
            out: "  ˈo l a \n".to_string(),
            seen: RefCell::new(Vec::new()),
        };
        let ph = EspeakPhonemizer::with_runner(mock, "espeak-ng");
        let r = ph.phonemize("hola", "es_ES").unwrap();
        assert_eq!(r, "ˈo l a");
    }

    #[test]
    fn texto_vacio_no_invoca() {
        let mock = MockRunner { out: "X".into(), seen: RefCell::new(Vec::new()) };
        let ph = EspeakPhonemizer::with_runner(mock, "espeak-ng");
        assert_eq!(ph.phonemize("   ", "es").unwrap(), "");
    }

    #[test]
    fn error_del_runner_se_propaga() {
        struct Failing;
        impl CommandRunner for Failing {
            fn run(&self, _p: &str, _a: &[&str]) -> Result<String, String> {
                Err("boom".into())
            }
        }
        let ph = EspeakPhonemizer::with_runner(Failing, "espeak-ng");
        assert!(ph.phonemize("hola", "es").is_err());
    }
}
