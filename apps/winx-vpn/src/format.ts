// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/** Formatea bytes a unidad legible (B/KB/MB/GB). Puro: testeable sin DOM. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

/** Resume el trafico de un tunel: "↓ 4.3 MB · ↑ 1.2 MB". */
export function formatTraffic(rx: number, tx: number): string {
  return `↓ ${formatBytes(rx)} · ↑ ${formatBytes(tx)}`;
}
