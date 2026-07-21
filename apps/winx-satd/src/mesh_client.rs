// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Cliente JSON-RPC 2.0 del socket jarwinx-mesh (ADR-0041/0085), para registrar satélites
// como peers `kind=satellite` y consultar el enrutado. Mismo patrón que
// `apps/winx-voiced/src/mesh_client.rs`. Solo Linux (UNIX socket) — cfg-gated para que la
// lógica de protocolo (wire/identity/pairing/caps/ota/audit/manager) compile y se teste en
// cualquier host.

#![cfg(unix)]

use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use std::time::Duration;

use serde_json::{json, Value};

pub const MESH_SOCK: &str = "/run/winx/mesh.sock";

/// Operaciones del mesh que winx-satd necesita (seam para test con fake).
pub trait MeshApi {
    /// Registra/actualiza un satélite como peer del mesh (`kind=satellite`, ADR-0085).
    fn register_satellite(&self, device_id: &str, name: &str, caps: &[String]) -> anyhow::Result<()>;
    /// Marca actividad reciente (heartbeat/RSSI) para `mesh.route_nearest`.
    fn touch(&self, device_id: &str) -> bool;
}

/// Cliente vivo sobre el socket del mesh.
pub struct MeshClient {
    sock_path: String,
}

impl MeshClient {
    pub fn new() -> Self {
        Self { sock_path: MESH_SOCK.to_owned() }
    }

    pub fn with_sock(path: impl Into<String>) -> Self {
        Self { sock_path: path.into() }
    }

    fn call(&self, method: &str, params: Value) -> anyhow::Result<Value> {
        let mut stream = UnixStream::connect(&self.sock_path)?;
        stream.set_read_timeout(Some(Duration::from_secs(2)))?;
        let req = serde_json::to_string(&json!({
            "jsonrpc": "2.0", "id": 1, "method": method, "params": params
        }))? + "\n";
        stream.write_all(req.as_bytes())?;
        let mut buf = Vec::new();
        let mut byte = [0u8; 1];
        loop {
            match stream.read(&mut byte) {
                Ok(0) => break,
                Ok(_) => {
                    if byte[0] == b'\n' {
                        break;
                    }
                    buf.push(byte[0]);
                }
                Err(e) => return Err(e.into()),
            }
        }
        let resp: Value = serde_json::from_slice(&buf)?;
        if let Some(err) = resp.get("error") {
            if !err.is_null() {
                anyhow::bail!(
                    "{}",
                    err.get("message").and_then(|m| m.as_str()).unwrap_or("mesh error")
                );
            }
        }
        Ok(resp.get("result").cloned().unwrap_or(Value::Null))
    }
}

impl Default for MeshClient {
    fn default() -> Self {
        Self::new()
    }
}

impl MeshApi for MeshClient {
    fn register_satellite(&self, device_id: &str, name: &str, caps: &[String]) -> anyhow::Result<()> {
        self.call(
            "mesh.register_peer",
            json!({ "kind": "satellite", "device_id": device_id, "name": name, "caps": caps }),
        )?;
        Ok(())
    }

    fn touch(&self, device_id: &str) -> bool {
        self.call("mesh.touch", json!({ "id": device_id }))
            .ok()
            .and_then(|v| v.get("ok").and_then(|b| b.as_bool()))
            .unwrap_or(false)
    }
}
