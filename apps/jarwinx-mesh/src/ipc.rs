// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// JSON-RPC 2.0 Unix socket server for jarwinx-mesh.
//
// Methods:
//   mesh.list_peers      — no params → [PeerInfo]
//   mesh.list_satellites — no params → [PeerInfo] (kind == satellite, ADR-0085)
//   mesh.local_info      — no params → PeerInfo (self)
//   mesh.ping            — { "id": "<peer_id>" } → { "ok": bool, "latency_ms": u64 }
//   mesh.touch           — { "id": "<sat_id>" } → { "ok": bool }  (bump recency)
//   mesh.route_nearest   — { "intent": "speak"|"act"|"notify", "exclude": [id] }
//                          → { "target": id|null, "score": f64, "reason": str }
//   mesh.connect         — { "id": "<peer_id>" } → { "ok": bool, "session": "<hex_prefix>" }
//   mesh.disconnect      — { "id": "<peer_id>" } → { "ok": bool }

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixListener;
use tokio::sync::RwLock;
use tracing::{error, info, warn};

use crate::connection::ConnectionTable;
use crate::peer::{PeerInfo, PeerTable};

#[derive(Debug, Deserialize)]
struct RpcRequest {
    #[allow(dead_code)]
    jsonrpc: String,
    id: Value,
    method: String,
    #[serde(default)]
    params: Value,
}

#[derive(Debug, Serialize)]
struct RpcResponse {
    jsonrpc: &'static str,
    id: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<RpcError>,
}

#[derive(Debug, Serialize)]
struct RpcError {
    code: i32,
    message: String,
}

impl RpcResponse {
    fn ok(id: Value, result: Value) -> Self {
        Self { jsonrpc: "2.0", id, result: Some(result), error: None }
    }
    fn err(id: Value, code: i32, message: impl Into<String>) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: None,
            error: Some(RpcError { code, message: message.into() }),
        }
    }
}

pub async fn run(
    sock_path: &str,
    peers: Arc<RwLock<PeerTable>>,
    conns: ConnectionTable,
) -> anyhow::Result<()> {
    let _ = std::fs::remove_file(sock_path);
    if let Some(parent) = std::path::Path::new(sock_path).parent() {
        std::fs::create_dir_all(parent)?;
    }

    let listener = UnixListener::bind(sock_path)?;
    info!("IPC: listening on {sock_path}");

    loop {
        match listener.accept().await {
            Ok((stream, _addr)) => {
                let peers = Arc::clone(&peers);
                let conns = Arc::clone(&conns);
                tokio::spawn(async move {
                    handle_client(stream, peers, conns).await;
                });
            }
            Err(e) => {
                error!("IPC accept error: {e}");
            }
        }
    }
}

async fn handle_client(
    stream: tokio::net::UnixStream,
    peers: Arc<RwLock<PeerTable>>,
    conns: ConnectionTable,
) {
    let (reader, mut writer) = stream.into_split();
    let mut lines = BufReader::new(reader).lines();

    while let Ok(Some(line)) = lines.next_line().await {
        let response = match serde_json::from_str::<RpcRequest>(&line) {
            Err(_) => RpcResponse::err(Value::Null, -32700, "Parse error"),
            Ok(req) => dispatch(req, &peers, &conns).await,
        };
        let mut buf = serde_json::to_string(&response).unwrap_or_default();
        buf.push('\n');
        if let Err(e) = writer.write_all(buf.as_bytes()).await {
            warn!("IPC write error: {e}");
            break;
        }
    }
}

