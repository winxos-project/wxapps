// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::collections::HashMap;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

/// Class of mesh participant (ADR-0085).
///
/// `Node` is a full WinX node (advertises `_jarwinx-mesh._tcp`, exposes AKI
/// tools, accepts PQC sessions). `Satellite` is a voice/IO endpoint such as an
/// ESP32-S3-JarWinX (advertises `_jarwinx-sat._tcp`); it has capabilities and a
/// proximity signal but no AKI tool surface.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PeerKind {
    Node,
    Satellite,
}

impl Default for PeerKind {
    fn default() -> Self {
        PeerKind::Node
    }
}

/// A discovered peer on the LAN — either a WinX node or a JarWinX satellite.
/// Note: not Deserialize — peers are created by mDNS discovery, never from JSON.
#[derive(Debug, Clone, Serialize)]
pub struct Peer {
    pub id: String,
    pub hostname: String,
    pub ip: String,
    pub port: u16,
    pub kind: PeerKind,
    pub aki_tools: Vec<String>,
    /// Satellite-only metadata (empty/None for nodes).
    pub device_id: Option<String>,
    pub name: Option<String>,
    pub caps: Vec<String>,
    /// Proximity signal (ADR-0085), in order of preference:
    /// 1. `rssi` (dBm; closer to 0 = stronger/nearer) reported in TXT/heartbeat.
    /// 2. `last_interaction` (recency proxy: the satellite the user last spoke to).
    /// 3. `last_latency_ms` (TCP probe latency, updated by `mesh.ping`).
    pub rssi: Option<i32>,
    #[serde(skip)]
    pub last_interaction: Option<Instant>,
    pub last_latency_ms: Option<u64>,
    #[serde(skip)]
    pub last_seen: Instant,
}

impl Peer {
    /// Construct a freshly-discovered peer (sets `last_seen` to now and leaves
    /// the proximity recency/latency fields empty).
    pub fn discovered(
        id: String,
        hostname: String,
        ip: String,
        port: u16,
        kind: PeerKind,
        aki_tools: Vec<String>,
        device_id: Option<String>,
        name: Option<String>,
        caps: Vec<String>,
        rssi: Option<i32>,
    ) -> Self {
        Self {
            id,
            hostname,
            ip,
            port,
            kind,
            aki_tools,
            device_id,
            name,
            caps,
            rssi,
            last_interaction: None,
            last_latency_ms: None,
            last_seen: Instant::now(),
        }
    }
}

/// Serialisable snapshot used in JSON-RPC responses.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeerInfo {
    pub id: String,
    pub hostname: String,
    pub ip: String,
    pub port: u16,
    pub kind: PeerKind,
    pub aki_tools: Vec<String>,
    pub device_id: Option<String>,
    pub name: Option<String>,
    pub caps: Vec<String>,
    pub rssi: Option<i32>,
    pub last_latency_ms: Option<u64>,
}

impl From<&Peer> for PeerInfo {
    fn from(p: &Peer) -> Self {
        Self {
            id: p.id.clone(),
            hostname: p.hostname.clone(),
            ip: p.ip.clone(),
            port: p.port,
            kind: p.kind,
            aki_tools: p.aki_tools.clone(),
            device_id: p.device_id.clone(),
            name: p.name.clone(),
            caps: p.caps.clone(),
            rssi: p.rssi,
            last_latency_ms: p.last_latency_ms,
        }
    }
}

/// Result of a `mesh.route_nearest` selection (ADR-0085).
#[derive(Debug, Clone, Serialize)]
pub struct RouteTarget {
    pub target: String,
    pub score: f64,
    /// Which tier of the proximity metric decided: `rssi` | `recency` |
    /// `latency` | `fallback`.
    pub reason: String,
}

/// Capability required by a routing intent. `None` = no capability filter.
fn required_cap(intent: &str) -> Option<&'static str> {
    match intent {
        "speak" => Some("spk"),
        "act" => Some("screen"),
        _ => None, // "notify" and unknown intents: any satellite is eligible.
    }
}

/// In-memory table of discovered peers (nodes + satellites).
#[derive(Debug, Default)]
pub struct PeerTable {
    inner: HashMap<String, Peer>,
}

