// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Remote } from "./sidecar.ts";

/** Status-bar summary: remote count + distinct backend types. */
export function summarize(remotes: Remote[]): string {
  if (remotes.length === 0) return "Sin remotos configurados";
  const types = new Set(remotes.map((r) => r.type)).size;
  return `${remotes.length} remoto(s) · ${types} tipo(s) de backend`;
}
