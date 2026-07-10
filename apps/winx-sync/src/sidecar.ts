// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// winx-sync es 🟢 (.wxapp REST): pilota Syncthing via su REST API (localhost:8384).
// No reescribe el core de sync. Cliente tipado sobre el bridge AKI con mocks demo.
import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface SyncFolder { id: string; label: string; paused: boolean; state: string; completion: number }
export interface SyncDevice { id: string; name: string; connected: boolean }

export interface SyncTools extends SidecarToolMap {
  status: { result: { folders: SyncFolder[]; devices: SyncDevice[] } };
  pause:  { params: { folder: string }; result: { ok: boolean } };
  resume: { params: { folder: string }; result: { ok: boolean } };
}

const FOLDERS: SyncFolder[] = [
  { id: "docs", label: "Documentos", paused: false, state: "idle", completion: 100 },
  { id: "fotos", label: "Fotos", paused: false, state: "syncing", completion: 72 },
];
const DEVICES: SyncDevice[] = [
  { id: "AAAA", name: "portátil", connected: true },
  { id: "BBBB", name: "servidor", connected: false },
];

export const sync = createSidecarClient<SyncTools>("sync", {
  status: () => ({ folders: FOLDERS.map((f) => ({ ...f })), devices: DEVICES.map((d) => ({ ...d })) }),
  pause: ({ folder } = { folder: "" }) => { const f = FOLDERS.find((x) => x.id === folder); if (f) { f.paused = true; f.state = "paused"; } return { ok: !!f }; },
  resume: ({ folder } = { folder: "" }) => { const f = FOLDERS.find((x) => x.id === folder); if (f) { f.paused = false; f.state = "idle"; } return { ok: !!f }; },
});
