// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { SyncDevice, SyncFolder } from "./sidecar.ts";

/** Mean completion across non-paused folders (0–100; 100 if none active). */
export function overallProgress(folders: SyncFolder[]): number {
  const active = folders.filter((f) => !f.paused);
  if (active.length === 0) return 100;
  return Math.round(active.reduce((s, f) => s + f.completion, 0) / active.length);
}

/** Status-bar summary: progress + folder/device counts. */
export function summarize(folders: SyncFolder[], devices: SyncDevice[]): string {
  const connected = devices.filter((d) => d.connected).length;
  return `${overallProgress(folders)}% · ${folders.length} carpeta(s) · ${connected}/${devices.length} dispositivo(s)`;
}
