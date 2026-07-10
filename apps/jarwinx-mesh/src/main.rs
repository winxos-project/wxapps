// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// jarwinx-mesh — JarWinX Mesh node daemon (§6.4: PQC ML-KEM-768 + Noise XX)
//
// Responsibilities:
//   1. Advertise this WinX node on the local network via mDNS.
//   2. Discover peer WinX nodes and maintain a peer table.
//   3. Expose JSON-RPC 2.0 Unix socket at /run/winx/mesh.sock.
//   4. Accept inbound PQC handshakes on SERVICE_PORT (TCP).

mod connection;
mod discovery;
mod handshake;
mod ipc;
mod peer;

use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{error, info, warn};
use tracing_subscriber::{fmt, EnvFilter};

use crate::connection::new_table;
use crate::peer::PeerTable;

const IPC_SOCK: &str = "/run/winx/mesh.sock";
const SERVICE_TYPE: &str = "_jarwinx-mesh._tcp.local.";
/// JarWinX voice satellites (ESP32-S3-JarWinX), ADR-0085.
const SAT_SERVICE_TYPE: &str = "_jarwinx-sat._tcp.local.";
pub const SERVICE_PORT: u16 = 7430;

/// Socket IPC efectivo: `MESH_IPC_SOCK` permite instancias paralelas
/// (test LAN §6.5 con 2 nodos en un mismo host).
fn ipc_sock() -> String {
    std::env::var("MESH_IPC_SOCK").unwrap_or_else(|_| IPC_SOCK.to_owned())
}

/// Puerto TCP efectivo: `MESH_PORT` lo sobreescribe para el test LAN.
pub fn service_port() -> u16 {
    std::env::var("MESH_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(SERVICE_PORT)
}

// Static identity keypair for Noise XX (generated at startup; persisted on disk
// in production, ephemeral for now).
fn load_or_generate_static_key() -> Vec<u8> {
    use snow::Builder;
    let static_key = Builder::new("Noise_XX_25519_AESGCM_SHA256".parse().unwrap())
        .generate_keypair()
        .expect("static keypair generation failed");
    static_key.private
}

#[tokio::main]
async fn main() {
    fmt()
        .with_env_filter(
            EnvFilter::from_default_env()
                .add_directive("jarwinx_mesh=info".parse().unwrap()),
        )
        .init();

    info!("jarwinx-mesh starting (§6.4 PQC ML-KEM-768 + Noise XX)");

    let peers: Arc<RwLock<PeerTable>> = Arc::new(RwLock::new(PeerTable::new()));
    let conns = new_table();
    let static_key = load_or_generate_static_key();

    // mDNS discovery
    {
        let peers = Arc::clone(&peers);
        tokio::spawn(async move {
            if let Err(e) =
                discovery::run(peers, SERVICE_TYPE, SAT_SERVICE_TYPE, service_port()).await
            {
                error!("mDNS discovery error: {e}");
            }
        });
    }

    // TCP listener: accept inbound PQC handshakes (responder role)
    {
        let conns = Arc::clone(&conns);
        let key = static_key.clone();
        tokio::spawn(async move {
            let addr = format!("0.0.0.0:{}", service_port());
            let listener = match tokio::net::TcpListener::bind(&addr).await {
                Ok(l) => { info!("TCP handshake listener on {addr}"); l }
                Err(e) => { error!("TCP listen failed: {e}"); return; }
            };
            loop {
                match listener.accept().await {
                    Ok((stream, peer_addr)) => {
                        let conns = Arc::clone(&conns);
                        let key = key.clone();
                        tokio::spawn(async move {
                            match handshake::respond(stream, &key).await {
                                Ok(conn) => {
                                    info!("inbound handshake from {peer_addr}");
                                    conns.write().await.insert(
                                        conn.peer_id().to_owned(), conn);
                                }
                                Err(e) => {
                                    warn!("inbound handshake from {peer_addr} failed: {e}");
                                }
                            }
                        });
                    }
                    Err(e) => error!("TCP accept error: {e}"),
                }
            }
        });
    }

    // IPC server (blocks until shutdown)
    if let Err(e) = ipc::run(&ipc_sock(), Arc::clone(&peers), conns).await {
        error!("IPC server error: {e}");
        std::process::exit(1);
    }
}
