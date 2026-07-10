// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { UsbDevice } from "./sidecar.ts";

/** Status-bar summary: removable device count. */
export function summarize(devices: UsbDevice[]): string {
  return devices.length === 0
    ? "Conecta una unidad USB"
    : `${devices.length} unidad(es) extraíble(s) detectada(s)`;
}
