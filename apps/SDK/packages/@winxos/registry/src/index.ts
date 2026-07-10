// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useAKI } from "@winxos/aki";

export interface RegistryClient {
  getString(key: string, value: string, fallback?: string): Promise<string | undefined>;
  getNumber(key: string, value: string, fallback?: number): Promise<number | undefined>;
  getBool(key: string, value: string, fallback?: boolean): Promise<boolean | undefined>;
  setString(key: string, value: string, data: string): Promise<void>;
  setNumber(key: string, value: string, data: number): Promise<void>;
  setBool(key: string, value: string, data: boolean): Promise<void>;
  remove(key: string, value: string): Promise<void>;
}

export function useRegistry(): RegistryClient {
  const aki = useAKI();
  return {
    async getString(key, value, fallback) {
      const r = await aki.call("registry.get_value", { key, value }).catch(() => null);
      return (r?.value as string | undefined) ?? fallback;
    },
    async getNumber(key, value, fallback) {
      const r = await aki.call("registry.get_value", { key, value }).catch(() => null);
      return (r?.value as number | undefined) ?? fallback;
    },
    async getBool(key, value, fallback) {
      const r = await aki.call("registry.get_value", { key, value }).catch(() => null);
      return (r?.value as boolean | undefined) ?? fallback;
    },
    setString: (key, value, data) =>
      aki.call("registry.set_value", { key, value, data, type: "string" }),
    setNumber: (key, value, data) =>
      aki.call("registry.set_value", { key, value, data, type: "dword" }),
    setBool: (key, value, data) =>
      aki.call("registry.set_value", { key, value, data, type: "bool" }),
    remove: (key, value) => aki.call("registry.delete_value", { key, value }),
  };
}
