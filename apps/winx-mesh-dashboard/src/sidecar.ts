// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Peer {
  id: string;
  name: string;
  connected: boolean;
  pqc: string;
}

export interface Satellite {
  device_id: string;
  name: string;
  caps: string[];
  rssi: number | null;
  ip: string;
}

export interface Routing {
  routing: "single" | "broadcast" | "follow";
  include_pc: boolean;
}

export interface MeshTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Peer[] };
  list_satellites: { params: Record<string, never>; result: Satellite[] };
}

export interface VoiceTools extends SidecarToolMap {
  get_routing: { params: Record<string, never>; result: Routing };
}

// Mock data for dev/web; on target served by jarwinx-mesh + winx-voiced (ADR-0085).
export const mesh = createSidecarClient<MeshTools>("mesh", {
  list: () => [
    { id: "AAAA", name: "portátil", connected: true, pqc: "ML-KEM-768" },
    { id: "BBBB", name: "servidor", connected: false, pqc: "—" },
  ],
  list_satellites: () => [
    { device_id: "esp-salon", name: "Salón", caps: ["mic", "spk"], rssi: -48, ip: "10.0.0.21" },
    { device_id: "esp-cocina", name: "Cocina", caps: ["mic", "spk"], rssi: -71, ip: "10.0.0.22" },
  ],
});

export const voice = createSidecarClient<VoiceTools>("voice", {
  get_routing: () => ({ routing: "single", include_pc: false }),
});
