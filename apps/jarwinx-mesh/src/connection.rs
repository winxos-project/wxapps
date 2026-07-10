// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// connection.rs — Active PQC-authenticated session table.
//
// After a successful ML-KEM-768 + Noise XX handshake, a Connection is stored
// here indexed by the remote peer's canonical ID.  The session key is used
// for all subsequent application-layer messages.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Mutex;

// hex used in session_key_hex helper
use hex;

/// An authenticated, PQC-secured session with a remote peer.
#[derive(Debug)]
pub struct Connection {
    /// Remote peer's mDNS canonical ID (e.g. "hostname._jarwinx-mesh._tcp.local.")
    pub peer_id: String,
    /// Remote socket address.
    pub remote_addr: SocketAddr,
    /// Combined Noise XX + ML-KEM-768 session key (32 bytes, HKDF-derived).
    pub session_key: [u8; 32],
    /// Handshake establishment timestamp.
    pub established_at: Instant,
    /// Optional: opaque transport handle for sending messages over the session.
    /// Arc<Mutex<...>> so IPC handlers can share ownership across tasks.
    pub transport: Arc<Mutex<Option<Box<snow::TransportState>>>>,
}

/// Thread-safe map of peer_id → Connection.
pub type ConnectionTable = Arc<tokio::sync::RwLock<HashMap<String, Arc<Connection>>>>;

/// Create an empty connection table.
pub fn new_table() -> ConnectionTable {
    Arc::new(tokio::sync::RwLock::new(HashMap::new()))
}

impl Connection {
    pub fn new(
        peer_id: String,
        remote_addr: SocketAddr,
        session_key: [u8; 32],
        transport: snow::TransportState,
    ) -> Arc<Self> {
        Arc::new(Connection {
            peer_id,
            remote_addr,
            session_key,
            established_at: Instant::now(),
            transport: Arc::new(Mutex::new(Some(Box::new(transport)))),
        })
    }

    pub fn latency_hint_ms(&self) -> u64 {
        0 // filled in by mesh.ping
    }

    pub fn peer_id(&self) -> &str {
        &self.peer_id
    }

    pub fn session_key_hex(&self) -> String {
        hex::encode(&self.session_key[..8])
    }
}
