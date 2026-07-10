// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Dispatcher (ADR-0085): glue between jarwinx-mesh and the audio policy.
//
// Speaks in `device_id`s and hides the mesh-internal peer ids. Recency is fed
// BEFORE routing so the satellite the user just spoke to wins the `recency`
// tier when no RSSI is available — overridable by RSSI.

use serde::Serialize;

use crate::mesh_client::MeshApi;
use crate::policy::{plan_dispatch, DispatchPlan, VoiceConfig};

#[derive(Debug, Clone, Serialize)]
pub struct Decision {
    pub plan: DispatchPlan,
    pub route_reason: String,
    pub primary_device: Option<String>,
}

/// Compute the dispatch decision for an originating device + intent.
pub fn decide(
    mesh: &dyn MeshApi,
    cfg: &VoiceConfig,
    origin_device: Option<&str>,
    intent: &str,
) -> anyhow::Result<Decision> {
    let sats = mesh.list_satellites()?;

    let speakers: Vec<String> = sats
        .iter()
        .filter(|s| s.caps.iter().any(|c| c == "spk"))
        .filter_map(|s| s.device_id.clone())
        .collect();

    // 1. Feed recency: the originating satellite just served the user.
    if let Some(od) = origin_device {
        if let Some(s) = sats.iter().find(|s| s.device_id.as_deref() == Some(od)) {
            mesh.touch(&s.id);
        }
    }

    // 2. Ask the mesh for the nearest target (now recency-aware).
    let route = mesh.route_nearest(intent, &[])?;
    let primary: Option<String> = route
        .target
        .as_ref()
        .and_then(|tid| sats.iter().find(|s| &s.id == tid))
        .and_then(|s| s.device_id.clone());

    // 3. Apply the audio routing policy.
    let plan = plan_dispatch(cfg, origin_device, primary.as_deref(), &speakers);
    Ok(Decision { plan, route_reason: route.reason, primary_device: primary })
}

