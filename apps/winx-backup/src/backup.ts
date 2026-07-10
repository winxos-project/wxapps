// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Snapshot } from "./sidecar.ts";

/** Status-bar summary: snapshot count + most recent. */
export function summarize(snaps: Snapshot[]): string {
  if (snaps.length === 0) return "Sin snapshots";
  return `${snaps.length} snapshot(s) · último: ${snaps[0].date}`;
}
