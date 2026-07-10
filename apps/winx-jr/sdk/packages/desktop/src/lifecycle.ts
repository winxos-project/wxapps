// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Ciclo de vida de la app desde el cliente (@winxos/desktop, WINXJR.md §5.1.6).
// El runtime publica transiciones en el tema "sys.lifecycle"; aquí se exponen
// helpers para reaccionar a pausa/reanudación/cierre (p. ej. liberar recursos
// cuando JarWinX Server pausa la app remota).

import { subscribeEvent, type Subscription } from "./app.ts";

export type LifecycleState = "init" | "running" | "paused" | "closing" | "closed";

export const LIFECYCLE_TOPIC = "sys.lifecycle";

export interface LifecyclePayload {
  state: LifecycleState;
  from: LifecycleState;
  app: string;
}

/** Suscribe a todas las transiciones de ciclo de vida de esta app. */
export async function onLifecycle(
  cb: (p: LifecyclePayload) => void,
): Promise<Subscription> {
  return subscribeEvent(LIFECYCLE_TOPIC, (e) => cb(e.payload as LifecyclePayload));
}

/** Atajo: ejecuta `cb` sólo cuando la app entra en el estado indicado. */
export async function onState(
  state: LifecycleState,
  cb: (p: LifecyclePayload) => void,
): Promise<Subscription> {
  return onLifecycle((p) => {
    if (p.state === state) cb(p);
  });
}

export const onPause = (cb: (p: LifecyclePayload) => void) => onState("paused", cb);
export const onResume = (cb: (p: LifecyclePayload) => void) =>
  onLifecycle((p) => {
    if (p.state === "running" && p.from === "paused") cb(p);
  });
export const onClose = (cb: (p: LifecyclePayload) => void) => onState("closing", cb);
