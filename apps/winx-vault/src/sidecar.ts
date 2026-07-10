// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Cliente tipado del sidecar `winx-vaultd` (tools vault.* del wxapp.toml).
import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface VaultEntry { id: string; title: string; username: string; url?: string; notes?: string }
export interface VaultSecret extends VaultEntry { password: string }

export interface VaultTools extends SidecarToolMap {
  unlock: { params: { passphrase: string }; result: { ok: boolean } };
  lock:   { result: { ok: boolean } };
  list:   { result: { entries: VaultEntry[] } };
  get:    { params: { id: string }; result: { entry: VaultSecret } };
  put:    { params: { entry: VaultSecret }; result: { ok: boolean; id: string } };
}

// Demo en memoria (dev/CI sin sidecar): bóveda con 2 entradas, passphrase "demo".
let UNLOCKED = false;
const DB: VaultSecret[] = [
  { id: "1", title: "GitHub", username: "javier", url: "https://github.com", password: "g1th4b-demo" },
  { id: "2", title: "Correo", username: "javier@winxos", url: "https://mail.winxos", password: "m41l-demo" },
];
const strip = (e: VaultSecret): VaultEntry => ({ id: e.id, title: e.title, username: e.username, url: e.url, notes: e.notes });

export const vault = createSidecarClient<VaultTools>("vault", {
  unlock: ({ passphrase } = { passphrase: "" }) => { UNLOCKED = passphrase === "demo"; return { ok: UNLOCKED }; },
  lock: () => { UNLOCKED = false; return { ok: true }; },
  list: () => ({ entries: UNLOCKED ? DB.map(strip) : [] }),
  get: ({ id } = { id: "" }) => {
    const e = DB.find((x) => x.id === id);
    if (!UNLOCKED || !e) throw new Error("bóveda bloqueada o entrada inexistente");
    return { entry: e };
  },
  put: ({ entry } = { entry: { id: "", title: "", username: "", password: "" } }) => {
    const id = entry.id || String(DB.length + 1);
    const i = DB.findIndex((x) => x.id === id);
    if (i >= 0) DB[i] = { ...entry, id }; else DB.push({ ...entry, id });
    return { ok: true, id };
  },
});
