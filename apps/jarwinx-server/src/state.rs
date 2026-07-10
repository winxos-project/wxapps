// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

use std::path::PathBuf;
use serde_json::{json, Value};

pub struct AppState {
    pub wxapps_dir: PathBuf,
    pub secret: Vec<u8>,
}

impl AppState {
    pub fn new(wxapps_dir: PathBuf) -> Self {
        Self {
            wxapps_dir,
            secret: Vec::new(),
        }
    }

    pub fn list_wxapps(&self) -> Vec<Value> {
        let Ok(entries) = std::fs::read_dir(&self.wxapps_dir) else {
            return vec![];
        };
        entries
            .filter_map(|e| e.ok())
            .filter(|e| e.path().extension().map(|x| x == "wxapp").unwrap_or(false))
            .map(|e| {
                let name = e.file_name().to_string_lossy().replace(".wxapp", "");
                json!({ "name": name, "path": format!("/apps/{name}.wxapp") })
            })
            .collect()
    }

    pub fn wxapp_info(&self, name: &str) -> Option<Value> {
        let manifest_path = self.wxapps_dir.join(name).join("wxapp.toml");
        if manifest_path.exists() {
            let content = std::fs::read_to_string(manifest_path).ok()?;
            return Some(json!({ "name": name, "manifest": content }));
        }
        let bundle = self.wxapps_dir.join(format!("{name}.wxapp"));
        if bundle.exists() {
            return Some(json!({ "name": name, "type": "bundle" }));
        }
        None
    }
}
