// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type Hive = "HKLM" | "HKCU" | "HKCR" | "HKU";

export interface RegValue {
  name: string;
  type: "REG_SZ" | "REG_DWORD" | "REG_BINARY" | "REG_MULTI_SZ" | "REG_EXPAND_SZ";
  value: string | number | string[];
}

export async function listKeys(hive: Hive, path: string): Promise<string[]> {
  return call<string[]>("ntreg.listKeys", { hive, path }).then((r) => (Array.isArray(r) ? r : []));
}

export async function listValues(hive: Hive, path: string): Promise<RegValue[]> {
  return call<RegValue[]>("ntreg.listValues", { hive, path }).then((r) => (Array.isArray(r) ? r : []));
}

export async function setValue(
  hive: Hive,
  path: string,
  name: string,
  value: RegValue,
): Promise<void> {
  await call<void>("ntreg.setValue", { hive, path, name, value });
}

export async function deleteValue(hive: Hive, path: string, name: string): Promise<void> {
  await call<void>("ntreg.deleteValue", { hive, path, name });
}
