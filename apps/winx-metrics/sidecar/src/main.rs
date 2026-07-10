// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-metricsd — sidecar de winx-metrics (P1, nativización). Envuelve lecturas de `/proc` (sin CLI).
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

fn read_first(path: &str) -> String {
    std::fs::read_to_string(path).unwrap_or_default().lines().next().unwrap_or("").to_string()
}

fn dispatch(method: &str, _p: &Value) -> Result<Value, (i64, String)> {
    match method {
        "metrics.snapshot" => {
            let load = read_first("/proc/loadavg");
            let load1 = load.split_whitespace().next().unwrap_or("0").parse::<f64>().unwrap_or(0.0);
            let mem = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
            let get = |k: &str| mem.lines().find(|l| l.starts_with(k))
                .and_then(|l| l.split_whitespace().nth(1)).and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.0);
            let total = get("MemTotal:"); let avail = get("MemAvailable:");
            let mem_pct = if total > 0.0 { ((total - avail) / total * 100.0).round() } else { 0.0 };
            let procs = std::fs::read_dir("/proc").map(|rd| rd.flatten()
                .filter(|e| e.file_name().to_string_lossy().chars().all(|c| c.is_ascii_digit())).count()).unwrap_or(0);
            Ok(json!({ "load": load1, "memUsedPct": mem_pct, "diskUsedPct": 0, "procs": procs }))
        }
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
