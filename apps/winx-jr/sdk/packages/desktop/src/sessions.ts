// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Login sessions bridge (systemd-logind / loginctl).

import { call } from "./_bridge.ts";

export interface Session {
  id: string;
  user: string;
  uid: number;
  seat?: string;
  tty?: string;
  type: "wayland" | "x11" | "tty" | string;
  state: "active" | "online" | "closing" | string;
  /** Epoch ms when the session started, if known. */
  since?: number;
}

export async function list(): Promise<Session[]> {
  return call<Session[]>("sessions.list").then((r) => (Array.isArray(r) ? r : []));
}

/** Usuario de la sesión activa (para el bloqueo de pantalla, ADR-0065). */
export async function current(): Promise<{ user: string; uid: number }> {
  return call<{ user: string; uid: number }>("sessions.current");
}

/** Terminate a login session (requires privilege; host elevates via pkexec). */
export async function terminate(id: string): Promise<void> {
  await call("sessions.terminate", { id });
}
