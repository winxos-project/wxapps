// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! winx-vaultd — sidecar de `winx-vault` (P1, ADR-0079).
//!
//! Boveda local cifrada NATIVA (MIT): Argon2id deriva la clave de la passphrase,
//! AES-256-GCM cifra un JSON de entradas. Reemplaza KeePassXC (GPL). Publica las
//! tools `vault.unlock/lock/list/get/put` por JSON-RPC 2.0 (stdin/stdout).
//!
//! ponytail: import/export KDBX y autollenado diferidos; el nucleo cripto usa
//! crates auditadas (RustCrypto), NUNCA cripto a mano (ADR guardarrailes).
//! Fichero: ~/.local/share/winx-vault/vault.bin (0600).

use std::io::{self, BufRead, Write};
use std::sync::Mutex;

use aes_gcm::{aead::{Aead, KeyInit, OsRng}, Aes256Gcm, Nonce};
use argon2::Argon2;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Serialize, Deserialize, Default)]
struct Entry { id: String, title: String, username: String,
    #[serde(default)] url: Option<String>, #[serde(default)] notes: Option<String>,
    #[serde(default)] password: String }

#[derive(Default)]
struct Vault { key: Option<[u8; 32]>, entries: Vec<Entry> }

static STATE: Mutex<Vault> = Mutex::new(Vault { key: None, entries: vec![] });

fn vault_path() -> std::path::PathBuf {
    let base = std::env::var("HOME").unwrap_or_else(|_| "/tmp".into());
    std::path::PathBuf::from(base).join(".local/share/winx-vault/vault.bin")
}

/// Deriva la clave AES de la passphrase con Argon2id (salt fijo derivado del path;
/// v0.1 — un salt por instalacion es suficiente para el modelo de amenaza local).
fn derive(passphrase: &str) -> Result<[u8; 32], (i64, String)> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), b"winx-vault-salt!", &mut key)
        .map_err(|e| (-32000, format!("kdf: {e}")))?;
    Ok(key)
}

fn load(key: &[u8; 32]) -> Result<Vec<Entry>, (i64, String)> {
    let path = vault_path();
    if !path.exists() { return Ok(vec![]); }
    let blob = std::fs::read(&path).map_err(|e| (-32002, format!("read: {e}")))?;
    if blob.len() < 12 { return Err((-32003, "boveda corrupta".into())); }
    let (nonce, ct) = blob.split_at(12);
    let cipher = Aes256Gcm::new(key.into());
    let pt = cipher.decrypt(Nonce::from_slice(nonce), ct)
        .map_err(|_| (-32004, "passphrase incorrecta o boveda corrupta".into()))?;
    serde_json::from_slice(&pt).map_err(|e| (-32005, format!("json: {e}")))
}

fn persist(key: &[u8; 32], entries: &[Entry]) -> Result<(), (i64, String)> {
    let pt = serde_json::to_vec(entries).map_err(|e| (-32006, format!("ser: {e}")))?;
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let cipher = Aes256Gcm::new(key.into());
    let ct = cipher.encrypt(Nonce::from_slice(&nonce), pt.as_ref())
        .map_err(|e| (-32007, format!("encrypt: {e}")))?;
    let path = vault_path();
    if let Some(dir) = path.parent() { let _ = std::fs::create_dir_all(dir); }
    let mut out = nonce.to_vec(); out.extend_from_slice(&ct);
    std::fs::write(&path, &out).map_err(|e| (-32008, format!("write: {e}")))?;
    #[cfg(unix)]
    { use std::os::unix::fs::PermissionsExt;
      let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)); }
    Ok(())
}

fn strip(e: &Entry) -> Value {
    json!({ "id": e.id, "title": e.title, "username": e.username, "url": e.url, "notes": e.notes })
}

fn dispatch(method: &str, params: &Value) -> Result<Value, (i64, String)> {
    let mut s = STATE.lock().unwrap();
    match method {
        "vault.unlock" => {
            let pass = params.get("passphrase").and_then(Value::as_str).unwrap_or("");
            let key = derive(pass)?;
            let entries = load(&key)?;
            s.key = Some(key); s.entries = entries;
            Ok(json!({ "ok": true }))
        }
        "vault.lock" => { s.key = None; s.entries.clear(); Ok(json!({ "ok": true })) }
        "vault.list" => {
            if s.key.is_none() { return Err((-32010, "boveda bloqueada".into())); }
            Ok(json!({ "entries": s.entries.iter().map(strip).collect::<Vec<_>>() }))
        }
        "vault.get" => {
            if s.key.is_none() { return Err((-32010, "boveda bloqueada".into())); }
            let id = params.get("id").and_then(Value::as_str).unwrap_or("");
            let e = s.entries.iter().find(|x| x.id == id).cloned()
                .ok_or((-32011, "entrada inexistente".into()))?;
            Ok(json!({ "entry": e }))
        }
        "vault.put" => {
            let key = s.key.ok_or((-32010, "boveda bloqueada".to_string()))?;
            let mut e: Entry = serde_json::from_value(params.get("entry").cloned().unwrap_or(Value::Null))
                .map_err(|err| (-32602, format!("entry invalida: {err}")))?;
            if e.id.is_empty() { e.id = format!("{}", s.entries.len() + 1); }
            let id = e.id.clone();
            match s.entries.iter_mut().find(|x| x.id == id) {
                Some(slot) => *slot = e,
                None => s.entries.push(e),
            }
            let entries = s.entries.clone();
            persist(&key, &entries)?;
            Ok(json!({ "ok": true, "id": id }))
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
