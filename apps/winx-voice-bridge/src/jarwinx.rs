// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! Cliente JSON-RPC 2.0 para /run/winx/jarwinx.sock.
//!
//! Protocolo real confirmado en jarwinx-shell/dist/main.js:
//!
//!   → {"jsonrpc":"2.0","id":1,"method":"jarwinx.chat","params":{"text":"…"}}
//!   ← (cero o más notificaciones llm.delta sin "id")
//!   ← {"jsonrpc":"2.0","id":1,"result":{"reply":"…","sessionId":"…","source":"llm"}}
//!
//! Las notificaciones llm.delta son descartadas; sólo importa el frame
//! con "id":1 cuyo result.reply contiene la respuesta final.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tracing::{debug, info, warn};

pub struct JarWinXClient {
    sock: PathBuf,
}

impl JarWinXClient {
    pub fn new(sock: PathBuf) -> Self {
        Self { sock }
    }

    /// true si el socket existe en disco (jarwinx-shell está corriendo).
    pub fn is_available(&self) -> bool {
        self.sock.exists()
    }

    /// Envía `text` a JarWinX y devuelve la respuesta de texto.
    pub async fn chat(&self, text: &str) -> Result<String> {
        let stream = UnixStream::connect(&self.sock)
            .await
            .with_context(|| format!("conectar a {:?}", self.sock))?;

        let (reader, mut writer) = stream.into_split();

        // Request — arg correcto: "text" (no "message")
        let req = serde_json::json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "jarwinx.chat",
            "params": { "text": text }
        });
        let mut frame = serde_json::to_string(&req)?;
        frame.push('\n');
        writer.write_all(frame.as_bytes()).await.context("enviar request")?;

        // Leer líneas hasta encontrar el frame de respuesta (tiene "id":1)
        let mut lines = BufReader::new(reader).lines();
        loop {
            let line = lines
                .next_line()
                .await
                .context("leer respuesta jarwinx.sock")?
                .ok_or_else(|| anyhow::anyhow!("jarwinx.sock cerró antes de responder"))?;

            debug!(raw = %line, "jarwinx frame");

            let v: Value = match serde_json::from_str(&line) {
                Ok(v) => v,
                Err(_) => continue,
            };

            // Descartar notificaciones (no tienen "id")
            if v.get("id").is_none() {
                continue;
            }

            // Frame de respuesta
            if let Some(err) = v.get("error") {
                anyhow::bail!("jarwinx.chat error: {err}");
            }

            let reply = v["result"]["reply"]
                .as_str()
                .unwrap_or("Sin respuesta.")
                .to_owned();

            info!(
                reply = %&reply[..reply.len().min(80)],
                source = %v["result"]["source"].as_str().unwrap_or("?"),
                "jarwinx.chat OK"
            );
            return Ok(reply);
        }
    }
}
