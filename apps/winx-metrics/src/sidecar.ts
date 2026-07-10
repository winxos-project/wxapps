// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Snapshot {
  load: number;
  memUsedPct: number;
  diskUsedPct: number;
  procs: number;
}

export interface MetricsTools extends SidecarToolMap {
  snapshot: { params: Record<string, never>; result: Snapshot };
}

export const svc = createSidecarClient<MetricsTools>("metrics", {
  // Demo snapshot when no winx-metricsd agent is attached (it reads /proc live).
  snapshot: () => ({ load: 0.42, memUsedPct: 38, diskUsedPct: 61, procs: 214 }),
});
