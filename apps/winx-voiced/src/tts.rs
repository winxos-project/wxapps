// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// TTS step for winx-voiced (ADR-0085): turns a text reply into WAV bytes via
// the **winx-tts** engine, so the dispatch layer can return/push the audio to
// the ESP32-S3-JarWinX satellites (ROADMAP winx-tts W1, compat doc
// `apps/winx-tts/tts/docs/COMPATIBILIDAD-ESP32S3-JarWinX.md`).
//
// winx-tts (MPL-2.0) se invoca como **subproceso del CLI `tts`** (mismo patrón
// que el bridge usaba con Piper) para mantener la frontera de licencia con este
// binario MIT (W6) y aislar el proceso. El `TtsEngine` es inyectable para tests.
//
// El WAV resultante es PCM16 mono con cabecera canónica de 44 bytes; el firmware
// del ESP32 salta esos 44 bytes y reproduce a un I2S de rate fijo, por eso se
// fuerza `--sample-rate` al rate del dispositivo.

use std::process::Command;

/// Sintetiza texto a **bytes WAV** (PCM16 mono). Seam para tests.
pub trait TtsEngine {
    fn synthesize(&self, text: &str) -> anyhow::Result<Vec<u8>>;
}

/// Configuración del paso TTS (sección `[tts]` de `voice.toml` + env).
#[derive(Debug, Clone)]
pub struct TtsConfig {
    /// Binario del motor (PATH o ruta). Por defecto `tts`.
    pub bin: String,
    /// Directorio del modelo de voz (config.json + model.safetensors).
    pub model_dir: Option<String>,
    /// Rate de salida en Hz para el I2S del satélite (0 = rate del modelo).
    pub sample_rate: u32,
}

impl Default for TtsConfig {
    fn default() -> Self {
        Self { bin: "tts".to_owned(), model_dir: None, sample_rate: 0 }
    }
}

impl TtsConfig {
    /// Aplica overrides de entorno: `WINX_TTS_BIN`, `WINX_TTS_VOICE_DIR`,
    /// `WINX_TTS_SAMPLE_RATE`.
    pub fn with_env(mut self) -> Self {
        if let Ok(b) = std::env::var("WINX_TTS_BIN") {
            if !b.is_empty() {
                self.bin = b;
            }
        }
        if let Ok(d) = std::env::var("WINX_TTS_VOICE_DIR") {
            if !d.is_empty() {
                self.model_dir = Some(d);
            }
        }
        if let Ok(r) = std::env::var("WINX_TTS_SAMPLE_RATE") {
            if let Ok(n) = r.parse::<u32>() {
                self.sample_rate = n;
            }
        }
        self
    }
}

/// Lee la sección `[tts]` de un `voice.toml` (mismo estilo minimalista que
/// `policy::parse_config`; sin dependencia `toml`).
pub fn parse_tts_config(text: &str) -> TtsConfig {
    let mut cfg = TtsConfig::default();
    let mut section = String::new();
    for raw in text.lines() {
        let line = raw.split('#').next().unwrap_or("").trim();
        if line.is_empty() {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].trim().to_string();
            continue;
        }
        if section != "tts" || !line.contains('=') {
            continue;
        }
        let mut it = line.splitn(2, '=');
        let key = it.next().unwrap_or("").trim();
        let val = it
            .next()
            .unwrap_or("")
            .trim()
            .trim_matches(|c| c == '"' || c == '\'')
            .to_string();
        match key {
            "bin" if !val.is_empty() => cfg.bin = val,
            "model_dir" if !val.is_empty() => cfg.model_dir = Some(val),
            "sample_rate" => cfg.sample_rate = val.parse().unwrap_or(0),
            _ => {}
        }
    }
    cfg
}

/// Carga `[tts]` desde un fichero (ruta dada o por defecto), con overrides env.
pub fn load_tts_config(path: Option<&str>) -> TtsConfig {
    let p = path
        .map(str::to_owned)
        .unwrap_or_else(crate::policy::default_config_path);
    let base = match std::fs::read_to_string(&p) {
        Ok(text) => parse_tts_config(&text),
        Err(_) => TtsConfig::default(),
    };
    base.with_env()
}

/// Motor TTS real: subproceso del CLI `tts` (winx-tts).
pub struct WinxTtsCli {
    cfg: TtsConfig,
}

impl WinxTtsCli {
    pub fn new(cfg: TtsConfig) -> Self {
        Self { cfg }
    }

    /// Ruta de salida temporal única (sin dependencia `tempfile`).
    fn temp_wav() -> std::path::PathBuf {
        use std::sync::atomic::{AtomicU64, Ordering};
        static N: AtomicU64 = AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let pid = std::process::id();
        std::env::temp_dir().join(format!("winx-voiced-tts-{pid}-{n}.wav"))
    }
}

