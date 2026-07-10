// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

// Forma REAL que devuelve el bridge (winx-jr/bridge/perf.ts). Antes el tipo
// declaraba campos planos (cpuPct/memUsedMb/uptimeSec…) que NO coincidían con el
// runtime (memory.used en bytes, uptime en s) → los consumidores leían undefined
// (NaN). Alineado al runtime: memoria en BYTES, uptime en segundos.
export interface Snapshot {
  /** Uso de CPU 0–100. */
  cpu: number;
  memory: { used: number; total: number; percent: number };
  disk: { readKBs: number; writeKBs: number };
  network: { rxKBs: number; txKBs: number };
  /** Tiempo encendido en segundos. */
  uptime: number;
  /** Versión del kernel (uname -r). */
  kernel: string;
  hostname: string;
  /** Arquitectura de la máquina (uname -m): x86_64 / aarch64. */
  arch: string;
}

export async function snapshot(): Promise<Snapshot> {
  return call<Snapshot>("perf.snapshot");
}
