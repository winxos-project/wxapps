// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// systemd units + WinX-NT Service Control Manager bridge.

import { call } from "./_bridge.ts";

export type ServiceState = "running" | "stopped" | "failed" | "unknown";
export type ServiceScope = "system" | "user";

export interface ServiceUnit {
  name: string;
  description: string;
  state: ServiceState;
  enabled: boolean;
  scope: ServiceScope;
  /** WinX-NT SCM service when backed by the NT subsystem rather than systemd. */
  nt?: boolean;
}

export async function list(scope?: ServiceScope): Promise<ServiceUnit[]> {
  return call<ServiceUnit[]>("services.list", scope ? { scope } : undefined).then((r) => (Array.isArray(r) ? r : []));
}

export async function start(name: string, scope: ServiceScope = "system"): Promise<void> {
  await call("services.start", { name, scope });
}

export async function stop(name: string, scope: ServiceScope = "system"): Promise<void> {
  await call("services.stop", { name, scope });
}

export async function restart(name: string, scope: ServiceScope = "system"): Promise<void> {
  await call("services.restart", { name, scope });
}

export async function setEnabled(
  name: string,
  enabled: boolean,
  scope: ServiceScope = "system",
): Promise<void> {
  await call("services.setEnabled", { name, enabled, scope });
}
