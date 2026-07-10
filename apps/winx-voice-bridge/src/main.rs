// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-voice-bridge — daemon Rust Tier 3.
//!
//! Papel en la arquitectura WinXOS:
//!
//!   ESP32-S3 (WiFi)
//!       │  HTTP :8765  POST /voice (PCM raw)
//!       ▼
//!   winx-voice-bridge  (este daemon)
//!       ├─ src/stt.rs      → whisper-cli subprocess → texto
//!       ├─ src/jarwinx.rs  → /run/winx/jarwinx.sock (JSON-RPC 2.0)
//!       │                       jarwinx.chat {text} → {reply}
//!       └─ src/tts.rs      → piper subprocess → WAV bytes → ESP32-S3
//!
//! Relación con winx-speechd (C++, /run/winx/speech.sock):
//!   - winx-speechd gestiona audio LOCAL (PipeWire capture/playback, AKI
//!     kernel stubs speech.stt / speech.tts para apps del escritorio).
//!   - Este daemon gestiona audio REMOTO: recibe PCM del ESP32-S3 y le
//!     devuelve WAV — sin PipeWire, sin hardware local.
//!   - Ambos conviven y son complementarios.
//!
//! Variables de entorno (todas opcionales):
//!   JARWINX_SOCKET    /run/winx/jarwinx.sock
//!   SPEECH_SOCKET     /run/winx/speech.sock  (no usado activamente aquí)
//!   VOICE_BRIDGE_PORT 8765
//!   WHISPER_PATH      whisper-cli
//!   WHISPER_MODEL     /opt/winxos/models/whisper/ggml-base.bin
//!   PIPER_PATH        piper
//!   PIPER_MODEL       /opt/winxos/models/piper/es_ES-davefx-medium.onnx
//!   STT_LANG          es

mod config;
mod http;
mod jarwinx;
mod stt;
mod tts;

use std::net::SocketAddr;
use std::sync::Arc;

use anyhow::Result;
use tracing::info;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("winx_voice_bridge=info,warn")),
        )
        .init();

    let cfg = config::Config::from_env();

    info!("══════════════════════════════════════════════════════");
    info!(" winx-voice-bridge  ESP32-S3 ↔ JarWinX  (Rust Tier 3)");
    info!("══════════════════════════════════════════════════════");
    info!(" jarwinx.sock : {}", cfg.jarwinx_sock.display());
    info!(" HTTP port    : {}", cfg.http_port);
    info!(" whisper-cli  : {}", cfg.whisper_bin.display());
    info!(" whisper model: {}", cfg.whisper_model.display());
    info!(" piper        : {}", cfg.piper_bin.display());
    info!(" piper model  : {}", cfg.piper_model.display());
    info!(" STT lang     : {}", cfg.stt_lang);
    info!(" WINX_TELEMETRY: OFF");
    info!("══════════════════════════════════════════════════════");

    if cfg.jarwinx_sock.exists() {
        info!("[OK] jarwinx.sock disponible");
    } else {
        tracing::warn!(
            "[WARN] jarwinx.sock no encontrado en {}. \
             Arranca jarwinx-shell o WinXOS. \
             El bridge funciona pero devolverá respuestas de fallback.",
            cfg.jarwinx_sock.display()
        );
    }

    let stt     = Arc::new(stt::Stt::new(cfg.whisper_bin, cfg.whisper_model, cfg.stt_lang));
    let tts     = Arc::new(tts::Tts::new(cfg.piper_bin, cfg.piper_model));
    let jarwinx = Arc::new(jarwinx::JarWinXClient::new(cfg.jarwinx_sock));

    let state = Arc::new(http::AppState { stt, tts, jarwinx });
    let app   = http::router(state);
    let addr  = SocketAddr::from(([0, 0, 0, 0], cfg.http_port));

    info!("Escuchando en {addr}");
    info!(" POST /voice  — pipeline completo (audio → audio)");
    info!(" POST /stt    — PCM → texto");
    info!(" POST /chat   — texto → JarWinX → texto");
    info!(" POST /tts    — texto → WAV");
    info!(" GET  /health — estado");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
