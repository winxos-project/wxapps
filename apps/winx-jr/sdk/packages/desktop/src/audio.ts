// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Audio control bridge — backed by PipeWire on the host side.

import { call } from "./_bridge.ts";

export interface AudioState {
  volume: number; // 0..100
  muted: boolean;
  sink?: string;
}

export async function state(): Promise<AudioState> {
  return call<AudioState>("audio.state");
}

export async function set(patch: Partial<AudioState>): Promise<void> {
  await call("audio.set", patch);
}