impl TtsEngine for WinxTtsCli {
    fn synthesize(&self, text: &str) -> anyhow::Result<Vec<u8>> {
        let model_dir = self
            .cfg
            .model_dir
            .as_deref()
            .ok_or_else(|| anyhow::anyhow!("TtsConfig.model_dir no configurado (WINX_TTS_VOICE_DIR o [tts] model_dir)"))?;
        let out = Self::temp_wav();
        let mut cmd = Command::new(&self.cfg.bin);
        cmd.arg("--model-dir").arg(model_dir)
            .arg("--text").arg(text)
            .arg("--out").arg(&out);
        if self.cfg.sample_rate != 0 {
            cmd.arg("--sample-rate").arg(self.cfg.sample_rate.to_string());
        }
        let status = cmd
            .status()
            .map_err(|e| anyhow::anyhow!("no se pudo ejecutar '{}': {e}", self.cfg.bin))?;
        if !status.success() {
            let _ = std::fs::remove_file(&out);
            anyhow::bail!("{} salió con {status}", self.cfg.bin);
        }
        let bytes = std::fs::read(&out)
            .map_err(|e| anyhow::anyhow!("leyendo WAV de salida: {e}"))?;
        let _ = std::fs::remove_file(&out);
        if bytes.len() < 44 || &bytes[0..4] != b"RIFF" {
            anyhow::bail!("salida no es un WAV válido ({} bytes)", bytes.len());
        }
        Ok(bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_tts_section() {
        let c = parse_tts_config(
            "[audio]\nrouting=\"single\"\n[tts]\nbin=\"/usr/bin/tts\"\nmodel_dir=\"/voices/es\"\nsample_rate = 22050\n",
        );
        assert_eq!(c.bin, "/usr/bin/tts");
        assert_eq!(c.model_dir.as_deref(), Some("/voices/es"));
        assert_eq!(c.sample_rate, 22050);
    }

    #[test]
    fn defaults_when_no_tts_section() {
        let c = parse_tts_config("[audio]\nrouting=\"broadcast\"\n");
        assert_eq!(c.bin, "tts");
        assert!(c.model_dir.is_none());
        assert_eq!(c.sample_rate, 0);
    }

    #[test]
    fn synth_without_model_dir_errors() {
        let eng = WinxTtsCli::new(TtsConfig::default());
        assert!(eng.synthesize("hola").is_err());
    }

    #[test]
    fn synth_with_bad_bin_errors() {
        let cfg = TtsConfig {
            bin: "/winx/no-such-tts-bin".to_owned(),
            model_dir: Some("/voices/es".to_owned()),
            sample_rate: 22050,
        };
        assert!(WinxTtsCli::new(cfg).synthesize("hola").is_err());
    }

    /// Motor simulado para tests del flujo speak (sin binario real).
    pub struct MockTts(pub Vec<u8>);
    impl TtsEngine for MockTts {
        fn synthesize(&self, _t: &str) -> anyhow::Result<Vec<u8>> {
            Ok(self.0.clone())
        }
    }

    #[test]
    #[cfg(unix)]
    fn winx_tts_cli_happy_path_with_fake_bin() {
        use std::io::Write;
        use std::os::unix::fs::PermissionsExt;
        // Script falso que imita `tts`: localiza --out y escribe un WAV mínimo.
        let dir = std::env::temp_dir();
        let script = dir.join(format!("fake-tts-{}.sh", std::process::id()));
        let body = "#!/bin/sh\nout=\nwhile [ $# -gt 0 ]; do case \"$1\" in --out) out=\"$2\"; shift 2;; *) shift;; esac; done\nprintf 'RIFF0000WAVEfmt 0000000000000000data00000000' > \"$out\"\n";
        {
            let mut f = std::fs::File::create(&script).unwrap();
            f.write_all(body.as_bytes()).unwrap();
            let mut perm = f.metadata().unwrap().permissions();
            perm.set_mode(0o755);
            std::fs::set_permissions(&script, perm).unwrap();
        }
        let cfg = TtsConfig {
            bin: script.to_string_lossy().into_owned(),
            model_dir: Some("/voices/es".to_owned()),
            sample_rate: 22050,
        };
        let wav = WinxTtsCli::new(cfg).synthesize("hola mundo").unwrap();
        assert_eq!(&wav[0..4], b"RIFF");
        assert!(wav.len() >= 44 || &wav[8..12] == b"WAVE");
        let _ = std::fs::remove_file(&script);
    }

    #[test]
    fn mock_engine_returns_bytes() {
        let m = MockTts(b"RIFFxxxxWAVE".to_vec());
        assert_eq!(m.synthesize("x").unwrap(), b"RIFFxxxxWAVE");
    }
}
