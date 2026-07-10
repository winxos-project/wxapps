// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure mesh helpers (RSSI quality + routing labels), testable.

export const ROUTING_LABEL: Record<string, string> = {
  single: "Un dispositivo",
  broadcast: "Todos",
  follow: "Seguir al usuario",
};

/** Wi-Fi RSSI (dBm) → human signal quality. */
export function rssiQuality(rssi: number | null): string {
  if (rssi == null) return "—";
  if (rssi >= -55) return "excelente";
  if (rssi >= -67) return "buena";
  if (rssi >= -75) return "regular";
  return "débil";
}
