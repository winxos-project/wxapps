// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::sync::Arc;
use axum::extract::ws::{Message, WebSocket};
use serde_json::{json, Value};
use crate::state::AppState;

pub async fn handle(mut socket: WebSocket, _state: Arc<AppState>) {
    while let Some(Ok(msg)) = socket_recv(&mut socket).await {
        let text = match msg {
            Message::Text(t) => t,
            Message::Close(_) => break,
            _ => continue,
        };

        let response = handle_message(&text);
        let _ = socket.send(Message::Text(serde_json::to_string(&response).unwrap_or_default())).await;
    }
}

fn handle_message(text: &str) -> Value {
    let Ok(msg) = serde_json::from_str::<Value>(text) else {
        return json!({ "error": "invalid JSON" });
    };

    match msg.get("type").and_then(|t| t.as_str()) {
        Some("ping") => json!({ "type": "pong" }),
        Some("list_apps") => json!({ "type": "apps", "data": [] }),
        Some("launch_app") => {
            let name = msg.get("name").and_then(|n| n.as_str()).unwrap_or("unknown");
            json!({ "type": "launched", "app": name })
        }
        _ => json!({ "error": "unknown message type" }),
    }
}

async fn socket_recv(socket: &mut WebSocket) -> Option<Result<Message, axum::Error>> {
    use tokio::time::{timeout, Duration};
    timeout(Duration::from_secs(60), socket.recv()).await.ok()?
}
