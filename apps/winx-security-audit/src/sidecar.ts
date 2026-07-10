// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export type Severity = "alta" | "media" | "baja";

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
}

export interface AuditTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Finding[] };
  run: { params: Record<string, never>; result: { ok: boolean } };
}

const DEMO: Finding[] = [
  { id: "1", severity: "alta", title: "Regla nftables deny-all no aplicada al boot" },
  { id: "2", severity: "media", title: "SBOM del rootfs no generado" },
  { id: "3", severity: "baja", title: "NOTICE.md ausente" },
];

export const svc = createSidecarClient<AuditTools>("audit", {
  list: () => DEMO,
  run: () => ({ ok: true }),
});