impl PeerTable {
    pub fn new() -> Self {
        Self::default()
    }

    /// Insert or refresh a peer. mDNS re-resolution (heartbeats) must NOT wipe
    /// the proximity recency/latency we have learned, so those are carried over
    /// from an existing entry unless the incoming peer already sets them.
    pub fn insert(&mut self, mut peer: Peer) {
        if let Some(old) = self.inner.get(&peer.id) {
            if peer.last_interaction.is_none() {
                peer.last_interaction = old.last_interaction;
            }
            if peer.last_latency_ms.is_none() {
                peer.last_latency_ms = old.last_latency_ms;
            }
        }
        self.inner.insert(peer.id.clone(), peer);
    }

    pub fn remove(&mut self, id: &str) {
        self.inner.remove(id);
    }

    pub fn list(&self) -> Vec<PeerInfo> {
        self.inner.values().map(PeerInfo::from).collect()
    }

    pub fn satellites(&self) -> Vec<PeerInfo> {
        self.inner
            .values()
            .filter(|p| p.kind == PeerKind::Satellite)
            .map(PeerInfo::from)
            .collect()
    }

    pub fn get(&self, id: &str) -> Option<PeerInfo> {
        self.inner.get(id).map(PeerInfo::from)
    }

    /// Mark a satellite as the one the user just interacted with (recency tier).
    /// Called by `winx-voiced` when a satellite originates a voice request.
    pub fn touch(&mut self, id: &str) -> bool {
        match self.inner.get_mut(id) {
            Some(p) => {
                p.last_interaction = Some(Instant::now());
                true
            }
            None => false,
        }
    }

    /// Record the latest TCP probe latency (latency tier), set by `mesh.ping`.
    pub fn set_latency(&mut self, id: &str, ms: u64) {
        if let Some(p) = self.inner.get_mut(id) {
            p.last_latency_ms = Some(ms);
        }
    }

    /// Select the nearest satellite for an intent (ADR-0085).
    ///
    /// Degradable metric, in strict order of preference: RSSI → recency →
    /// latency → arbitrary (stable by id). Only satellites with the capability
    /// required by `intent` are eligible; `exclude` drops specific ids.
    pub fn nearest(&self, intent: &str, exclude: &[String]) -> Option<RouteTarget> {
        let cap = required_cap(intent);
        let mut cands: Vec<&Peer> = self
            .inner
            .values()
            .filter(|p| p.kind == PeerKind::Satellite)
            .filter(|p| !exclude.iter().any(|e| e == &p.id))
            .filter(|p| match cap {
                Some(c) => p.caps.iter().any(|x| x == c),
                None => true,
            })
            .collect();

        if cands.is_empty() {
            return None;
        }

        // Tier 1 — RSSI: strongest (closest to 0) wins.
        if cands.iter().any(|p| p.rssi.is_some()) {
            cands.sort_by(|a, b| b.rssi.unwrap_or(i32::MIN).cmp(&a.rssi.unwrap_or(i32::MIN)));
            let best = cands[0];
            return Some(RouteTarget {
                target: best.id.clone(),
                score: best.rssi.unwrap_or(0) as f64,
                reason: "rssi".to_owned(),
            });
        }

        // Tier 2 — recency: most recently interacted-with wins.
        if cands.iter().any(|p| p.last_interaction.is_some()) {
            cands.sort_by(|a, b| {
                let ea = a.last_interaction.map(|t| t.elapsed()).unwrap_or(Duration::MAX);
                let eb = b.last_interaction.map(|t| t.elapsed()).unwrap_or(Duration::MAX);
                ea.cmp(&eb)
            });
            let best = cands[0];
            let secs = best
                .last_interaction
                .map(|t| t.elapsed().as_secs_f64())
                .unwrap_or(f64::MAX);
            return Some(RouteTarget {
                target: best.id.clone(),
                score: secs,
                reason: "recency".to_owned(),
            });
        }

        // Tier 3 — latency: lowest TCP probe wins.
        if cands.iter().any(|p| p.last_latency_ms.is_some()) {
            cands.sort_by(|a, b| {
                a.last_latency_ms
                    .unwrap_or(u64::MAX)
                    .cmp(&b.last_latency_ms.unwrap_or(u64::MAX))
            });
            let best = cands[0];
            return Some(RouteTarget {
                target: best.id.clone(),
                score: best.last_latency_ms.unwrap_or(0) as f64,
                reason: "latency".to_owned(),
            });
        }

        // Fallback — no proximity signal at all: pick deterministically by id.
        cands.sort_by(|a, b| a.id.cmp(&b.id));
        Some(RouteTarget {
            target: cands[0].id.clone(),
            score: 0.0,
            reason: "fallback".to_owned(),
        })
    }

