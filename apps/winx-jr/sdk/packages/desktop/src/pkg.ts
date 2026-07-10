// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface PkgInfo {
  id: string;
  name: string;
  version: string;
  tier: 1 | 2 | 3 | 4;
  installed: boolean;
  description?: string;
  icon?: string;
  exec?: string;
}

export async function listInstalled(): Promise<PkgInfo[]> {
  return call<PkgInfo[]>("pkg.listInstalled").then((r) => (Array.isArray(r) ? r : []));
}

export async function info(id: string): Promise<PkgInfo> {
  return call<PkgInfo>("pkg.info", { id });
}

export async function install(id: string): Promise<void> {
  await call("pkg.install", { id });
}

export async function remove(id: string): Promise<void> {
  await call("pkg.remove", { id });
}
