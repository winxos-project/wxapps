// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// jarwinx-mesh-cli — command-line interface to the jarwinx-mesh daemon.
//
// Usage:
//   jarwinx-mesh-cli list-peers
//   jarwinx-mesh-cli ping <peer-id>
//   jarwinx-mesh-cli connect <peer-id>
//   jarwinx-mesh-cli disconnect <peer-id>
//
// Communicates with the daemon via the JSON-RPC 2.0 Unix socket at
// /run/winx/mesh.sock.

use std::io::{BufRead, Write};
use std::os::unix::net::UnixStream;

use anyhow::{bail, Context, Result};
use serde_json::{json, Value};

const SOCK: &str = "/run/winx/mesh.sock";

fn rpc(method: &str, params: Value) -> Result<Value> {
    let mut stream =
        UnixStream::connect(SOCK).with_context(|| format!("cannot connect to {SOCK}\nIs the jarwinx-mesh daemon running?  (systemctl start jarwinx-mesh.service)"))?;

    let request = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": method,
        "params": params,
    });

    let payload = serde_json::to_string(&request)? + "\n";
    stream
        .write_all(payload.as_bytes())
        .context("send RPC request")?;

    let mut line = String::new();
    std::io::BufReader::new(&stream)
        .read_line(&mut line)
        .context("read RPC response")?;

    let resp: Value = serde_json::from_str(&line).context("parse RPC response")?;

    if let Some(err) = resp.get("error") {
        let msg = err
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("unknown error");
        bail!("daemon error: {msg}");
    }

    resp.get("result")
        .cloned()
        .ok_or_else(|| anyhow::anyhow!("empty result in RPC response"))
}

// ── Subcommand handlers ───────────────────────────────────────────────────────

fn cmd_list_peers() -> Result<()> {
    let result = rpc("mesh.list_peers", json!({}))?;
    let peers = result.as_array().cloned().unwrap_or_default();

    if peers.is_empty() {
        println!("No peers discovered yet.");
        println!("(Ensure other WinX nodes are running jarwinx-mesh on the same LAN)");
        return Ok(());
    }

    println!("{:<40}  {:<20}  {:<6}  {}", "ID", "HOSTNAME", "PORT", "AKI TOOLS");
    println!("{}", "-".repeat(90));

    for p in &peers {
        let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("?");
        let hostname = p.get("hostname").and_then(|v| v.as_str()).unwrap_or("?");
        let port = p.get("port").and_then(|v| v.as_u64()).unwrap_or(0);
        let tools: Vec<&str> = p
            .get("aki_tools")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(|t| t.as_str()).collect())
            .unwrap_or_default();
        let tools_str = tools.join(", ");
        let id_short = if id.len() > 38 { &id[..38] } else { id };
        println!("{id_short:<40}  {hostname:<20}  {port:<6}  {tools_str}");
    }

    println!("\n{} peer(s) found.", peers.len());
    Ok(())
}

fn cmd_list_sats() -> Result<()> {
    let result = rpc("mesh.list_satellites", json!({}))?;
    let sats = result.as_array().cloned().unwrap_or_default();

    if sats.is_empty() {
        println!("No JarWinX satellites discovered yet.");
        println!("(Ensure ESP32-S3-JarWinX devices advertise _jarwinx-sat._tcp on this LAN)");
        return Ok(());
    }

    println!("{:<28}  {:<16}  {:<14}  {:<6}  {}", "DEVICE", "NAME", "CAPS", "RSSI", "IP");
    println!("{}", "-".repeat(80));
    for p in &sats {
        let device = p.get("device_id").and_then(|v| v.as_str()).unwrap_or("?");
        let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("?");
        let caps: Vec<&str> = p
            .get("caps")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().filter_map(|t| t.as_str()).collect())
            .unwrap_or_default();
        let rssi = p
            .get("rssi")
            .and_then(|v| v.as_i64())
            .map(|r| r.to_string())
            .unwrap_or_else(|| "—".to_owned());
        let ip = p.get("ip").and_then(|v| v.as_str()).unwrap_or("?");
        println!("{device:<28}  {name:<16}  {:<14}  {rssi:<6}  {ip}", caps.join(","));
    }
    println!("\n{} satellite(s) found.", sats.len());
    Ok(())
}

fn cmd_route(intent: &str) -> Result<()> {
    let result = rpc("mesh.route_nearest", json!({ "intent": intent }))?;
    let reason = result.get("reason").and_then(|v| v.as_str()).unwrap_or("?");
    match result.get("target").and_then(|v| v.as_str()) {
        Some(target) => {
            let score = result.get("score").and_then(|v| v.as_f64()).unwrap_or(0.0);
            println!("nearest for '{intent}': {target}  (reason={reason}, score={score})");
        }
        None => println!("no satellite available for '{intent}' (reason={reason})"),
    }
    Ok(())
}

fn cmd_ping(peer_id: &str) -> Result<()> {
    println!("Pinging peer: {peer_id}");
    let result = rpc("mesh.ping", json!({ "id": peer_id }))?;
    let ok = result.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    let latency = result
        .get("latency_ms")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    if ok {
        println!("REACHABLE — {latency} ms (TCP probe to peer port)");
    } else {
        println!("UNREACHABLE — TCP probe failed (peer may be firewalled or offline)");
    }
    Ok(())
}

fn cmd_connect(peer_id: &str) -> Result<()> {
    println!("Connecting to peer: {peer_id}");
    // Will fail with 501 until F2 PQC handshake is implemented.
    rpc("mesh.connect", json!({ "id": peer_id }))?;
    println!("Connected.");
    Ok(())
}

fn cmd_disconnect(peer_id: &str) -> Result<()> {
    println!("Disconnecting from peer: {peer_id}");
    rpc("mesh.disconnect", json!({ "id": peer_id }))?;
    println!("Disconnected.");
    Ok(())
}

// ── Main ──────────────────────────────────────────────────────────────────────

fn usage() {
    eprintln!(
        "Usage:
  jarwinx-mesh-cli list-peers
  jarwinx-mesh-cli list-sats
  jarwinx-mesh-cli route [speak|act|notify]
  jarwinx-mesh-cli ping <peer-id>
  jarwinx-mesh-cli connect <peer-id>
  jarwinx-mesh-cli disconnect <peer-id>

Options:
  -h, --help    Show this message

The daemon must be running: systemctl start jarwinx-mesh.service"
    );
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();

    let result = match args.first().map(|s| s.as_str()) {
        Some("list-peers") => cmd_list_peers(),
        Some("list-sats") => cmd_list_sats(),
        Some("route") => cmd_route(args.get(1).map(|s| s.as_str()).unwrap_or("speak")),
        Some("ping") => match args.get(1) {
            Some(id) => cmd_ping(id),
            None => {
                eprintln!("error: missing <peer-id> argument");
                usage();
                std::process::exit(2);
            }
        },
        Some("connect") => match args.get(1) {
            Some(id) => cmd_connect(id),
            None => {
                eprintln!("error: missing <peer-id> argument");
                usage();
                std::process::exit(2);
            }
        },
        Some("disconnect") => match args.get(1) {
            Some(id) => cmd_disconnect(id),
            None => {
                eprintln!("error: missing <peer-id> argument");
                usage();
                std::process::exit(2);
            }
        },
        Some("-h") | Some("--help") | None => {
            usage();
            return;
        }
        Some(other) => {
            eprintln!("error: unknown subcommand: {other}");
            usage();
            std::process::exit(2);
        }
    };

    if let Err(e) = result {
        eprintln!("error: {e:#}");
        std::process::exit(1);
    }
}
