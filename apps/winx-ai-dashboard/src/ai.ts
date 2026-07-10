// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Model } from "./sidecar.ts";

/** Status-bar summary: loaded vs on-disk models. */
export function summarize(models: Model[], available: boolean): string {
  const backend = available ? "backend conectado" : "modo demo";
  if (models.length === 0) return `Sin modelos · ${backend}`;
  const loaded = models.filter((m) => m.loaded).length;
  return `${models.length} modelo(s) · ${loaded} cargado(s) · ${backend}`;
}
