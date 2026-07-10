// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Snapshot {
  id: string;
  name: string;
  date: string;
}

export interface BackupTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Snapshot[] };
  create: { params: Record<string, never>; result: { ok: boolean } };
  restore: { params: { id: string }; result: { ok: boolean } };
}

let seq = 263;
const snaps: Snapshot[] = [
  { id: "262", name: "@snapshots/2026-06-19_10-00", date: "hoy 10:00" },
  { id: "261", name: "@snapshots/2026-06-18_22-30", date: "ayer 22:30" },
];

export const svc = createSidecarClient<BackupTools>("backup", {
  list: () => [...snaps],
  create: () => {
    const id = String(seq++);
    snaps.unshift({ id, name: `@snapshots/manual_${id}`, date: "ahora" });
    return { ok: true };
  },
  restore: () => ({ ok: true }),
});
