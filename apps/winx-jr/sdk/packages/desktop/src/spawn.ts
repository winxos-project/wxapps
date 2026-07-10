// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface SpawnOptions {
  exec: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface SpawnResult {
  pid: number;
}

export async function run(opts: SpawnOptions | string): Promise<SpawnResult> {
  const params = typeof opts === "string" ? { exec: opts } : opts;
  return call<SpawnResult>("spawn.run", params);
}
