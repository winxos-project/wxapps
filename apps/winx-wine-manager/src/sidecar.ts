// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";
export interface Tools extends SidecarToolMap { [k: string]: { params?: Record<string, unknown>; result: unknown } }
// Mocks tecleados por TOOL corto (no por método): createSidecarClient resuelve
// `mocks[tool]`, y el método real es `wine.<tool>` (sin duplicar el namespace).
export const svc = createSidecarClient<Tools>("wine", { list: () => [ { id: "default", name: "default", arch: "win64", apps: 3 }, { id: "games", name: "games (DXVK)", arch: "win64", apps: 7 } ], run: () => ({ ok: true }) });