    /// Remove peers not seen for longer than `max_age`.
    pub fn prune(&mut self, max_age: Duration) {
        self.inner.retain(|_, p| p.last_seen.elapsed() < max_age);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sat(id: &str, caps: &[&str], rssi: Option<i32>) -> Peer {
        Peer::discovered(
            id.to_owned(),
            id.to_owned(),
            "10.0.0.1".to_owned(),
            7430,
            PeerKind::Satellite,
            vec![],
            Some(id.to_owned()),
            Some(id.to_owned()),
            caps.iter().map(|s| s.to_string()).collect(),
            rssi,
        )
    }

    fn node(id: &str) -> Peer {
        Peer::discovered(
            id.to_owned(),
            id.to_owned(),
            "10.0.0.9".to_owned(),
            7430,
            PeerKind::Node,
            vec!["winx.exec".to_owned()],
            None,
            None,
            vec![],
            None,
        )
    }

    #[test]
    fn nearest_prefers_stronger_rssi() {
        let mut t = PeerTable::new();
        t.insert(sat("far", &["spk"], Some(-80)));
        t.insert(sat("near", &["spk"], Some(-40)));
        t.insert(node("a-node")); // must be ignored
        let r = t.nearest("speak", &[]).unwrap();
        assert_eq!(r.target, "near");
        assert_eq!(r.reason, "rssi");
    }

    #[test]
    fn nearest_falls_back_to_recency_without_rssi() {
        let mut t = PeerTable::new();
        t.insert(sat("x", &["spk"], None));
        t.insert(sat("y", &["spk"], None));
        // y interacted more recently → wins.
        t.touch("x");
        std::thread::sleep(Duration::from_millis(5));
        t.touch("y");
        let r = t.nearest("speak", &[]).unwrap();
        assert_eq!(r.target, "y");
        assert_eq!(r.reason, "recency");
    }

    #[test]
    fn nearest_falls_back_to_latency() {
        let mut t = PeerTable::new();
        t.insert(sat("slow", &["spk"], None));
        t.insert(sat("fast", &["spk"], None));
        t.set_latency("slow", 120);
        t.set_latency("fast", 12);
        let r = t.nearest("speak", &[]).unwrap();
        assert_eq!(r.target, "fast");
        assert_eq!(r.reason, "latency");
    }

    #[test]
    fn exclude_drops_candidate() {
        let mut t = PeerTable::new();
        t.insert(sat("a", &["spk"], Some(-30)));
        t.insert(sat("b", &["spk"], Some(-50)));
        let r = t.nearest("speak", &["a".to_owned()]).unwrap();
        assert_eq!(r.target, "b");
    }

    #[test]
    fn intent_capability_filter() {
        let mut t = PeerTable::new();
        // Only a screen-capable satellite; a "speak" intent needs "spk".
        t.insert(sat("screen-only", &["screen"], Some(-30)));
        assert!(t.nearest("speak", &[]).is_none());
        let r = t.nearest("act", &[]).unwrap();
        assert_eq!(r.target, "screen-only");
    }

    #[test]
    fn no_satellites_returns_none() {
        let mut t = PeerTable::new();
        t.insert(node("only-node"));
        assert!(t.nearest("speak", &[]).is_none());
    }

    #[test]
    fn insert_preserves_recency_across_refresh() {
        let mut t = PeerTable::new();
        t.insert(sat("s", &["spk"], None));
        t.touch("s");
        // mDNS re-resolves the same satellite (no recency in the fresh record).
        t.insert(sat("s", &["spk"], Some(-55)));
        let r = t.nearest("speak", &[]).unwrap();
        // rssi tier now wins, but recency must have survived the refresh.
        assert_eq!(r.target, "s");
        assert_eq!(r.reason, "rssi");
    }
}
