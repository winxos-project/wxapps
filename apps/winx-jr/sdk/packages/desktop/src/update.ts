// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type UpdateChannel = "stable" | "beta" | "nightly";

export interface UpdateCheck {
  /** La comprobación se ejecutó (binario presente). */
  ok: boolean;
  /** Hay una actualización disponible. */
  available: boolean;
  current?: string;
  latest?: string;
  message?: string;
}

/** Comprueba si hay actualizaciones firmadas en el canal dado (winxos-update check). */
export async function check(channel: UpdateChannel = "stable"): Promise<UpdateCheck> {
  return call<UpdateCheck>("update.check", { channel });
}

/** Aplica la actualización del canal (eleva privilegios vía pkexec en el backend). */
export async function apply(channel: UpdateChannel = "stable"): Promise<{ ok: boolean; message?: string }> {
  return call<{ ok: boolean; message?: string }>("update.apply", { channel });
}
