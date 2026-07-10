// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::sync::Arc;
use axum::{
    Router,
    routing::{get, post},
    extract::{Path, State, WebSocketUpgrade},
    response::{Html, Json, IntoResponse},
    http::StatusCode,
};
use serde_json::{json, Value};
use tower_http::services::ServeDir;

use crate::state::AppState;
use crate::auth;
use crate::ws;

pub fn build_router(state: Arc<AppState>) -> Router {
    Router::new()
        // Health check
        .route("/api/health", get(health))
        // Auth
        .route("/api/auth/token", post(issue_token))
        // wxapps catalog
        .route("/api/apps", get(list_apps))
        .route("/api/apps/:name", get(app_info))
        // WebSocket terminal/control
        .route("/ws", get(ws_handler))
        // Serve static wxapp bundles
        .nest_service("/apps", ServeDir::new(state.wxapps_dir.clone()))
        // Serve the web UI
        .route("/", get(web_ui))
        .with_state(state)
}

async fn health() -> Json<Value> {
    Json(json!({ "status": "ok", "version": env!("CARGO_PKG_VERSION") }))
}

async fn issue_token(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    match auth::issue_local_token(&state) {
        Ok(token) => Json(json!({ "token": token })).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

async fn list_apps(State(state): State<Arc<AppState>>) -> Json<Value> {
    let apps = state.list_wxapps();
    Json(json!({ "apps": apps }))
}

async fn app_info(
    State(state): State<Arc<AppState>>,
    Path(name): Path<String>,
) -> impl IntoResponse {
    match state.wxapp_info(&name) {
        Some(info) => Json(info).into_response(),
        None => (StatusCode::NOT_FOUND, "app not found").into_response(),
    }
}

async fn ws_handler(ws: WebSocketUpgrade, State(state): State<Arc<AppState>>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| ws::handle(socket, state))
}

async fn web_ui() -> Html<&'static str> {
    Html(include_str!("../static/index.html"))
}
