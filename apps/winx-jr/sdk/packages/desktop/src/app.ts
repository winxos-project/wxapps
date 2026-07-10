// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Bus de eventos inter-app (@winxos/desktop, WINXJR.md §5.1.4). Comunicación
// pub/sub segura y auditable entre apps: el host concede capacidades por tema
// (manifiesto wxapp.toml) y aplica el ACL. La entrega usa sondeo sobre el
// puente POST existente; subscribeEvent oculta el poller tras un callback.

import { call } from "./_bridge.ts";

export interface BusEvent {
  topic: string;
  payload: unknown;
  from: string;
  ts: number;
  seq: number;
}

/** Publica un evento. Lanza PermissionDeniedError si falta la capacidad. */
export async function publishEvent(
  topic: string,
  payload: unknown,
): Promise<{ delivered: number }> {
  return call<{ delivered: number }>("app.publishEvent", { topic, payload });
}

/**
 * Declara qué capacidades usará la app; devuelve las concedidas por el host.
 * Formato de capacidad: "pub:<patrón>" / "sub:<patrón>" (p. ej. "pub:clipboard.*").
 */
export async function requestCapabilities(
  caps: string[],
): Promise<{ granted: string[]; denied: string[] }> {
  return call<{ granted: string[]; denied: string[] }>("app.requestCapabilities", { caps });
}

export interface Subscription {
  readonly subId: string;
  close(): void;
}

export interface SubscribeOptions {
  /** Intervalo de sondeo en ms (default 250). */
  pollMs?: number;
  /** Inyectable en tests para no depender de timers reales. */
  setIntervalFn?: (cb: () => void, ms: number) => unknown;
  clearIntervalFn?: (handle: unknown) => void;
}

/**
 * Suscribe a un tema y entrega eventos a `onEvent`. Devuelve una Subscription;
 * llamar a close() detiene el sondeo y libera la suscripción en el host.
 */
export async function subscribeEvent(
  topic: string,
  onEvent: (e: BusEvent) => void,
  opts: SubscribeOptions = {},
): Promise<Subscription> {
  const { subId } = await call<{ subId: string }>("app.subscribeEvent", { topic });
  const pollMs = opts.pollMs ?? 250;
  const setI = opts.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms));
  const clearI = opts.clearIntervalFn ?? ((h) => clearInterval(h as ReturnType<typeof setInterval>));

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const { events } = await call<{ events: BusEvent[] }>("app.pollEvents", { subId });
      for (const e of events) onEvent(e);
    } finally {
      busy = false;
    }
  };
  const handle = setI(() => { void tick(); }, pollMs);

  return {
    subId,
    close(): void {
      clearI(handle);
      void call("app.unsubscribe", { subId });
    },
  };
}
