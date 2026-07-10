// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-diskd — sidecar de winx-disk-manager (P1, nativización). Envuelve el CLI `lsblk`/`df`.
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

fn dispatch(method: &str, _p: &Value) -> Result<Value, (i64, String)> {
    match method {
        "disk.list" => {
            let raw = run("lsblk", &["-J", "-o", "NAME,SIZE,TYPE,MOUNTPOINT"])?;
            let v: Value = serde_json::from_str(&raw).map_err(|e| (-32010, format!("lsblk json: {e}")))?;
            let mut rows = vec![];
            if let Some(devs) = v.get("blockdevices").and_then(Value::as_array) {
                for d in devs { flatten(d, 0, &mut rows); }
            }
            Ok(json!(rows))
        }
        "disk.usage" => {
            let raw = run("df", &["-B1", "--output=target,size,used,avail"])?;
            let rows: Vec<Value> = raw.lines().skip(1).filter_map(|l| {
                let f: Vec<&str> = l.split_whitespace().collect();
                if f.len() < 4 { return None; }
                Some(json!({ "id": f[0], "name": f[0], "size": f[1], "used": f[2], "avail": f[3] }))
            }).collect();
            Ok(json!(rows))
        }
        _ => Err((-32601, format!("metodo no encontrado: {method}"))),
    }
}

fn flatten(d: &Value, depth: usize, rows: &mut Vec<Value>) {
    let name = d.get("name").and_then(Value::as_str).unwrap_or("");
    let pad = if depth > 0 { format!("{}{}", " ".repeat(depth * 2), name) } else { name.to_string() };
    rows.push(json!({ "id": name, "name": pad,
        "size": d.get("size").cloned().unwrap_or(json!("")),
        "type": d.get("type").cloned().unwrap_or(json!("")),
        "mount": d.get("mountpoint").cloned().unwrap_or(json!("")) }));
    if let Some(ch) = d.get("children").and_then(Value::as_array) {
        for c in ch { flatten(c, depth + 1, rows); }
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
