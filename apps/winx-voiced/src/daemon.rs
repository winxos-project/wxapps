// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winx-voiced daemon (ADR-0085 acción #4): servicio de despacho de voz.
// JSON-RPC 2.0 por línea sobre Unix socket /run/winx/voiced.sock — el mismo
// contrato de transporte que jarwinx-mesh (/run/winx/mesh.sock), para que los
// consumidores (winx-akid, winx-speech, Settings) hablen ambos igual.
//
// Métodos:
//   voice.status  {}                          → { satellites, policy, tts_ready }
//   voice.decide  {origin?, intent?}          → plan de despacho (como el CLI)
//   voice.speak   {text, origin?, intent?}    → sintetiza + plan; devuelve
//                                               { wav_b64, return_to, push_to,
//                                                 policy, push_undelivered }
//   voice.reload  {}                          → recarga voice.toml
//
// El push out-of-band a satélites (endpoint de altavoz del firmware, ADR-0085
// acción #6) sigue pendiente: dispatch_audio reporta esos destinos como
// no-entregados y el llamante decide el fallback.

use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::Path;
use std::sync::{Arc, Mutex};

use serde_json::{json, Value};

use winx_voiced::dispatcher::{decide, dispatch_audio};
use winx_voiced::mesh_client::{MeshApi, MeshClient};
use winx_voiced::policy::{load_config, VoiceConfig};
use winx_voiced::tts::{load_tts_config, TtsEngine, WinxTtsCli};

pub const VOICED_SOCK: &str = "/run/winx/voiced.sock";

/// Codificación base64 estándar sin depender de crates externos (el WAV va
/// embebido en la respuesta JSON).
fn b64(data: &[u8]) -> String {
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b = [
            chunk[0],
            chunk.get(1).copied().unwrap_or(0),
            chunk.get(2).copied().unwrap_or(0),
        ];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

struct State {
    cfg_path: Option<String>,
    cfg: VoiceConfig,
}

fn decision_json(dec: &winx_voiced::dispatcher::Decision) -> Value {
    json!({
        "policy": dec.plan.reason,
        "routing_reason": dec.route_reason,
        "primary_device": dec.primary_device,
        "return_to": dec.plan.return_to,
        "push_to": dec.plan.push_to,
        "include_pc": dec.plan.include_pc,
    })
}

fn handle_request(state: &Arc<Mutex<State>>, req: &Value) -> Value {
    let method = req.get("method").and_then(Value::as_str).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));
    let mesh = MeshClient::new();

    let result: anyhow::Result<Value> = match method {
        "voice.status" => {
            let sats = mesh.list_satellites().map(|s| s.len()).unwrap_or(0);
            let st = state.lock().expect("state lock");
            let tts_cfg = load_tts_config(st.cfg_path.as_deref());
            Ok(json!({
                "satellites": sats,
                "policy": st.cfg.routing.as_str(),
                // Listo si hay modelo configurado (el CLI tts se resuelve al hablar).
                "tts_ready": tts_cfg.model_dir.is_some(),
            }))
        }
        "voice.decide" => {
            let origin = params.get("origin").and_then(Value::as_str);
            let intent = params.get("intent").and_then(Value::as_str).unwrap_or("speak");
            let st = state.lock().expect("state lock");
            decide(&mesh, &st.cfg, origin, intent).map(|d| decision_json(&d))
        }
        "voice.speak" => {
            let text = params.get("text").and_then(Value::as_str).unwrap_or("");
            if text.is_empty() {
                Err(anyhow::anyhow!("voice.speak requiere 'text'"))
            } else {
                let origin = params.get("origin").and_then(Value::as_str);
                let intent = params.get("intent").and_then(Value::as_str).unwrap_or("speak");
                let (cfg, tts_cfg) = {
                    let st = state.lock().expect("state lock");
                    (st.cfg.clone(), load_tts_config(st.cfg_path.as_deref()))
                };
                let engine = WinxTtsCli::new(tts_cfg);
                engine.synthesize(text).and_then(|wav| {
                    let dec = decide(&mesh, &cfg, origin, intent)?;
                    // Push out-of-band a satélites: pendiente de firmware
                    // (ADR-0085 #6) — se reporta como no entregado.
                    let undelivered =
                        dispatch_audio(&dec.plan, &wav, |_dev, _wav| false, None::<fn()>);
                    let mut out = decision_json(&dec);
                    out["wav_b64"] = Value::String(b64(&wav));
                    out["wav_bytes"] = json!(wav.len());
                    out["push_undelivered"] = json!(undelivered);
                    Ok(out)
                })
            }
        }
        "voice.reload" => {
            let mut st = state.lock().expect("state lock");
            st.cfg = load_config(st.cfg_path.as_deref());
            Ok(json!({ "policy": st.cfg.routing.as_str() }))
        }
        other => Err(anyhow::anyhow!("método desconocido: {other}")),
    };

    let id = req.get("id").cloned().unwrap_or(Value::Null);
    match result {
        Ok(v) => json!({ "jsonrpc": "2.0", "id": id, "result": v }),
        Err(e) => json!({ "jsonrpc": "2.0", "id": id,
            "error": { "code": -32000, "message": format!("{e:#}") } }),
    }
}

fn serve_client(state: Arc<Mutex<State>>, stream: UnixStream) {
    let mut writer = match stream.try_clone() {
        Ok(w) => w,
        Err(_) => return,
    };
    let reader = BufReader::new(stream);
    for line in reader.lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let resp = match serde_json::from_str::<Value>(&line) {
            Ok(req) => handle_request(&state, &req),
            Err(e) => json!({ "jsonrpc": "2.0", "id": Value::Null,
                "error": { "code": -32700, "message": format!("parse error: {e}") } }),
        };
        let mut buf = resp.to_string();
        buf.push('\n');
        if writer.write_all(buf.as_bytes()).is_err() {
            break;
        }
    }
}

/// Bucle principal del servicio (`winx-voiced daemon`). Bloquea hasta SIGTERM.
pub fn run(cfg_path: Option<String>) -> anyhow::Result<()> {
    let cfg = load_config(cfg_path.as_deref());
    let state = Arc::new(Mutex::new(State { cfg_path, cfg }));

    std::fs::create_dir_all("/run/winx").ok();
    if Path::new(VOICED_SOCK).exists() {
        std::fs::remove_file(VOICED_SOCK).ok();
    }
    let listener = UnixListener::bind(VOICED_SOCK)
        .map_err(|e| anyhow::anyhow!("no se pudo crear {VOICED_SOCK}: {e}"))?;
    eprintln!("[winx-voiced] daemon escuchando en {VOICED_SOCK}");

    for stream in listener.incoming() {
        match stream {
            Ok(s) => {
                let st = Arc::clone(&state);
                std::thread::spawn(move || serve_client(st, s));
            }
            Err(e) => eprintln!("[winx-voiced] accept: {e}"),
        }
    }
    Ok(())
}
