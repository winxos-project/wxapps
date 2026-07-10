// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use mdns_sd::{ServiceDaemon, ServiceEvent, ServiceInfo};
use tokio::sync::RwLock;
use tracing::{debug, info};

use crate::peer::{Peer, PeerKind, PeerTable};

/// Advertise this node and discover peers using mDNS (DNS-SD).
///
/// This node registers itself under `node_type`
/// (`<hostname>._jarwinx-mesh._tcp.local.`, TXT `aki_tools`, `version`) and
/// browses BOTH `node_type` (full WinX nodes) and `sat_type`
/// (`_jarwinx-sat._tcp`, JarWinX voice satellites — ADR-0085). Satellites are
/// inserted with `PeerKind::Satellite` and their TXT metadata
/// (`device_id`, `name`, `caps`, `rssi`).
pub async fn run(
    peers: Arc<RwLock<PeerTable>>,
    node_type: &str,
    sat_type: &str,
    port: u16,
) -> anyhow::Result<()> {
    let daemon = ServiceDaemon::new()?;

    // Build local service info (this node is a `node`, never a satellite).
    let hostname = gethostname::gethostname()
        .into_string()
        .unwrap_or_else(|_| "winx-node".to_owned());
    let local_ip = local_ip_address::local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "127.0.0.1".to_owned());
    let instance_name = format!("{hostname}.{node_type}");

    let mut props: HashMap<String, String> = HashMap::new();
    props.insert("version".to_owned(), "0.1".to_owned());
    let tools = query_aki_tools().await.unwrap_or_else(|err| {
        debug!("aki: tool query failed ({err}); advertising default tool set");
        default_aki_tools()
    });
    props.insert("aki_tools".to_owned(), tools.join(","));

    let svc = ServiceInfo::new(
        node_type,
        &hostname,
        &format!("{hostname}.local."),
        &local_ip,
        port,
        props,
    )?;
    daemon.register(svc)?;
    info!("mDNS: registered '{instance_name}' on {local_ip}:{port}");

    // Browse for both peer classes.
    let recv_node = daemon.browse(node_type)?;
    let recv_sat = daemon.browse(sat_type)?;
    let mut last_cleanup = Instant::now();

    loop {
        while let Ok(event) = recv_node.try_recv() {
            handle_event(&peers, event, PeerKind::Node, &hostname).await;
        }
        while let Ok(event) = recv_sat.try_recv() {
            handle_event(&peers, event, PeerKind::Satellite, &hostname).await;
        }

        // Prune stale peers every 60 s.
        if last_cleanup.elapsed() > Duration::from_secs(60) {
            peers.write().await.prune(Duration::from_secs(120));
            last_cleanup = Instant::now();
        }

        tokio::time::sleep(Duration::from_millis(500)).await;
    }
}

/// Handle one mDNS event for a given peer class.
async fn handle_event(
    peers: &Arc<RwLock<PeerTable>>,
    event: ServiceEvent,
    kind: PeerKind,
    self_hostname: &str,
) {
    match event {
        ServiceEvent::ServiceResolved(info) => {
            let id = info.get_fullname().to_owned();
            // Skip self (only meaningful for the node browse).
            if kind == PeerKind::Node && id.contains(self_hostname) {
                return;
            }
            let peer = build_peer(&id, &info, kind);
            info!("mDNS: {kind:?} discovered: {id}");
            peers.write().await.insert(peer);
        }
        ServiceEvent::ServiceRemoved(_, fullname) => {
            debug!("mDNS: peer removed: {fullname}");
            peers.write().await.remove(&fullname);
        }
        _ => {}
    }
}

/// Build a `Peer` from a resolved mDNS service, reading the TXT records that
/// apply to its class.
fn build_peer(id: &str, info: &ServiceInfo, kind: PeerKind) -> Peer {
    let ip = info
        .get_addresses()
        .iter()
        .next()
        .map(|a| a.to_string())
        .unwrap_or_default();

    let (aki_tools, device_id, name, caps, rssi) = match kind {
        PeerKind::Node => {
            let tools = csv_prop(info, "aki_tools");
            (tools, None, None, Vec::new(), None)
        }
        PeerKind::Satellite => {
            let device_id = info.get_property_val_str("device_id").map(str::to_owned);
            let name = info.get_property_val_str("name").map(str::to_owned);
            let caps = csv_prop(info, "caps");
            let rssi = info
                .get_property_val_str("rssi")
                .and_then(|s| s.trim().parse::<i32>().ok());
            (Vec::new(), device_id, name, caps, rssi)
        }
    };

    Peer::discovered(
        id.to_owned(),
        info.get_hostname().to_owned(),
        ip,
        info.get_port(),
        kind,
        aki_tools,
        device_id,
        name,
        caps,
        rssi,
    )
}

/// Parse a comma-separated TXT property into a trimmed, non-empty list.
fn csv_prop(info: &ServiceInfo, key: &str) -> Vec<String> {
    info.get_property_val_str(key)
        .unwrap_or("")
        .split(',')
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
        .collect()
}

/// Path to the AKI broker socket exposed by the kernel module (ADR-0005).
const AKI_SOCKET_PATH: &str = "/run/winx/aki.sock";

/// Default WinX tool set advertised when the AKI broker is unreachable.
/// Mirrors the v1.0 minimum surface defined in docs/01_Arquitectura_Kernel.md §AKI.
fn default_aki_tools() -> Vec<String> {
    vec![
        "winx.exec".to_owned(),
        "winx.fs.search".to_owned(),
        "winx.notify".to_owned(),
    ]
}

/// Query the local AKI broker for the list of currently exposed tool ids.
/// The broker speaks a single-line newline-delimited JSON request/response on
/// its UNIX socket; we send `{"method":"tools.list"}` and parse the reply.
async fn query_aki_tools() -> anyhow::Result<Vec<String>> {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::UnixStream;

    let mut sock = tokio::time::timeout(
        Duration::from_millis(500),
        UnixStream::connect(AKI_SOCKET_PATH),
    )
    .await??;

    sock.write_all(b"{\"method\":\"tools.list\"}\n").await?;
    sock.shutdown().await.ok();

    let mut buf = Vec::with_capacity(4096);
    tokio::time::timeout(Duration::from_secs(1), sock.read_to_end(&mut buf)).await??;

    #[derive(serde::Deserialize)]
    struct Reply {
        tools: Vec<String>,
    }
    let reply: Reply = serde_json::from_slice(&buf)?;
    Ok(reply.tools)
}
