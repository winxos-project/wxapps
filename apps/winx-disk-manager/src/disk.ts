// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { DiskDevice } from "./sidecar.ts";

/** One-line summary for the status bar: disk + partition counts and mounts. */
export function summarize(devices: DiskDevice[]): string {
  if (devices.length === 0) return "Sin dispositivos";
  const disks = devices.filter((d) => d.type === "disk").length;
  const parts = devices.filter((d) => d.type === "part").length;
  const mounted = devices.filter((d) => d.mount).length;
  return `${disks} disco(s) · ${parts} partición(es) · ${mounted} montada(s)`;
}
