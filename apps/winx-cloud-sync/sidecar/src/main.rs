// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-cloud-syncd — sidecar de winx-cloud-sync (P1, nativización). Envuelve el CLI `rclone`.
//! Publica sus tools por JSON-RPC 2.0 (stdin/stdout). No reimplementa el motor.

use std::io::{self, BufRead, Write};
use std::process::Command;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[allow(dead_code)]
fn run(cmd: &str, args: &[&str]) -> Result<String, (i64, String)> {
    let out = Command::new(cmd).args(args).output()
        .map_err(|e| (-32000, format!("no se pudo ejecutar {cmd}: {e}")))?;
    if !out.status.success() {
        return Err((-32001, format!("{cmd} fallo: {}", String::from_utf8_lossy(&out.stderr).trim())));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

#[allow(dead_code)]
fn pstr(p: &Value, k: &str) -> Result<String, (i64, String)> {
    p.get(k).and_then(Value::as_str).map(str::to_string).ok_or((-32602, format!("param '{k}' requerido")))
}

fn dispatch(method: &str, p: &Value) -> Result<Value, (i64, String)> {
    match method {
        "rclone.remotes" => {
            let raw = run("rclone", &["listremotes"])?;
            let v: Vec<Value> = raw.lines().filter(|l| !l.is_empty())
                .map(|l| { let name = l.trim_end_matches(':'); json!({ "id": name, "name": name }) }).collect();
            Ok(json!(v))
        }
        "rclone.status" => Ok(json!({ "ok": true, "version": run("rclone", &["version"]).unwrap_or_default().lines().next().unwrap_or("").to_string() })),
        "rclone.sync" => { let remote = pstr(p, "remote")?; let path = pstr(p, "path")?;
            run("rclone", &["sync", &format!("{remote}:"), &path])?; Ok(json!({ "ok": true })) }
        _ => Err((-32601, format!("metodo no encontrado: {method}"))),
    }
}

#[derive(Deserialize)]
struct Request { id: Option<Value>, method: String, #[serde(default)] params: Value }
#[derive(Serialize)]
struct Response { jsonrpc: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")] id: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")] result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")] error: Option<Value> }

fn main() {
    let stdin = io::stdin(); let stdout = io::stdout(); let mut out = stdout.lock();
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
        let _ = writeln!(out, "{}", serde_json::to_string(&resp).unwrap()); let _ = out.flush();
    }
}
