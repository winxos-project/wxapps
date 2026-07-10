// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Container {
  id: string;
  name: string;
  image: string;
  state: "running" | "exited" | "created" | "paused";
}

export interface ContainerTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Container[] };
  start: { params: { id: string }; result: { ok: boolean } };
  stop: { params: { id: string }; result: { ok: boolean } };
}

const cs: Container[] = [
  { id: "abc123", name: "web", image: "nginx:alpine", state: "running" },
  { id: "def456", name: "db", image: "postgres:16", state: "exited" },
  { id: "ghi789", name: "cache", image: "redis:7", state: "running" },
];
const set = (id: string, state: Container["state"]) => { const c = cs.find((x) => x.id === id); if (c) c.state = state; };

export const svc = createSidecarClient<ContainerTools>("container", {
  list: () => cs.map((c) => ({ ...c })),
  start: ({ id } = { id: "" }) => { set(id, "running"); return { ok: true }; },
  stop: ({ id } = { id: "" }) => { set(id, "exited"); return { ok: true }; },
});
