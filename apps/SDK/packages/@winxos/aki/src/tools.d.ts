// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// ============================================================================
//  SOURCE OF TRUTH — MCP tools exposed by AKI to .wxapp processes.
//  Agents (human or AI): if a tool is NOT in this file, it does NOT exist.
//  To request a new tool, open an issue in the main repo + ADR.
//
//  Tier_required column legend:
//    1 = base userspace (always available)
//    2 = desktop GUI installed
//    3 = JarWinX Shell + winx-speech installed
// ============================================================================

export interface MCPTools {
  // ─── fs.* — filesystem (tier 1) ────────────────────────────────────────────
  "fs.read_file": {
    args: { path: string; encoding?: "utf-8" | "base64" };
    result: { content: string; size: number };
  };
  "fs.write_file": {
    args: { path: string; content: string; encoding?: "utf-8" | "base64" };
    result: void;
  };
  "fs.append_file": { args: { path: string; content: string }; result: void };
  "fs.delete_file": { args: { path: string }; result: void };
  "fs.list_dir": {
    args: { path: string };
    result: Array<{ name: string; kind: "file" | "dir" | "symlink"; size: number }>;
  };
  "fs.create_dir": { args: { path: string; recursive?: boolean }; result: void };
  "fs.stat": {
    args: { path: string };
    result: { exists: boolean; kind?: "file" | "dir" | "symlink"; size?: number; mtime?: string };
  };
  "fs.watch": {
    args: { path: string; recursive?: boolean };
    result: { subscriptionId: string };
  };

  // ─── fs.trash.* — FreeDesktop Trash Spec 1.0 (tier 2) — ADR-0061 §5 ─────────
  //   Backed by ~/.local/share/Trash/{files,info}. Interop con gio trash/dolphin.
  "fs.trash": {
    args: { paths: string[] };
    result: Array<{ path: string; ok: boolean; trashInfoPath?: string; error?: string }>;
  };
  "fs.trash.list": {
    args: Record<string, never>;
    result: Array<{
      name: string;
      originalPath: string;
      trashedAt: string;
      size: number;
      trashInfoPath: string;
    }>;
  };
  "fs.trash.restore": { args: { trashInfoPath: string }; result: void };
  // Empty requires human consent (L3); the broker enforces the confirmation gate.
  "fs.trash.empty": { args: Record<string, never>; result: { count: number; bytes: number } };

  // ─── fs.search — recursive file search (tier 2) — ADR-0061 §7.3 ────────────
  //   LRU-cached (TTL 30 s), respects assertSafePath; returns partials on timeout.
  "fs.search": {
    args: { query: string; root?: string; maxResults?: number; timeout?: number };
    result: Array<{ path: string; name: string; modified: string; size: number; snippet?: string }>;
  };

  // ─── process.* — process management (tier 1) ───────────────────────────────
  "process.spawn": {
    args: { command: string; args?: string[]; cwd?: string; env?: Record<string, string> };
    result: { pid: number };
  };
  "process.kill": { args: { pid: number; signal?: "TERM" | "KILL" }; result: void };
  "process.list": {
    args: Record<string, never>;
    result: Array<{ pid: number; name: string; user: string; cpu: number; mem: number }>;
  };

  // ─── registry.* — WinX registry (tier 1) ───────────────────────────────────
  "registry.get_value": {
    args: { key: string; value: string };
    result: { value: string | number | boolean | null; type: "string" | "dword" | "bool" | "none" };
  };
  "registry.set_value": {
    args: { key: string; value: string; data: string | number | boolean; type?: "string" | "dword" | "bool" };
    result: void;
  };
  "registry.delete_value": { args: { key: string; value: string }; result: void };
  "registry.list_values": {
    args: { key: string };
    result: Array<{ name: string; type: string }>;
  };

  // ─── notifications.* — system notifications (tier 2) ───────────────────────
  "notifications.send": {
    args: {
      title: string;
      body?: string;
      icon?: string;
      urgency?: "low" | "normal" | "critical";
      actions?: Array<{ id: string; label: string }>;
    };
    result: { notificationId: string };
  };
  "notifications.dismiss": { args: { notificationId: string }; result: void };

  // ─── clipboard.* — system clipboard (tier 2, mandatory) ────────────────────
  //   Mediated centrally by AKI over the compositor (wl-clipboard). Requires the
  //   `clipboard.read` / `clipboard.write` entitlement in manifest.winx.toml.
  //   Added post-v1.0 freeze with §8.3 approval — see ADR-0054.
  "clipboard.read": { args: Record<string, never>; result: string };
  "clipboard.write": { args: { text: string }; result: void };

