// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Buddy mode (M8) — tipos compartidos.
 *
 * Subsistema de agente autónomo persistente, **feature-flag OFF por defecto**.
 * Cuando está desactivado, `Buddy` no registra workflows ni observers → 0
 * overhead (idéntico a M7). Combina el Buddy de REFACT con los workflows
 * empresariales del ROADMAP §M8.
 */

/** Clasificación semántica de un evento del Buddy (M8.4). */
export type BuddyClass = "Fact" | "Opportunity" | "Issue" | "Pulse";

export interface BuddyEvent {
  id: string;
  ts: string;
  /** Origen: workflow u observer que lo emitió. */
  source: string;
  classification: BuddyClass;
  title: string;
  detail?: string;
  /** IDs de tareas creadas a raíz de este evento. */
  relatedTaskIds?: string[];
  /** Sugerencia de acción para el usuario (entra en Drafts). */
  suggestion?: string;
}

/** Sugerencia almacenada en el buffer de Drafts antes de mostrarse al usuario. */
export interface BuddyDraft {
  id: string;
  ts: string;
  source: string;
  text: string;
  accepted?: boolean;
  dismissed?: boolean;
}

/** Contexto inyectado a workflows y observers. */
export interface BuddyContext {
  emit(event: Omit<BuddyEvent, "id" | "ts">): BuddyEvent;
  /** Reloj inyectable (ms epoch). */
  now(): number;
}

/** Un workflow del Buddy (M8.2): se dispara por el Scheduler. */
export interface BuddyWorkflow {
  id: string;
  /** Spec de planificación legible (informativo). */
  schedule: string;
  run(ctx: BuddyContext): Promise<void>;
}

/** Un observer del Buddy (M8.3): reacciona a cambios o ticks. */
export interface BuddyObserver {
  id: string;
  check(ctx: BuddyContext): Promise<void>;
}

export interface BuddyConfig {
  /** Feature-flag maestro. OFF por defecto. */
  enabled?: boolean;
  now?: () => number;
}
