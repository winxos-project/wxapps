// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tipos del **Núcleo Vivo (LiveCore)** del agente Intelligence (M0.9).
 *
 * Este módulo es solo-tipos: define el contrato del proceso vivo que correrá en
 * segundo plano (bucles de percepción, razonamiento y gobernanza). La
 * implementación del runtime llega en M2/M3; aquí se estabilizan las
 * interfaces para que el resto del código (manifest `[app.service]`, avatar,
 * gobernanza) se apoye en una fuente única.
 *
 * Reexporta además el contrato de presencia compartido (`@winx/web-bridge`),
 * que es la frontera entre el servicio y su superficie visual/sonora (el avatar
 * `org.winx.jarwinx.avatar`).
 */

import type {
  CLevel,
  AgentPresenceState,
  AgentPresenceEvent,
  VoicePrompt,
} from "@winx/web-bridge";

// Reexportar el contrato de presencia compartido como parte de la superficie
// pública del runtime del agente.
export type { CLevel, AgentPresenceState, AgentPresenceEvent, VoicePrompt };

/**
 * Estado del ciclo de vida del proceso LiveCore.
 *
 * Es el estado **interno** del servicio. Se proyecta a un `AgentPresenceState`
 * (el estado visible del avatar) mediante {@link PRESENCE_PROJECTION}.
 *
 * - `stopped`        El servicio no está en ejecución.
 * - `starting`       Arrancando (carga de contexto, conexión a AKI/InterWinX).
 * - `idle`           Vivo y en espera, sin actividad.
 * - `perceiving`     Ejecutando el bucle de percepción (observa /api/events).
 * - `reasoning`      Razonando un plan (ReAct + subagentes).
 * - `acting`         Ejecutando acciones aprobadas (dentro de su presupuesto).
 * - `awaiting_input` Bloqueado esperando respuesta del humano (voz/diálogo).
 * - `paused`         Pausado por el humano (kill-switch).
 */
export type LiveCoreState =
  | "stopped"
  | "starting"
  | "idle"
  | "perceiving"
  | "reasoning"
  | "acting"
  | "awaiting_input"
  | "paused";

/** Conjunto de estados internos válidos del LiveCore (para validación). */
export const LIVECORE_STATES: readonly LiveCoreState[] = [
  "stopped",
  "starting",
  "idle",
  "perceiving",
  "reasoning",
  "acting",
  "awaiting_input",
  "paused",
] as const;

/**
 * Proyección del estado interno del LiveCore al estado de presencia visible que
 * consume el avatar. Mantiene desacoplado el ciclo de vida interno del lenguaje
 * visual del escritorio.
 */
export const PRESENCE_PROJECTION: Record<LiveCoreState, AgentPresenceState> = {
  stopped: "idle",
  starting: "perceiving",
  idle: "idle",
  perceiving: "perceiving",
  reasoning: "thinking",
  acting: "working",
  awaiting_input: "asking",
  paused: "paused",
};

/**
 * Presupuesto de autonomía del LiveCore: límites duros que acotan lo que el
 * agente puede hacer SIN intervención humana en un ciclo autónomo. Cuando se
 * agota un límite, el agente debe detenerse y, si procede, preguntar al humano.
 */
export interface AutonomyBudget {
  /**
   * Nivel de control máximo alcanzable de forma autónoma sin elevación
   * aprobada por el humano. Coincide con `max_autonomous_control` del
   * `[app.service]`. Recomendado: "C1".
   */
  maxControl: CLevel;
  /** Nº máximo de acciones (invocaciones AKI) por ciclo autónomo. */
  maxActionsPerCycle: number;
  /** Tiempo máximo de ejecución continua de un ciclo autónomo (ms). */
  maxWallClockMs: number;
  /**
   * Tokens LLM máximos consumibles por ciclo autónomo (presupuesto de coste).
   */
  maxTokensPerCycle: number;
  /**
   * IDs de herramientas AKI que el servicio puede invocar de forma autónoma.
   * Debe ser subconjunto de `aki` del manifest y coincidir con
   * `autonomous_aki` del `[app.service]`.
   */
  autonomousTools: readonly string[];
}

/**
 * Elevación temporal del nivel de control, aprobada explícitamente por el
 * humano para una operación concreta. Caduca al expirar o tras un solo uso.
 */
export interface ControlElevation {
  /** Nivel concedido (mayor que `AutonomyBudget.maxControl`). */
  grantedControl: CLevel;
  /** Motivo legible de la elevación (lo que el agente quiere hacer). */
  reason: string;
  /** Epoch ms en que caduca la elevación. */
  expiresAt: number;
  /** Si true, la elevación se consume tras una única acción. */
  singleUse: boolean;
}

/**
 * Instantánea observable del estado del LiveCore. La emite el servicio para
 * diagnóstico y para construir el `AgentPresenceEvent` que consume el avatar.
 */
export interface LiveCoreStatus {
  /** Estado interno actual del ciclo de vida. */
  state: LiveCoreState;
  /** Nivel de control efectivo en este momento. */
  control: CLevel;
  /** Presupuesto de autonomía vigente. */
  budget: AutonomyBudget;
  /** Elevación temporal activa, si la hay. */
  elevation: ControlElevation | null;
  /** Si el último cambio de estado lo provocó el usuario o el propio agente. */
  initiatedBy: "user" | "autonomous";
  /** Descripción corta de la tarea/actividad actual (para el avatar). */
  activity?: string;
  /** Marca temporal de la instantánea (epoch ms). */
  timestamp: number;
}
