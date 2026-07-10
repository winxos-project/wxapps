// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::env;
use std::path::PathBuf;

pub struct Config {
    /// Unix socket expuesto por winx-speechd  (/run/winx/speech.sock)
    pub speech_sock: PathBuf,
    /// Unix socket expuesto por jarwinx-shell (/run/winx/jarwinx.sock)
    pub jarwinx_sock: PathBuf,
    /// Puerto HTTP para el ESP32-S3
    pub http_port: u16,
    /// Binario de whisper-cli (en PATH o ruta absoluta)
    pub whisper_bin: PathBuf,
    /// Modelo ggml para whisper.cpp
    pub whisper_model: PathBuf,
    /// Binario de piper (en PATH o ruta absoluta)
    pub piper_bin: PathBuf,
    /// Modelo ONNX para piper TTS
    pub piper_model: PathBuf,
    /// Idioma para STT (es, en, …)
    pub stt_lang: String,
}

impl Config {
    pub fn from_env() -> Self {
        Self {
            speech_sock: env_path("SPEECH_SOCKET", "/run/winx/speech.sock"),
            jarwinx_sock: env_path("JARWINX_SOCKET", "/run/winx/jarwinx.sock"),
            http_port: env::var("VOICE_BRIDGE_PORT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(8765),
            whisper_bin: env_path("WHISPER_PATH", "whisper-cli"),
            whisper_model: env_path(
                "WHISPER_MODEL",
                "/opt/winxos/models/whisper/ggml-base.bin",
            ),
            piper_bin: env_path("PIPER_PATH", "piper"),
            piper_model: env_path(
                "PIPER_MODEL",
                "/opt/winxos/models/piper/es_ES-davefx-medium.onnx",
            ),
            stt_lang: env::var("STT_LANG").unwrap_or_else(|_| "es".into()),
        }
    }
}

fn env_path(var: &str, default: &str) -> PathBuf {
    env::var(var).unwrap_or_else(|_| default.to_owned()).into()
}
