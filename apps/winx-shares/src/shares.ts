// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Share } from "./sidecar.ts";

/** Status-bar summary: total + per-protocol counts. */
export function summarize(shares: Share[]): string {
  if (shares.length === 0) return "Sin recursos compartidos";
  const smb = shares.filter((s) => s.proto === "smb").length;
  const nfs = shares.filter((s) => s.proto === "nfs").length;
  return `${shares.length} recurso(s) · ${smb} SMB · ${nfs} NFS`;
}
