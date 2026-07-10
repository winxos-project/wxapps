// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Share {
  id: string;
  name: string;
  path: string;
  proto: "smb" | "nfs";
}

export interface SharesTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Share[] };
  add: { params: { name: string; path: string; proto: string }; result: { ok: boolean } };
  remove: { params: { name: string }; result: { ok: boolean } };
}

const shares: Share[] = [
  { id: "publico", name: "publico", path: "/srv/publico", proto: "smb" },
  { id: "media", name: "media", path: "/srv/media", proto: "nfs" },
];

export const svc = createSidecarClient<SharesTools>("shares", {
  list: () => [...shares],
  add: ({ name, path, proto } = { name: "", path: "", proto: "smb" }) => {
    shares.push({ id: name, name, path, proto: proto === "nfs" ? "nfs" : "smb" });
    return { ok: true };
  },
  remove: ({ name } = { name: "" }) => {
    const i = shares.findIndex((s) => s.name === name);
    if (i >= 0) shares.splice(i, 1);
    return { ok: true };
  },
});
