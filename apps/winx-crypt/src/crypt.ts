// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { CryptVol } from "./sidecar.ts";

/** Status-bar summary: open vs locked LUKS volumes. */
export function summarize(vols: CryptVol[]): string {
  if (vols.length === 0) return "Sin volúmenes cifrados";
  const open = vols.filter((v) => v.open).length;
  return `${vols.length} volumen(es) LUKS · ${open} abierto(s) · ${vols.length - open} cerrado(s)`;
}
