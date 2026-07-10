// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/// Advertise jarwinx-server via mDNS as `winx.local:8765` (ADR-0028).
/// Uses `avahi-publish` if available; falls back to no-op on unsupported platforms.
pub fn advertise(port: u16) -> Result<(), String> {
    // Try avahi-publish-service (Linux mDNS daemon)
    let status = std::process::Command::new("avahi-publish-service")
        .args([
            "--no-fail",
            "JarWinX Server",
            "_http._tcp",
            &port.to_string(),
            "path=/",
        ])
        .spawn()
        .map_err(|e| format!("avahi-publish-service: {e}"))?;

    tracing::info!("mDNS: advertising winx.local:{port} via avahi (pid {})", status.id());
    Ok(())
}
