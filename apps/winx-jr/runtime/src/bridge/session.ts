// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// session.* bridge — bloqueo de sesión (ADR-0065). Reenvía lock/unlock/status
// al IPC del compositor, que es la fuente de verdad del estado locked (el
// input se enruta al panel y los atajos globales se apagan a nivel compositor;
// fail-closed si el panel se relanza).

import { compositorCall } from "./_rpc.ts";

export async function handle(
  fn: string,
  _params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "lock":   return (await compositorCall("session.lock")) ?? {};
    case "unlock": return (await compositorCall("session.unlock")) ?? {};
    case "status":
      // En error/timeout del IPC devolvemos locked:false. NO es fail-open
      // inseguro: el LockScreen solo ACTÚA sobre locked:true (levanta overlay),
      // nunca desbloquea con locked:false. El único error posible es "compositor
      // caído" (sin escritorio, irrelevante); en cambio un timeout TRANSITORIO
      // (compositor ocupado lanzando una app) con fail-closed levantaba un lock
      // ESPURIO (rc13). El caso panel-relanzado-bloqueado sigue bien: ahí el
      // compositor está vivo y responde locked:true de verdad.
      return (await compositorCall<{ locked: boolean }>("session.status")) ?? { locked: false };
    default:       throw new Error(`session.${fn} not implemented`);
  }
}
