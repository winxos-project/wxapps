// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! Servidor HTTP axum — gateway ESP32-S3 ↔ JarWinX.
//!
//! Endpoints:
//!   POST /voice  — pipeline completo: PCM → STT → jarwinx.chat → TTS → WAV
//!   POST /stt    — PCM → texto
//!   POST /chat   — texto → JarWinX → texto
//!   POST /tts    — texto → WAV
//!   GET  /health — estado del sistema

use std::sync::Arc;

use axum::{
    body::Bytes,
    extract::{Json, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use tracing::warn;

use crate::{jarwinx::JarWinXClient, stt::Stt, tts::Tts};

// ── Estado compartido ─────────────────────────────────────────────────────────

pub struct AppState {
    pub stt:     Arc<Stt>,
    pub tts:     Arc<Tts>,
    pub jarwinx: Arc<JarWinXClient>,
}

pub fn router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/voice",  post(voice))
        .route("/stt",    post(stt_endpoint))
        .route("/chat",   post(chat_endpoint))
        .route("/tts",    post(tts_endpoint))
        .route("/health", get(health))
        .with_state(state)
}

// ── POST /voice ───────────────────────────────────────────────────────────────
//
// Body:  PCM raw (s16-le)
// Headers esperados:
//   X-Sample-Rate: 16000
//   X-Channels:    1
//   X-Bits:        16
// Response: audio/wav con headers X-Transcript y X-Response

async fn voice(
    State(st): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if body.len() < 1000 {
        return (StatusCode::BAD_REQUEST, "audio demasiado corto").into_response();
    }

    let sample_rate: u32 = hdr(&headers, "x-sample-rate", 16000);

    // 1. STT
    let transcript = match st.stt.transcribe(&body, sample_rate).await {
        Ok(t) if !t.is_empty() => t,
        Ok(_) => {
            return fallback_tts(&st.tts,
                "No entendí lo que dijiste. ¿Puedes repetirlo?").await;
        }
        Err(e) => {
            warn!("STT error: {e}");
            return (StatusCode::INTERNAL_SERVER_ERROR,
                    format!("STT falló: {e}")).into_response();
        }
    };

    // 2. JarWinX
    let reply = if st.jarwinx.is_available() {
        match st.jarwinx.chat(&transcript).await {
            Ok(r) => r,
            Err(e) => {
                warn!("jarwinx.chat error: {e}");
                "No pude conectar con JarWinX. \
                 Comprueba que WinXOS está en ejecución.".to_owned()
            }
        }
    } else {
        "JarWinX no está disponible. Inicia WinXOS.".to_owned()
    };

    // 3. TTS
    match st.tts.synthesize(&reply).await {
        Ok(wav) => wav_response(wav, &transcript, &reply),
        Err(e) => {
            warn!("TTS error: {e}");
            // TTS no disponible: devolver JSON con texto igualmente
            (StatusCode::OK, Json(serde_json::json!({
                "transcript": transcript,
                "response":   reply,
                "tts_error":  e.to_string(),
            }))).into_response()
        }
    }
}

// ── POST /stt ─────────────────────────────────────────────────────────────────

async fn stt_endpoint(
    State(st): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if body.len() < 1000 {
        return (StatusCode::BAD_REQUEST,
                Json(serde_json::json!({"error":"audio demasiado corto"}))).into_response();
    }
    let sr: u32 = hdr(&headers, "x-sample-rate", 16000);
    match st.stt.transcribe(&body, sr).await {
        Ok(text) => Json(serde_json::json!({"text": text})).into_response(),
        Err(e)   => (StatusCode::INTERNAL_SERVER_ERROR,
                     Json(serde_json::json!({"error": e.to_string()}))).into_response(),
    }
}

// ── POST /chat ────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct ChatReq {
    message: String,
}

async fn chat_endpoint(
    State(st): State<Arc<AppState>>,
    Json(req): Json<ChatReq>,
) -> impl IntoResponse {
    if req.message.trim().is_empty() {
        return Json(serde_json::json!({"response": "Mensaje vacío."}));
    }
    let reply = if st.jarwinx.is_available() {
        st.jarwinx.chat(&req.message).await.unwrap_or_else(|e| {
            warn!("jarwinx.chat: {e}");
            format!("Error al contactar JarWinX: {e}")
        })
    } else {
        "JarWinX no disponible.".to_owned()
    };
    Json(serde_json::json!({"response": reply}))
}

// ── POST /tts ─────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct TtsReq {
    text: String,
}

async fn tts_endpoint(
    State(st): State<Arc<AppState>>,
    Json(req): Json<TtsReq>,
) -> Response {
    if req.text.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, "texto vacío").into_response();
    }
    match st.tts.synthesize(&req.text).await {
        Ok(wav) => ([(header::CONTENT_TYPE, "audio/wav")], wav).into_response(),
        Err(e)  => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

// ── GET /health ───────────────────────────────────────────────────────────────

async fn health(State(st): State<Arc<AppState>>) -> impl IntoResponse {
    Json(serde_json::json!({
        "bridge":   "ok",
        "jarwinx":  if st.jarwinx.is_available() { "ok" } else { "not_running" },
        "endpoints": ["/voice", "/stt", "/chat", "/tts", "/health"],
        "winx_telemetry": "OFF",
    }))
}

// ── helpers ───────────────────────────────────────────────────────────────────

/// Construye una respuesta audio/wav con los headers de debug para el ESP32.
fn wav_response(wav: Vec<u8>, transcript: &str, response: &str) -> Response {
    let t = &transcript[..transcript.len().min(190)];
    let r = &response[..response.len().min(190)];

    let mut hmap = HeaderMap::new();
    hmap.insert(header::CONTENT_TYPE, "audio/wav".parse().unwrap());
    if let Ok(v) = t.parse() { hmap.insert("x-transcript", v); }
    if let Ok(v) = r.parse() { hmap.insert("x-response",   v); }

    (StatusCode::OK, hmap, wav).into_response()
}

/// TTS de un mensaje de fallback cuando STT no produce texto.
async fn fallback_tts(tts: &Tts, msg: &str) -> Response {
    match tts.synthesize(msg).await {
        Ok(wav) => wav_response(wav, "", msg),
        Err(_)  => (StatusCode::OK,
                    Json(serde_json::json!({"response": msg}))).into_response(),
    }
}

/// Lee un header numérico con valor por defecto.
fn hdr<T: std::str::FromStr>(headers: &HeaderMap, name: &str, default: T) -> T {
    headers
        .get(name)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}
