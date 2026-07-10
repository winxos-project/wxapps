// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface CryptVol {
  id: string;
  name: string;
  device: string;
  open: boolean;
}

export interface CryptTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: CryptVol[] };
  open: { params: { device: string; name: string; passphrase: string }; result: { ok: boolean } };
  close: { params: { name: string }; result: { ok: boolean } };
}

const vols: CryptVol[] = [
  { id: "luks-data", name: "luks-data", device: "/dev/sdb1", open: false },
  { id: "luks-backup", name: "luks-backup", device: "/dev/sdc1", open: true },
];
const set = (name: string, open: boolean) => { const v = vols.find((x) => x.name === name); if (v) v.open = open; };

export const svc = createSidecarClient<CryptTools>("crypt", {
  list: () => vols.map((v) => ({ ...v })),
  open: ({ name } = { device: "", name: "", passphrase: "" }) => { set(name, true); return { ok: true }; },
  close: ({ name } = { name: "" }) => { set(name, false); return { ok: true }; },
});
