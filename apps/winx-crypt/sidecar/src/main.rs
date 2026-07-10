// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-cryptd — sidecar de winx-crypt (P1, nativización). Envuelve `lsblk`/`cryptsetup` (LUKS).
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
        "crypt.list" => {
            let raw = run("lsblk", &["-J", "-o", "NAME,TYPE,FSTYPE"])?;
            let v: Value = serde_json::from_str(&raw).map_err(|e| (-32010, format!("lsblk json: {e}")))?;
            let mut rows = vec![];
            fn walk(d: &Value, rows: &mut Vec<Value>) {
                if d.get("fstype").and_then(Value::as_str) == Some("crypto_LUKS") {
                    let name = d.get("name").and_then(Value::as_str).unwrap_or("");
                    let open = d.get("children").and_then(Value::as_array).map(|a| !a.is_empty()).unwrap_or(false);
                    rows.push(json!({ "id": name, "name": name, "device": format!("/dev/{name}"), "open": open }));
                }
                if let Some(ch) = d.get("children").and_then(Value::as_array) { for c in ch { walk(c, rows); } }
            }
            if let Some(devs) = v.get("blockdevices").and_then(Value::as_array) { for d in devs { walk(d, &mut rows); } }
            Ok(json!(rows))
        }
        "crypt.open" => { let dev = pstr(p, "device")?; let name = pstr(p, "name")?;
            // ponytail: la passphrase se pasará por el broker AKI (prompt seguro); aquí abre interactivo.
            run("cryptsetup", &["open", &dev, &name])?; Ok(json!({ "ok": true })) }
        "crypt.close" => { run("cryptsetup", &["close", &pstr(p, "name")?])?; Ok(json!({ "ok": true })) }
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