/// Execute a plan's out-of-band part.
///
/// `push_fn(device_id, wav) -> bool` delivers audio to a satellite that is not
/// the in-band `return_to` device (requires the firmware speaker-push endpoint,
/// ADR-0085 action #6). Returns the device_ids that could NOT be delivered.
/// `return_to` is intentionally NOT pushed: it receives the audio via the HTTP
/// reply of the originating request.
pub fn dispatch_audio<P, C>(
    plan: &DispatchPlan,
    wav: &[u8],
    mut push_fn: P,
    mut pc_fn: Option<C>,
) -> Vec<String>
where
    P: FnMut(&str, &[u8]) -> bool,
    C: FnMut(),
{
    let mut undelivered = Vec::new();
    for device in &plan.push_to {
        if !push_fn(device, wav) {
            undelivered.push(device.clone());
        }
    }
    if plan.include_pc {
        if let Some(f) = pc_fn.as_mut() {
            f();
        }
    }
    undelivered
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mesh_client::{RouteResult, SatInfo};
    use crate::policy::{plan_dispatch, AudioRouting, VoiceConfig};
    use std::cell::RefCell;

    struct FakeMesh {
        sats: Vec<SatInfo>,
        route: RouteResult,
        touched: RefCell<Vec<String>>,
    }

    impl FakeMesh {
        fn new(sats: Vec<SatInfo>, route: RouteResult) -> Self {
            Self { sats, route, touched: RefCell::new(Vec::new()) }
        }
    }

    impl MeshApi for FakeMesh {
        fn list_satellites(&self) -> anyhow::Result<Vec<SatInfo>> {
            Ok(self.sats.clone())
        }
        fn route_nearest(&self, _i: &str, _e: &[String]) -> anyhow::Result<RouteResult> {
            Ok(self.route.clone())
        }
        fn touch(&self, id: &str) -> bool {
            self.touched.borrow_mut().push(id.to_string());
            true
        }
    }

    fn sat(id: &str, dev: &str, caps: &[&str]) -> SatInfo {
        SatInfo {
            id: id.to_string(),
            device_id: Some(dev.to_string()),
            caps: caps.iter().map(|c| c.to_string()).collect(),
        }
    }

    fn route(target: Option<&str>, reason: &str) -> RouteResult {
        RouteResult { target: target.map(str::to_owned), reason: reason.to_owned() }
    }

    fn two_sats() -> Vec<SatInfo> {
        vec![
            sat("a._jarwinx-sat._tcp.local.", "esp-a", &["mic", "spk"]),
            sat("b._jarwinx-sat._tcp.local.", "esp-b", &["mic", "spk"]),
        ]
    }

    fn cfg(routing: AudioRouting, pc: bool) -> VoiceConfig {
        VoiceConfig { routing, include_pc: pc }
    }

    #[test]
    fn touch_origin_before_route() {
        let mesh = FakeMesh::new(two_sats(), route(Some("a._jarwinx-sat._tcp.local."), "recency"));
        let dec = decide(&mesh, &cfg(AudioRouting::Single, false), Some("esp-a"), "speak").unwrap();
        assert_eq!(*mesh.touched.borrow(), vec!["a._jarwinx-sat._tcp.local.".to_string()]);
        assert_eq!(dec.primary_device.as_deref(), Some("esp-a"));
        assert_eq!(dec.plan.return_to.as_deref(), Some("esp-a"));
        assert!(dec.plan.push_to.is_empty());
        assert_eq!(dec.route_reason, "recency");
    }

    #[test]
    fn maps_target_id_to_device() {
        let mesh = FakeMesh::new(two_sats(), route(Some("b._jarwinx-sat._tcp.local."), "rssi"));
        let dec = decide(&mesh, &cfg(AudioRouting::Single, false), Some("esp-a"), "speak").unwrap();
        assert_eq!(dec.primary_device.as_deref(), Some("esp-b"));
        assert!(dec.plan.return_to.is_none());
        assert_eq!(dec.plan.push_to, vec!["esp-b".to_string()]);
    }

    #[test]
    fn unknown_origin_not_touched() {
        let mesh = FakeMesh::new(two_sats(), route(Some("a._jarwinx-sat._tcp.local."), "rssi"));
        let _ = decide(&mesh, &cfg(AudioRouting::Single, false), Some("ghost"), "speak").unwrap();
        assert!(mesh.touched.borrow().is_empty());
    }

    #[test]
    fn broadcast_pushes_all_other_speakers() {
        let mesh = FakeMesh::new(two_sats(), route(Some("a._jarwinx-sat._tcp.local."), "recency"));
        let dec = decide(&mesh, &cfg(AudioRouting::Broadcast, true), Some("esp-a"), "speak").unwrap();
        assert_eq!(dec.plan.return_to.as_deref(), Some("esp-a"));
        assert_eq!(dec.plan.push_to, vec!["esp-b".to_string()]);
        assert!(dec.plan.include_pc);
    }

    #[test]
    fn no_satellites_no_route() {
        let mesh = FakeMesh::new(vec![], route(None, "no_satellites"));
        let dec = decide(&mesh, &cfg(AudioRouting::Single, false), None, "speak").unwrap();
        assert!(dec.primary_device.is_none());
        assert!(dec.plan.targets().is_empty());
    }

    #[test]
    fn dispatch_audio_collects_undelivered() {
        let plan = plan_dispatch(
            &cfg(AudioRouting::Broadcast, true),
            Some("esp-a"),
            Some("esp-a"),
            &["esp-a".into(), "esp-b".into(), "esp-c".into()],
        );
        let pushed = RefCell::new(Vec::new());
        let pc = RefCell::new(0);
        let undelivered = dispatch_audio(
            &plan,
            b"WAV",
            |dev, _wav| {
                pushed.borrow_mut().push(dev.to_string());
                dev != "esp-c"
            },
            Some(|| *pc.borrow_mut() += 1),
        );
        let mut got = pushed.borrow().clone();
        got.sort();
        assert_eq!(got, vec!["esp-b".to_string(), "esp-c".to_string()]);
        assert_eq!(undelivered, vec!["esp-c".to_string()]);
        assert_eq!(*pc.borrow(), 1);
    }
}
