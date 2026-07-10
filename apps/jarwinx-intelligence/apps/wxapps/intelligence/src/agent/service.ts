// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `service.ts` — entry point **headless** del servicio Intelligence (M2.21).
 *
 * Arranca el Núcleo Vivo (LiveCore) en su forma mínima: un proceso de fondo sin
 * UI que mantiene un estado de ciclo de vida ({@link LiveCoreState}), lo proyecta
 * al contrato de presencia que consume el avatar y ofrece un kill-switch
 * (`pause`/`resume`). El bucle autónomo de percepción/razonamiento/acción llega
 * en M2/M3; aquí se estabiliza el arranque en `idle` y la publicación de
 * presencia.
 *
 * Este módulo NO monta UI (lo hacen `main.tsx`/`main.web.tsx`). Es el
 * `service_entry` declarado en `[app.service]` del `wxapp.toml`.
 *
 * La fábrica {@link createLiveCoreService} es pura e inyectable (publicador y
 * reloj), de modo que es testeable sin red ni `node_modules`.
 */

import {
  createPresencePublisher,
  type PresencePublisher,
} from "./runtime/PresencePublisher";
import {
  PRESENCE_PROJECTION,
  type AutonomyBudget,
  type CLevel,
  type LiveCoreState,
  type LiveCoreStatus,
} from "./runtime/LiveCore";

/**
 * Presupuesto de autonomía por defecto del LiveCore: conservador (C1, pocas
 * acciones por ciclo, solo herramientas de observación). Coincide con la
 * filosofía de `max_autonomous_control = "C1"` del `[app.service]`.
 */
export const DEFAULT_AUTONOMY_BUDGET: AutonomyBudget = {
  maxControl: "C1",
  maxActionsPerCycle: 8,
  maxWallClockMs: 30_000,
  maxTokensPerCycle: 8_000,
  autonomousTools: [
    "fs.read",
    "fs.list",
    "process.list",
    "notifications.send",
  ],
};

export interface LiveCoreServiceOptions {
  /** Publicador de presencia. Por defecto conecta a InterWinX (perezoso). */
  publisher?: PresencePublisher;
  /** Reloj inyectable para timestamps deterministas (tests). */
  now?: () => number;
  /** Presupuesto de autonomía inicial. */
  budget?: AutonomyBudget;
}

/** Interfaz pública del servicio headless. */
export interface LiveCoreService {
  /** Estado interno actual del ciclo de vida. */
  readonly state: LiveCoreState;
  /** Arranca el servicio: `starting` → `idle`. Idempotente. */
  start(): void;
  /** Kill-switch: pausa el servicio (estado `paused`). */
  pause(): void;
  /** Reanuda el servicio pausado (vuelve a `idle`). */
  resume(): void;
  /** Instantánea observable del estado del LiveCore. */
  getStatus(): LiveCoreStatus;
  /** Detiene el servicio y libera el publicador. */
  dispose(): void;
}

/**
 * Crea el servicio LiveCore en su forma mínima. No arranca por sí solo: hay que
 * llamar a {@link LiveCoreService.start}.
 */
export function createLiveCoreService(
  opts: LiveCoreServiceOptions = {}
): LiveCoreService {
  const now = opts.now ?? (() => Date.now());
  const publisher = opts.publisher ?? createPresencePublisher({ now });
  const budget = opts.budget ?? DEFAULT_AUTONOMY_BUDGET;

  let state: LiveCoreState = "stopped";
  let control: CLevel = "C0";
  let initiatedBy: LiveCoreStatus["initiatedBy"] = "user";

  function transition(
    next: LiveCoreState,
    by: LiveCoreStatus["initiatedBy"],
    activity?: string
  ): void {
    state = next;
    initiatedBy = by;
    publisher.publish({
      state: PRESENCE_PROJECTION[next],
      message: activity,
      control,
      initiatedBy: by,
    });
  }

  return {
    get state(): LiveCoreState {
      return state;
    },

    start(): void {
      if (state !== "stopped" && state !== "paused") return;
      control = "C0";
      transition("starting", "user", "Arrancando el núcleo vivo");
      transition("idle", "user");
    },

    pause(): void {
      if (state === "paused") return;
      transition("paused", "user", "Servicio pausado por el usuario");
    },

    resume(): void {
      if (state !== "paused") return;
      transition("idle", "user");
    },

    getStatus(): LiveCoreStatus {
      return {
        state,
        control,
        budget,
        elevation: null,
        initiatedBy,
        timestamp: now(),
      };
    },

    dispose(): void {
      state = "stopped";
      publisher.dispose();
    },
  };
}

// Bootstrap: solo se ejecuta cuando este módulo es el entry point directo del
// runtime (no al importarse desde tests u otras apps).
if ((import.meta as { main?: boolean }).main) {
  const service = createLiveCoreService();
  service.start();
}