async fn dispatch(
    req: RpcRequest,
    peers: &Arc<RwLock<PeerTable>>,
    conns: &ConnectionTable,
) -> RpcResponse {
    match req.method.as_str() {
        "mesh.list_peers" => {
            let list: Vec<PeerInfo> = peers.read().await.list();
            RpcResponse::ok(req.id, json!(list))
        }

        // ADR-0085: satellites only (ESP32-S3-JarWinX voice endpoints).
        "mesh.list_satellites" => {
            let list: Vec<PeerInfo> = peers.read().await.satellites();
            RpcResponse::ok(req.id, json!(list))
        }

        // ADR-0085: bump a satellite's recency (it just served the user).
        "mesh.touch" => {
            let id = req.params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                return RpcResponse::err(req.id, -32602, "missing param: id");
            }
            let ok = peers.write().await.touch(id);
            if ok {
                RpcResponse::ok(req.id, json!({ "ok": true }))
            } else {
                RpcResponse::err(req.id, 404, format!("satellite not found: {id}"))
            }
        }

        // ADR-0085: pick the nearest satellite for an intent.
        "mesh.route_nearest" => {
            let intent = req
                .params
                .get("intent")
                .and_then(|v| v.as_str())
                .unwrap_or("speak");
            let exclude: Vec<String> = req
                .params
                .get("exclude")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_owned()))
                        .collect()
                })
                .unwrap_or_default();
            match peers.read().await.nearest(intent, &exclude) {
                Some(rt) => RpcResponse::ok(
                    req.id,
                    json!({ "target": rt.target, "score": rt.score, "reason": rt.reason }),
                ),
                None => RpcResponse::ok(
                    req.id,
                    json!({ "target": Value::Null, "reason": "no_satellites" }),
                ),
            }
        }

        "mesh.local_info" => {
            let hostname = gethostname::gethostname()
                .into_string()
                .unwrap_or_else(|_| "winx-node".to_owned());
            let ip = local_ip_address::local_ip()
                .map(|ip| ip.to_string())
                .unwrap_or_else(|_| "127.0.0.1".to_owned());
            RpcResponse::ok(req.id, json!({
                "id":        format!("{hostname}._jarwinx-mesh._tcp.local."),
                "hostname":  hostname,
                "ip":        ip,
                "port":      crate::service_port(),
                "aki_tools": ["winx.exec", "winx.fs.search", "winx.notify"],
            }))
        }

        "mesh.ping" => {
            let id = req.params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                return RpcResponse::err(req.id, -32602, "missing param: id");
            }
            let peer = peers.read().await.get(id);
            match peer {
                None => RpcResponse::err(req.id, 404, format!("peer not found: {id}")),
                Some(p) => {
                    let addr = format!("{}:{}", p.ip, p.port);
                    let start = std::time::Instant::now();
                    let ok = tokio::net::TcpStream::connect(&addr).await.is_ok();
                    let latency_ms = start.elapsed().as_millis() as u64;
                    // ADR-0085: feed the latency tier of the proximity metric.
                    if ok {
                        peers.write().await.set_latency(id, latency_ms);
                    }
                    RpcResponse::ok(req.id, json!({ "ok": ok, "latency_ms": latency_ms }))
                }
            }
        }

        // §6.4: ML-KEM-768 + Noise XX hybrid handshake
        "mesh.connect" => {
            let id = req.params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                return RpcResponse::err(req.id, -32602, "missing param: id");
            }

            // Already connected?
            if conns.read().await.contains_key(id) {
                return RpcResponse::ok(req.id, json!({
                    "ok": true,
                    "already_connected": true,
                    "session": conns.read().await
                        .get(id)
                        .map(|c| c.session_key_hex())
                        .unwrap_or_default(),
                }));
            }

            // Resolve peer address.
            let peer = peers.read().await.get(id);
            let peer = match peer {
                Some(p) => p,
                None => return RpcResponse::err(req.id, 404, format!("peer not found: {id}")),
            };

            let addr = format!("{}:{}", peer.ip, peer.port);
            let stream = match tokio::net::TcpStream::connect(&addr).await {
                Ok(s) => s,
                Err(e) => {
                    return RpcResponse::err(req.id, 503,
                        format!("TCP connect to {addr} failed: {e}"));
                }
            };

            // Perform hybrid handshake (initiator role).
            match crate::handshake::initiate(id, stream).await {
                Ok(conn) => {
                    let session_hex = conn.session_key_hex();
                    info!("mesh.connect: connected to {id} session={session_hex}");
                    conns.write().await.insert(id.to_owned(), conn);
                    RpcResponse::ok(req.id, json!({
                        "ok": true,
                        "session": session_hex,
                    }))
                }
                Err(e) => {
                    RpcResponse::err(req.id, 500,
                        format!("PQC handshake failed: {e}"))
                }
            }
        }

        // §6.4: close an authenticated session
        "mesh.disconnect" => {
            let id = req.params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                return RpcResponse::err(req.id, -32602, "missing param: id");
            }

            let removed = conns.write().await.remove(id).is_some();
            if removed {
                info!("mesh.disconnect: removed session for {id}");
                RpcResponse::ok(req.id, json!({ "ok": true }))
            } else {
                RpcResponse::err(req.id, 404, format!("no active session for: {id}"))
            }
        }

        other => RpcResponse::err(req.id, -32601, format!("method not found: {other}")),
    }
}
