// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * EventBus — bus de eventos de jarwinx-flow (ADR-0036).
 *
 * Materializa los `EventTrigger` declarados en types.ts: las fuentes
 * (Speech Input, watchers de FS, red…) publican eventos con nombre y payload;
 * el bus ejecuta las recetas cuyo trigger coincide (nombre + filter).
 *
 * El payload del evento se inyecta en la receta como `{{vars.event.*}}`.
 */

import type { EventTrigger, Recipe, RecipeRun } from "../types.ts";
import { executeRecipe } from "./FlowEngine.ts";

export type EventPayload = Record<string, unknown>;
export type EventHandler = (event: string, payload: EventPayload) => void | Promise<void>;

/**
 * ¿El payload satisface el filter del trigger? Igualdad estricta campo a
 * campo; los campos ausentes en el payload no satisfacen el filter. Sin
 * filter → siempre coincide.
 */
export function matchesFilter(
  payload: EventPayload,
  filter: Record<string, unknown> | undefined,
): boolean {
  if (!filter) return true;
  for (const [k, v] of Object.entries(filter)) {
    if (payload[k] !== v) return false;
  }
  return true;
}

/** ¿`pattern` cubre `event`? Igualdad exacta o prefijo con comodín `.*`. */
export function matchesEvent(pattern: string, event: string): boolean {
  if (pattern === event) return true;
  if (pattern.endsWith(".*")) {
    return event.startsWith(pattern.slice(0, -1));
  }
  return false;
}

export class FlowEventBus {
  private readonly handlers = new Map<string, Set<EventHandler>>();
  private readonly recipes = new Map<string, Recipe>();
  private readonly onRun: ((run: RecipeRun) => void) | undefined;

  constructor(onRun?: (run: RecipeRun) => void) {
    this.onRun = onRun;
  }

  /** Suscripción cruda (UI, log, depuración). */
  subscribe(pattern: string, handler: EventHandler): () => void {
    const set = this.handlers.get(pattern) ?? new Set();
    set.add(handler);
    this.handlers.set(pattern, set);
    return () => {
      set.delete(handler);
      if (set.size === 0) this.handlers.delete(pattern);
    };
  }

  /** Registra una receta; solo participa si su trigger es de tipo event. */
  registerRecipe(recipe: Recipe): void {
    if (recipe.trigger.type === "event") this.recipes.set(recipe.id, recipe);
  }

  unregisterRecipe(recipeId: string): void {
    this.recipes.delete(recipeId);
  }

  /**
   * Publica un evento: notifica suscriptores y ejecuta toda receta cuyo
   * EventTrigger case (nombre + filter). Devuelve los RecipeRun lanzados.
   */
  async publish(event: string, payload: EventPayload): Promise<RecipeRun[]> {
    for (const [pattern, set] of this.handlers) {
      if (!matchesEvent(pattern, event)) continue;
      for (const h of set) await h(event, payload);
    }

    const runs: RecipeRun[] = [];
    for (const recipe of this.recipes.values()) {
      const trigger = recipe.trigger as EventTrigger;
      if (!matchesEvent(trigger.event, event)) continue;
      if (!matchesFilter(payload, trigger.filter)) continue;
      const run = await executeRecipe(recipe, this.onRun, { event: payload });
      runs.push(run);
    }
    return runs;
  }
}
