// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Container } from "./sidecar.ts";

/** Status-bar summary: running vs total containers. */
export function summarize(cs: Container[]): string {
  if (cs.length === 0) return "Sin contenedores";
  const running = cs.filter((c) => c.state === "running").length;
  return `${cs.length} contenedor(es) · ${running} en ejecución`;
}
