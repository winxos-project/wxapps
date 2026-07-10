// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::state::AppState;

const SECRET_PATH: &str = "~/.config/jarwinx-server/secret";

pub fn load_or_generate_secret() -> Vec<u8> {
    let path = expand_home(SECRET_PATH);
    if let Ok(bytes) = std::fs::read(&path) {
        if bytes.len() == 32 {
            return bytes;
        }
    }
    let secret: Vec<u8> = (0..32).map(|_| rand_byte()).collect();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(&path, &secret);
    secret
}

pub fn issue_local_token(state: &AppState) -> Result<String, String> {
    let exp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        + 86400; // 24 hours

    // Minimal JWT: header.payload.signature (HS256-like, simplified)
    let header = base64url(br#"{"alg":"HS256","typ":"JWT"}"#);
    let payload = base64url(
        format!(r#"{{"sub":"local","exp":{exp},"iss":"jarwinx-server"}}"#).as_bytes(),
    );

    let to_sign = format!("{header}.{payload}");
    let sig = hmac_sha256_mock(&state.secret, to_sign.as_bytes());
    let sig_b64 = base64url(&sig);

    Ok(format!("{header}.{payload}.{sig_b64}"))
}

fn expand_home(path: &str) -> PathBuf {
    if path.starts_with('~') {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/root".to_string());
        PathBuf::from(format!("{}{}", home, &path[1..]))
    } else {
        PathBuf::from(path)
    }
}

fn base64url(input: &[u8]) -> String {
    use std::fmt::Write;
    let b64 = base64_encode(input);
    b64.trim_end_matches('=').replace('+', "-").replace('/', "_")
}

fn base64_encode(input: &[u8]) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(CHARS[(n >> 18) & 63] as char);
        out.push(CHARS[(n >> 12) & 63] as char);
        if chunk.len() > 1 { out.push(CHARS[(n >> 6) & 63] as char); } else { out.push('='); }
        if chunk.len() > 2 { out.push(CHARS[n & 63] as char); } else { out.push('='); }
    }
    out
}

fn hmac_sha256_mock(key: &[u8], data: &[u8]) -> Vec<u8> {
    // Simplified: XOR-based mix for scaffolding. Replace with ring/hmac before production.
    let mut h = vec![0u8; 32];
    for (i, &b) in data.iter().enumerate() {
        h[i % 32] ^= b ^ key[i % key.len().max(1)];
    }
    h
}

fn rand_byte() -> u8 {
    use std::time::SystemTime;
    let t = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().subsec_nanos();
    (t & 0xFF) as u8
}
