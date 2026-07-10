// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Networking bridge — backed by NetworkManager on the host side.

import { call } from "./_bridge.ts";

export interface Network {
  ssid: string;
  signal: number; // 0..100
  secure: boolean;
  active: boolean;
  bssid?: string;
}

export async function scan(): Promise<Network[]> {
  return call<Network[]>("net.scan").then((r) => (Array.isArray(r) ? r : []));
}

export async function connect(ssid: string, password?: string): Promise<void> {
  await call("net.connect", { ssid, password });
}

export async function disconnect(ssid: string): Promise<void> {
  await call("net.disconnect", { ssid });
}
