// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Startup / autostart entries: XDG ~/.config/autostart + NT HKCU\…\Run.

import { call } from "./_bridge.ts";

export type AutostartSource = "xdg" | "ntreg";

export interface AutostartEntry {
  id: string;
  name: string;
  exec: string;
  enabled: boolean;
  source: AutostartSource;
}

export async function list(): Promise<AutostartEntry[]> {
  return call<AutostartEntry[]>("autostart.list").then((r) => (Array.isArray(r) ? r : []));
}

export async function setEnabled(id: string, enabled: boolean): Promise<void> {
  await call("autostart.setEnabled", { id, enabled });
}
