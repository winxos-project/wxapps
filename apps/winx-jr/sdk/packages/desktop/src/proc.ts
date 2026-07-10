// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type Signal = "TERM" | "KILL" | "HUP" | "INT" | "USR1" | "USR2";

export interface ProcessInfo {
  pid: number;
  ppid: number;
  name: string;
  user: string;
  cpuPct: number;
  memMb: number;
  state: "R" | "S" | "D" | "Z" | "T" | string;
  command?: string;
}

export async function list(): Promise<ProcessInfo[]> {
  return call<ProcessInfo[]>("proc.list").then((r) => (Array.isArray(r) ? r : []));
}

export async function info(pid: number): Promise<ProcessInfo> {
  return call<ProcessInfo>("proc.info", { pid });
}

export async function signal(pid: number, sig: Signal = "TERM"): Promise<void> {
  await call("proc.signal", { pid, signal: sig });
}