  // ─── services.* — winxos-services (SCM) (tier 1) ─────────────────────────────
  "services.list": {
    args: Record<string, never>;
    result: Array<{ name: string; status: "active" | "inactive" | "failed"; pid?: number }>;
  };
  "services.start": { args: { name: string }; result: void };
  "services.stop": { args: { name: string }; result: void };
  "services.status": {
    args: { name: string };
    result: { status: "active" | "inactive" | "failed"; pid?: number; uptime?: number };
  };

  // ─── packages.* — winxos-pkg + Store (tier 1) ────────────────────────────────
  "packages.list_installed": {
    args: Record<string, never>;
    result: Array<{ id: string; name: string; version: string }>;
  };
  "packages.is_installed": { args: { id: string }; result: { installed: boolean; version?: string } };
  "packages.open_store": { args: { id?: string; category?: string }; result: void };

  // ─── display.* — screen/monitors (tier 2) ──────────────────────────────────
  "display.list_monitors": {
    args: Record<string, never>;
    result: Array<{ id: string; width: number; height: number; primary: boolean; scale: number }>;
  };
  "display.get_theme": {
    args: Record<string, never>;
    result: { theme: "light" | "dark"; accent: string };
  };

  // ─── audio.* — audio devices (tier 2) ──────────────────────────────────────
  "audio.list_devices": {
    args: { kind?: "input" | "output" };
    result: Array<{ id: string; name: string; kind: "input" | "output"; default: boolean }>;
  };
  "audio.set_volume": { args: { deviceId?: string; volume: number }; result: void };
  "audio.get_volume": { args: { deviceId?: string }; result: { volume: number; muted: boolean } };

  // ─── power.* — power & battery (tier 1) ────────────────────────────────────
  "power.get_status": {
    args: Record<string, never>;
    result: {
      onBattery: boolean;
      batteryPercent?: number;
      timeRemainingSec?: number;
      profile: "performance" | "balanced" | "powersave";
    };
  };
  "power.set_profile": { args: { profile: "performance" | "balanced" | "powersave" }; result: void };

  // ─── system.* — live system metrics for TopBar indicators (tier 2) ─────────
  //   ADR-0061 §4.2. Polled by the panel (~5 s) to drive CPU/RAM/net gauges.
  "system.metrics": {
    args: Record<string, never>;
    result: {
      cpuPercent: number;
      memUsedMB: number;
      memTotalMB: number;
      loadAvg: [number, number, number];
    };
  };

  // ─── compositor.* — surface thumbnails for Mission Control/dock (tier 2) ────
  //   ADR-0061 §3.4 / §3.1. Returns a base64 PNG of the surface's last buffer.
  "compositor.window.screenshot": {
    args: { surfaceId: string; maxWidth?: number };
    result: { pngBase64: string; width: number; height: number };
  };

  // ─── ai.* — local AI (Ollama) (tier 3) ─────────────────────────────────────
  "ai.list_models": {
    args: Record<string, never>;
    result: Array<{ name: string; sizeMB: number; parameters: string }>;
  };
  "ai.chat": {
    args: {
      model: string;
      messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
      temperature?: number;
      maxTokens?: number;
    };
    result: { content: string; totalTokens: number };
  };
  "ai.embed": { args: { model: string; input: string }; result: { vector: number[] } };

  // ─── speech.* — STT/TTS (tier 3) ───────────────────────────────────────────
  "speech.transcribe": {
    args: { audioPath: string; language?: string };
    result: { text: string; confidence: number };
  };
  "speech.synthesize": {
    args: { text: string; voice?: string; outputPath?: string };
    result: { audioPath: string; durationMs: number };
  };
  "speech.list_voices": {
    args: { language?: string };
    result: Array<{ id: string; name: string; language: string; gender: "male" | "female" | "neutral" }>;
  };

  // ─── shell.* — JarWinX Shell integration (tier 3) ────────────────────────────
  "shell.send_to_chat": {
    args: { message: string; visible?: boolean };
    result: { response: string };
  };

  // ─── net.* — network info (tier 1) ─────────────────────────────────────────
  "net.list_interfaces": {
    args: Record<string, never>;
    result: Array<{ name: string; kind: "ethernet" | "wifi" | "loopback"; up: boolean; ipv4?: string }>;
  };
  "net.is_online": { args: Record<string, never>; result: { online: boolean } };
}
