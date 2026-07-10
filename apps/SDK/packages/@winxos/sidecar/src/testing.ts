// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Bridge AKI en memoria para tests de apps que usan @winxos/sidecar.
// installMockBridge({ "vpn.status": () => ({...}) }) inyecta __winxBridge.

type Handler = (params?: Record<string, unknown>) => unknown | Promise<unknown>;

export function installMockBridge(handlers: Record<string, Handler>): () => void {
  const g = globalThis as { __winxBridge?: unknown };
  const prev = g.__winxBridge;
  // El cliente de sidecar (index.ts) despacha por `bridge.call(method, params)`;
  // exponemos `call` (e `invoke` como alias) para casar con el transporte real
  // (__winxBridge inyectado por winx-jr), no con un método `invoke` inexistente.
  const dispatch = async (method: string, params?: Record<string, unknown>) => {
    const h = handlers[method];
    if (!h) throw new Error(`mock bridge: tool no registrada '${method}'`);
    return await h(params);
  };
  g.__winxBridge = { call: dispatch, invoke: dispatch };
  return () => {
    g.__winxBridge = prev;
  };
}
