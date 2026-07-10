// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// JSON-RPC 2.0 client for the jarwinx-mesh Unix socket (ADR-0041/0085).
// `MeshApi` is the seam the dispatcher depends on, so it can be unit-tested
// with a fake instead of a running daemon.

use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};

pub const MESH_SOCK: &str = "/run/winx/mesh.sock";

/// Subset of `PeerInfo` the dispatcher needs (extra fields ignored).
#[derive(Debug, Clone, Deserialize)]
pub struct SatInfo {
    pub id: String,
    #[serde(default)]
    pub device_id: Option<String>,
    #[serde(default)]
    pub caps: Vec<String>,
}

/// Result of `mesh.route_nearest`.
#[derive(Debug, Clone, Deserialize)]
pub struct RouteResult {
    #[serde(default)]
    pub target: Option<String>,
    #[serde(default)]
    pub reason: String,
}

/// The mesh operations the dispatcher relies on.
pub trait MeshApi {
    fn list_satellites(&self) -> anyhow::Result<Vec<SatInfo>>;
    fn route_nearest(&self, intent: &str, exclude: &[String]) -> anyhow::Result<RouteResult>;
    fn touch(&self, id: &str) -> bool;
}

/// Live client over the mesh Unix socket.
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

        // Read one newline-terminated JSON line.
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
    fn list_satellites(&self) -> anyhow::Result<Vec<SatInfo>> {
        let v = self.call("mesh.list_satellites", json!({}))?;
        Ok(serde_json::from_value(v).unwrap_or_default())
    }

    fn route_nearest(&self, intent: &str, exclude: &[String]) -> anyhow::Result<RouteResult> {
        let v = self.call("mesh.route_nearest", json!({ "intent": intent, "exclude": exclude }))?;
        Ok(serde_json::from_value(v).unwrap_or(RouteResult {
            target: None,
            reason: "parse_error".to_owned(),
        }))
    }

    fn touch(&self, id: &str) -> bool {
        self.call("mesh.touch", json!({ "id": id }))
            .ok()
            .and_then(|v| v.get("ok").and_then(|b| b.as_bool()))
            .unwrap_or(false)
    }
}
