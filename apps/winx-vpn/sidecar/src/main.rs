// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-vpnd — sidecar de `winx-vpn` (patron P1 de nativizacion, ADR-0080).
//!
//! Publica las tools AKI `vpn.status/up/down/import` (declaradas en
//! `wxapp.toml [[app.tools]]`) sobre JSON-RPC 2.0 por linea (stdin/stdout). NO
//! reimplementa el datapath: envuelve `wg`/`wg-quick` (modulo kernel WireGuard).
//! Requiere `CAP_NET_ADMIN` acotado (clasificacion K1). Las claves se manejan con
//! permisos 0600.
//!
//! ponytail: parser de `wg show dump` minimo; alternativa netlink/boringtun
//! diferida (P1 cubre el caso comun envolviendo el CLI ya instalado).

use std::fs;
use std::io::{self, BufRead, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::process::Command;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const WG_DIR: &str = "/etc/wireguard";

#[derive(Deserialize)]
struct Request { id: Option<Value>, method: String, #[serde(default)] params: Value }

#[derive(Serialize)]
struct Response {
    jsonrpc: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")] id: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")] result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")] error: Option<Value>,
}

type ToolResult = Result<Value, (i64, String)>;

/// Nombre de interfaz/tunel valido (defensa de frontera de confianza).
fn valid_name(n: &str) -> bool {
    !n.is_empty() && n.len() <= 15 && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn run(cmd: &str, args: &[&str]) -> Result<String, (i64, String)> {
    let out = Command::new(cmd).args(args).output()
        .map_err(|e| (-32000, format!("no se pudo ejecutar {cmd}: {e}")))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err((-32001, format!("{cmd} fallo: {}", err.trim())));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Tuneles configurados (ficheros .conf en /etc/wireguard).
fn configured() -> Vec<String> {
    let mut v = vec![];
    if let Ok(rd) = fs::read_dir(WG_DIR) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|s| s.to_str()) == Some("conf") {
                if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                    v.push(stem.to_string());
                }
            }
        }
    }
    v.sort();
    v
}

/// Interfaces WireGuard activas (`wg show interfaces`).
fn active() -> Vec<String> {
    run("wg", &["show", "interfaces"]).map(|s|
        s.split_whitespace().map(str::to_string).collect()
    ).unwrap_or_default()
}

/// Parsea `wg show <iface> dump` -> (peers, rx_total, tx_total, last_handshake).
fn parse_dump(iface: &str) -> (Vec<Value>, u64, u64, Option<i64>) {
    let dump = run("wg", &["show", iface, "dump"]).unwrap_or_default();
    let mut peers = vec![];
    let (mut rx, mut tx, mut hs): (u64, u64, Option<i64>) = (0, 0, None);
    for (i, line) in dump.lines().enumerate() {
        if i == 0 { continue; } // linea de interfaz
        let f: Vec<&str> = line.split('\t').collect();
        if f.len() < 8 { continue; }
        let handshake: i64 = f[4].parse().unwrap_or(0);
        let prx: u64 = f[5].parse().unwrap_or(0);
        let ptx: u64 = f[6].parse().unwrap_or(0);
        rx += prx; tx += ptx;
        if handshake > 0 { hs = Some(hs.map_or(handshake, |h| h.max(handshake))); }
        peers.push(json!({
            "publicKey": f[0],
            "endpoint": if f[2] == "(none)" { Value::Null } else { json!(f[2]) },
            "allowedIps": f[3],
            "lastHandshake": if handshake > 0 { json!(handshake) } else { Value::Null },
            "rxBytes": prx, "txBytes": ptx,
        }));
    }
    (peers, rx, tx, hs)
}

fn tool_status() -> ToolResult {
    let act = active();
    let mut names = configured();
    for a in &act { if !names.contains(a) { names.push(a.clone()); } }
    names.sort(); names.dedup();
    let tunnels: Vec<Value> = names.iter().map(|name| {
        let up = act.contains(name);
        if up {
            let (peers, rx, tx, hs) = parse_dump(name);
            json!({ "name": name, "up": true, "rxBytes": rx, "txBytes": tx,
                    "lastHandshake": hs, "peers": peers })
        } else {
            json!({ "name": name, "up": false, "rxBytes": 0, "txBytes": 0, "peers": [] })
        }
    }).collect();
    Ok(json!({ "tunnels": tunnels }))
}

fn param_str(p: &Value, key: &str) -> Result<String, (i64, String)> {
    p.get(key).and_then(Value::as_str).map(str::to_string)
        .ok_or((-32602, format!("param '{key}' requerido")))
}

fn tool_up(p: &Value) -> ToolResult {
    let t = param_str(p, "tunnel")?;
    if !valid_name(&t) { return Err((-32602, "nombre de tunel invalido".into())); }
    run("wg-quick", &["up", &t])?;
    Ok(json!({ "ok": true, "tunnel": t }))
}

fn tool_down(p: &Value) -> ToolResult {
    let t = param_str(p, "tunnel")?;
    if !valid_name(&t) { return Err((-32602, "nombre de tunel invalido".into())); }
    run("wg-quick", &["down", &t])?;
    Ok(json!({ "ok": true, "tunnel": t }))
}

fn tool_import(p: &Value) -> ToolResult {
    let src = param_str(p, "path")?;
    let src_path = PathBuf::from(&src);
    let name = src_path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    if !valid_name(name) { return Err((-32602, "nombre derivado del .conf invalido".into())); }
    let data = fs::read(&src_path).map_err(|e| (-32002, format!("no se pudo leer {src}: {e}")))?;
    let dst = PathBuf::from(WG_DIR).join(format!("{name}.conf"));
    fs::write(&dst, &data).map_err(|e| (-32003, format!("no se pudo escribir {}: {e}", dst.display())))?;
    // Claves/config WireGuard: permisos 0600 (frontera de seguridad, no recortable).
    let _ = fs::set_permissions(&dst, fs::Permissions::from_mode(0o600));
    Ok(json!({ "ok": true, "name": name }))
}

fn dispatch(method: &str, params: &Value) -> ToolResult {
    match method {
        "vpn.status" => tool_status(),
        "vpn.up" => tool_up(params),
        "vpn.down" => tool_down(params),
        "vpn.import" => tool_import(params),
        _ => Err((-32601, format!("metodo no encontrado: {method}"))),
    }
}

fn main() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();
    for line in stdin.lock().lines() {
        let line = match line { Ok(l) => l, Err(_) => break };
        if line.trim().is_empty() { continue; }
        let resp = match serde_json::from_str::<Request>(&line) {
            Ok(req) => match dispatch(&req.method, &req.params) {
                Ok(result) => Response { jsonrpc: "2.0", id: req.id, result: Some(result), error: None },
                Err((code, message)) => Response { jsonrpc: "2.0", id: req.id, result: None,
                    error: Some(json!({ "code": code, "message": message })) },
            },
            Err(e) => Response { jsonrpc: "2.0", id: None, result: None,
                error: Some(json!({ "code": -32700, "message": format!("parse error: {e}") })) },
        };
        let _ = writeln!(out, "{}", serde_json::to_string(&resp).unwrap());
        let _ = out.flush();
    }
}
