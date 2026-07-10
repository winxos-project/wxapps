// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type TrayStatus = "Active" | "Passive" | "NeedsAttention";

export interface TrayItem {
  id: string;
  title: string;
  icon: string;
  status?: TrayStatus;
  tooltip?: string;
}

export interface TrayHandle {
  id: string;
}

export async function register(item: TrayItem): Promise<TrayHandle> {
  return call<TrayHandle>("tray.register", item);
}

export async function update(handle: TrayHandle, item: Partial<TrayItem>): Promise<void> {
  await call("tray.update", { ...handle, ...item });
}

export async function unregister(handle: TrayHandle): Promise<void> {
  await call("tray.unregister", handle);
}

export async function list(): Promise<TrayItem[]> {
  return call<TrayItem[]>("tray.list").then((r) => (Array.isArray(r) ? r : []));
}

export async function activate(id: string): Promise<void> {
  await call("tray.activate", { id });
}
