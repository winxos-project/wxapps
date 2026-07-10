// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Bluetooth bridge (BlueZ).

import { call } from "./_bridge.ts";

export interface BluetoothDevice {
  address: string;
  name: string;
  paired: boolean;
  connected: boolean;
  trusted: boolean;
  /** Device class icon hint, e.g. "audio-headset", "input-mouse". */
  icon?: string;
}

export interface BluetoothAdapter {
  powered: boolean;
  discovering: boolean;
  name?: string;
}

export async function adapter(): Promise<BluetoothAdapter> {
  return call<BluetoothAdapter>("bluetooth.adapter");
}

export async function setPowered(on: boolean): Promise<void> {
  await call("bluetooth.setPowered", { on });
}

export async function scan(on = true): Promise<void> {
  await call("bluetooth.scan", { on });
}

export async function devices(): Promise<BluetoothDevice[]> {
  return call<BluetoothDevice[]>("bluetooth.devices").then((r) => (Array.isArray(r) ? r : []));
}

export async function pair(address: string): Promise<void> {
  await call("bluetooth.pair", { address });
}

export async function connect(address: string): Promise<void> {
  await call("bluetooth.connect", { address });
}

export async function disconnect(address: string): Promise<void> {
  await call("bluetooth.disconnect", { address });
}

export async function remove(address: string): Promise<void> {
  await call("bluetooth.remove", { address });
}
