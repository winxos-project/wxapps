// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure cloud-storage helpers (testable).

export interface Provider {
  id: string;
  name: string;
  usedGb: number;
  totalGb: number;
  connected: boolean;
}

/** Used percentage (0–100) for a provider. */
export function usedPct(p: Provider): number {
  if (p.totalGb <= 0) return 0;
  return Math.round((p.usedGb / p.totalGb) * 100);
}

/** Status-bar summary: connected providers + aggregate usage. */
export function summarize(providers: Provider[]): string {
  const connected = providers.filter((p) => p.connected);
  if (connected.length === 0) return "Sin proveedores conectados";
  const used = connected.reduce((s, p) => s + p.usedGb, 0);
  const total = connected.reduce((s, p) => s + p.totalGb, 0);
  return `${connected.length} proveedor(es) · ${used.toFixed(0)}/${total.toFixed(0)} GB`;
}
