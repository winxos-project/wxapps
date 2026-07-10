// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Audio routing policy (ADR-0085 §3). Pure, dependency-free logic.

use std::collections::BTreeSet;

use serde::Serialize;

/// Where a voice response is played back.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioRouting {
    /// Only the nearest / originating device (default).
    Single,
    /// Every speaker-capable satellite (+ PC if `include_pc`).
    Broadcast,
    /// Nearest by recency (future: live hand-off).
    Follow,
}

impl AudioRouting {
    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "broadcast" => Self::Broadcast,
            "follow" => Self::Follow,
            _ => Self::Single, // unknown -> safe default
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Single => "single",
            Self::Broadcast => "broadcast",
            Self::Follow => "follow",
        }
    }
}

#[derive(Debug, Clone)]
pub struct VoiceConfig {
    pub routing: AudioRouting,
    pub include_pc: bool,
}

impl Default for VoiceConfig {
    fn default() -> Self {
        Self { routing: AudioRouting::Single, include_pc: false }
    }
}

/// Minimal `[audio]` TOML reader (ponytail: no toml dependency — only two keys
/// are needed). Unknown keys/sections are ignored.
pub fn parse_config(text: &str) -> VoiceConfig {
    let mut cfg = VoiceConfig::default();
    let mut section = String::new();
    for raw in text.lines() {
        let line = raw.split('#').next().unwrap_or("").trim();
        if line.is_empty() {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].trim().to_string();
            continue;
        }
        if section != "audio" || !line.contains('=') {
            continue;
        }
        let mut it = line.splitn(2, '=');
        let key = it.next().unwrap_or("").trim();
        let val = it
            .next()
            .unwrap_or("")
            .trim()
            .trim_matches(|c| c == '"' || c == '\'')
            .to_ascii_lowercase();
        match key {
            "routing" => cfg.routing = AudioRouting::from_str_lossy(&val),
            "include_pc" => cfg.include_pc = matches!(val.as_str(), "true" | "1" | "yes" | "on"),
            _ => {}
        }
    }
    cfg
}

/// First existing config, else the per-user default path.
pub fn default_config_path() -> String {
    if let Some(home) = std::env::var_os("HOME") {
        let user = format!("{}/.config/winx/voice.toml", home.to_string_lossy());
        if std::path::Path::new(&user).exists() {
            return user;
        }
        if std::path::Path::new("/etc/winx/voice.toml").exists() {
            return "/etc/winx/voice.toml".to_owned();
        }
        return user;
    }
    "/etc/winx/voice.toml".to_owned()
}

pub fn load_config(path: Option<&str>) -> VoiceConfig {
    let p = path.map(str::to_owned).unwrap_or_else(default_config_path);
    match std::fs::read_to_string(&p) {
        Ok(text) => parse_config(&text),
        Err(_) => VoiceConfig::default(), // absent/unreadable -> single
    }
}

/// Result of applying the routing policy to a routing decision.
///
/// `return_to` is the device that receives the audio in-band (the HTTP reply to
/// the satellite that asked). `push_to` are devices that need an out-of-band
/// push (depends on the firmware speaker-push endpoint — ADR-0085 action #6).
#[derive(Debug, Clone, Serialize)]
pub struct DispatchPlan {
    pub return_to: Option<String>,
    pub push_to: Vec<String>,
    pub include_pc: bool,
    pub reason: String,
}

impl DispatchPlan {
    pub fn targets(&self) -> Vec<String> {
        let mut out = self.push_to.clone();
        if let Some(r) = &self.return_to {
            out.insert(0, r.clone());
        }
        out
    }
}

/// Decide the playback targets.
///
/// `origin`   — device_id of the satellite that originated the request.
/// `primary`  — device_id chosen by `mesh.route_nearest`.
/// `speakers` — device_ids advertising the `spk` capability.
pub fn plan_dispatch(
    cfg: &VoiceConfig,
    origin: Option<&str>,
    primary: Option<&str>,
    speakers: &[String],
) -> DispatchPlan {
    let chosen: Option<String> = primary.or(origin).map(str::to_owned);

    let (targets, reason): (Vec<String>, String) = if cfg.routing == AudioRouting::Broadcast {
        let mut set: BTreeSet<String> = speakers.iter().cloned().collect();
        if let Some(c) = &chosen {
            set.insert(c.clone());
        }
        (set.into_iter().collect(), "broadcast".to_owned())
    } else {
        (
            chosen.iter().cloned().collect(),
            cfg.routing.as_str().to_owned(),
        )
    };

    let return_to = match origin {
        Some(o) if targets.iter().any(|t| t == o) => Some(o.to_owned()),
        _ => None,
    };
    let push_to: Vec<String> = targets
        .into_iter()
        .filter(|d| Some(d.as_str()) != return_to.as_deref())
        .collect();

    DispatchPlan { return_to, push_to, include_pc: cfg.include_pc, reason }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn parse_defaults() {
        let c = parse_config("");
        assert_eq!(c.routing, AudioRouting::Single);
        assert!(!c.include_pc);
    }

    #[test]
    fn parse_values() {
        let c = parse_config("[audio]\nrouting = \"broadcast\"  # c\ninclude_pc = true\n");
        assert_eq!(c.routing, AudioRouting::Broadcast);
        assert!(c.include_pc);
    }

    #[test]
    fn parse_unknown_value_keeps_default() {
        let c = parse_config("[audio]\nrouting = \"nonsense\"\n");
        assert_eq!(c.routing, AudioRouting::Single);
    }

    #[test]
    fn single_returns_to_origin() {
        let cfg = VoiceConfig { routing: AudioRouting::Single, include_pc: false };
        let p = plan_dispatch(&cfg, Some("esp-a"), Some("esp-a"), &s(&["esp-a", "esp-b"]));
        assert_eq!(p.return_to.as_deref(), Some("esp-a"));
        assert!(p.push_to.is_empty());
        assert_eq!(p.reason, "single");
    }

    #[test]
    fn single_primary_differs_from_origin() {
        let cfg = VoiceConfig { routing: AudioRouting::Single, include_pc: false };
        let p = plan_dispatch(&cfg, Some("esp-a"), Some("esp-b"), &s(&["esp-a", "esp-b"]));
        assert!(p.return_to.is_none());
        assert_eq!(p.push_to, s(&["esp-b"]));
    }

    #[test]
    fn broadcast_all_speakers() {
        let cfg = VoiceConfig { routing: AudioRouting::Broadcast, include_pc: true };
        let p = plan_dispatch(&cfg, Some("esp-a"), Some("esp-a"), &s(&["esp-a", "esp-b", "esp-c"]));
        assert_eq!(p.return_to.as_deref(), Some("esp-a"));
        assert_eq!(p.push_to, s(&["esp-b", "esp-c"]));
        assert!(p.include_pc);
        assert_eq!(p.reason, "broadcast");
    }

    #[test]
    fn follow_behaves_like_single() {
        let cfg = VoiceConfig { routing: AudioRouting::Follow, include_pc: false };
        let p = plan_dispatch(&cfg, None, Some("esp-b"), &s(&["esp-b"]));
        assert!(p.return_to.is_none());
        assert_eq!(p.push_to, s(&["esp-b"]));
        assert_eq!(p.reason, "follow");
    }

    #[test]
    fn no_targets_when_nothing_available() {
        let cfg = VoiceConfig::default();
        let p = plan_dispatch(&cfg, None, None, &[]);
        assert!(p.targets().is_empty());
        assert!(p.return_to.is_none());
    }
}
