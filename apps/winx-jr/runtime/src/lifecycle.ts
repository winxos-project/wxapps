// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Máquina de ciclo de vida de una app del runtime (WINXJR.md §5.1.6). Permite
// que JarWinX Server (remoto) o winxos-init (local) inicien, pausen, reanuden y
// cierren apps de forma integrada. Lógica pura y testeable; el cableado a
// señales POSIX / control remoto vive en main.ts.

export type LifecycleState = "init" | "running" | "paused" | "closing" | "closed";

const TRANSITIONS: Record<LifecycleState, readonly LifecycleState[]> = {
  init: ["running", "closing"],
  running: ["paused", "closing"],
  paused: ["running", "closing"],
  closing: ["closed"],
  closed: [],
};

export function canTransition(from: LifecycleState, to: LifecycleState): boolean {
  return TRANSITIONS[from].includes(to);
}

export type LifecycleListener = (to: LifecycleState, from: LifecycleState) => void;

export class LifecycleMachine {
  private _state: LifecycleState = "init";
  private readonly listeners = new Set<LifecycleListener>();

  state(): LifecycleState {
    return this._state;
  }

  /** Registra un oyente de transiciones; devuelve la función para darse de baja. */
  on(cb: LifecycleListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Intenta una transición; devuelve false (no lanza) si es inválida. */
  transition(to: LifecycleState): boolean {
    const from = this._state;
    if (from === to) return true;
    if (!canTransition(from, to)) return false;
    this._state = to;
    for (const cb of this.listeners) cb(to, from);
    return true;
  }

  start(): boolean {
    return this.transition("running");
  }

  pause(): boolean {
    return this.transition("paused");
  }

  resume(): boolean {
    return this._state === "paused" ? this.transition("running") : false;
  }

  /** closing → closed en un solo paso (idempotente si ya está cerrando/cerrado). */
  close(): boolean {
    if (this._state === "closed") return true;
    if (this._state !== "closing" && !this.transition("closing")) return false;
    return this.transition("closed");
  }
}

/** Mapa de señales POSIX a acción de ciclo de vida (control remoto/init). */
export function signalAction(
  signal: string,
): "pause" | "resume" | "close" | null {
  switch (signal) {
    case "SIGUSR1":
      return "pause";
    case "SIGUSR2":
      return "resume";
    case "SIGTERM":
    case "SIGINT":
      return "close";
    default:
      return null;
  }
}
