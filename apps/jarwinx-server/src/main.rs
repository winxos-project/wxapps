// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! jarwinx-server — Remote access daemon for WinX OS (ADR-0028).
//!
//! Serves `.wxapp` bundles via WebSocket + HTTP on port 8765.
//! LAN access via mDNS `winx.local:8765`.
//! Auth: JWT local token (never forwarded to third parties).

use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

mod auth;
mod mdns;
mod routes;
mod state;
mod ws;

pub use state::AppState;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            std::env::var("RUST_LOG").unwrap_or_else(|_| "jarwinx_server=info".to_string()),
        )
        .init();

    let port: u16 = std::env::var("JARWINX_SERVER_PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(8765);

    let wxapps_dir = PathBuf::from(
        std::env::var("WXAPPS_DIR").unwrap_or_else(|_| "/winx/apps".to_string()),
    );

    let state = Arc::new(AppState::new(wxapps_dir.clone()));

    // Generate JWT secret on first run (stored in ~/.config/jarwinx-server/secret)
    let _secret = auth::load_or_generate_secret();

    // Start mDNS advertisement (winx.local:8765)
    if let Err(e) = mdns::advertise(port) {
        tracing::warn!("mDNS advertisement failed (non-fatal): {e}");
    }

    let app = routes::build_router(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("jarwinx-server listening on http://{addr}");
    tracing::info!("Serving wxapps from: {}", wxapps_dir.display());

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind port");

    axum::serve(listener, app)
        .await
        .expect("server error");
}
