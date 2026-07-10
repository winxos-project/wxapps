// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! STT — convierte PCM raw en texto usando whisper.cpp como subprocess.
//!
//! El ESP32-S3 envía audio PCM 16 kHz / 16 bit / mono.
//! Construimos un WAV temporal, llamamos a `whisper-cli` y devolvemos
//! el transcript limpio de timestamps.

use std::path::PathBuf;
use std::process::Stdio;

use anyhow::{Context, Result};
use tokio::fs;
use tokio::process::Command;
use tracing::{info, warn};

pub struct Stt {
    bin:   PathBuf,
    model: PathBuf,
    lang:  String,
}

impl Stt {
    pub fn new(bin: PathBuf, model: PathBuf, lang: String) -> Self {
        Self { bin, model, lang }
    }

    /// Transcribe `pcm` (raw s16-le, 16 kHz, mono).
    /// Retorna el transcript o error.
    pub async fn transcribe(&self, pcm: &[u8], sample_rate: u32) -> Result<String> {
        let wav  = pcm_to_wav(pcm, sample_rate, 1, 16);
        let path = tmp_path("stt", "wav");

        fs::write(&path, &wav)
            .await
            .with_context(|| format!("escribir WAV temporal {path:?}"))?;

        let out = Command::new(&self.bin)
            .args([
                "-m", self.model.to_str().unwrap_or_default(),
                "-f", path.to_str().unwrap_or_default(),
                "-l", &self.lang,
                "--output-txt",
                "--no-timestamps",
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .output()
            .await
            .with_context(|| format!("ejecutar {:?}", self.bin))?;

        // whisper-cli escribe <file>.txt; también capturamos stdout como fallback
        let txt_path = PathBuf::from(format!("{}.txt", path.display()));
        let raw = if fs::try_exists(&txt_path).await.unwrap_or(false) {
            let t = fs::read_to_string(&txt_path).await.unwrap_or_default();
            let _ = fs::remove_file(&txt_path).await;
            t
        } else {
            String::from_utf8_lossy(&out.stdout).into_owned()
        };

        let _ = fs::remove_file(&path).await;

        if !out.status.success() && raw.trim().is_empty() {
            let err = String::from_utf8_lossy(&out.stderr);
            warn!("whisper-cli falló: {err}");
            anyhow::bail!("whisper-cli exit {:?}", out.status.code());
        }

        // Quitar líneas de timestamp [00:00:00.000 → 00:00:01.000]
        let transcript: String = raw
            .lines()
            .filter(|l| !l.trim_start().starts_with('['))
            .collect::<Vec<_>>()
            .join(" ");
        let transcript = transcript.trim().to_owned();

        info!(len = transcript.len(), text = %&transcript[..transcript.len().min(80)], "STT OK");
        Ok(transcript)
    }
}

// ── WAV builder ──────────────────────────────────────────────────────────────

/// Construye un WAV RIFF a partir de muestras PCM raw.
pub fn pcm_to_wav(pcm: &[u8], sample_rate: u32, channels: u16, bits: u16) -> Vec<u8> {
    let data_len   = pcm.len() as u32;
    let byte_rate  = sample_rate * channels as u32 * bits as u32 / 8;
    let block_align = channels * bits / 8;

    let mut w = Vec::with_capacity(44 + pcm.len());
    w.extend_from_slice(b"RIFF");
    w.extend_from_slice(&(36 + data_len).to_le_bytes());
    w.extend_from_slice(b"WAVE");
    w.extend_from_slice(b"fmt ");
    w.extend_from_slice(&16u32.to_le_bytes());
    w.extend_from_slice(&1u16.to_le_bytes());        // PCM
    w.extend_from_slice(&channels.to_le_bytes());
    w.extend_from_slice(&sample_rate.to_le_bytes());
    w.extend_from_slice(&byte_rate.to_le_bytes());
    w.extend_from_slice(&block_align.to_le_bytes());
    w.extend_from_slice(&bits.to_le_bytes());
    w.extend_from_slice(b"data");
    w.extend_from_slice(&data_len.to_le_bytes());
    w.extend_from_slice(pcm);
    w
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
