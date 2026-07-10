// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! TTS — convierte texto en bytes WAV usando piper como subprocess.
//!
//! Piper lee el texto por stdin y escribe un WAV a disco.
//! Devolvemos los bytes para streamearlo al ESP32-S3.
//!
//! El daemon winx-speechd ya usa piper internamente para reproducir
//! en el PC (PipeWire).  Este módulo produce WAV *retornable* al
//! dispositivo remoto, función distinta.

use std::path::PathBuf;
use std::process::Stdio;

use anyhow::{Context, Result};
use tokio::fs;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;
use tracing::info;

pub struct Tts {
    bin:   PathBuf,
    model: PathBuf,
}

impl Tts {
    pub fn new(bin: PathBuf, model: PathBuf) -> Self {
        Self { bin, model }
    }

    /// Sintetiza `text` y retorna los bytes WAV.
    pub async fn synthesize(&self, text: &str) -> Result<Vec<u8>> {
        let out_path = tmp_path("tts", "wav");

        let mut child = Command::new(&self.bin)
            .args([
                "--model",       self.model.to_str().unwrap_or_default(),
                "--output_file", out_path.to_str().unwrap_or_default(),
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .with_context(|| format!("ejecutar {:?}", self.bin))?;

        // Enviar texto por stdin y cerrar el pipe
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(text.as_bytes())
                .await
                .context("escribir stdin de piper")?;
        }

        let status = child.wait().await.context("esperar piper")?;
        if !status.success() {
            anyhow::bail!("piper salió con {:?}", status.code());
        }

        let wav = fs::read(&out_path)
            .await
            .with_context(|| format!("leer WAV generado {out_path:?}"))?;

        let _ = fs::remove_file(&out_path).await;

        info!(bytes = wav.len(), "TTS OK");
        Ok(wav)
    }
}

// ── helpers ──────────────────────────────────────────────────────────────────

fn tmp_path(prefix: &str, ext: &str) -> PathBuf {
    use std::time::{SystemTime, UNIX_EPOCH};
    let ns = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    PathBuf::from(format!("/tmp/winx-{prefix}-{ns}.{ext}"))
}
