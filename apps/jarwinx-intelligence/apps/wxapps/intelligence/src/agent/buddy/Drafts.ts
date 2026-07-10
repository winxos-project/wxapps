// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Drafts (M8.3) — buffer de sugerencias del Buddy antes de mostrarse al usuario.
 * Extiende el patrón de stores M5: el usuario acepta o descarta cada sugerencia;
 * las aceptadas pueden convertirse en acciones/tareas.
 */

import type { BuddyDraft } from "./types";

export class Drafts {
  private readonly items = new Map<string, BuddyDraft>();
  private idCounter = 1;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  add(source: string, text: string): BuddyDraft {
    const draft: BuddyDraft = {
      id: `draft-${this.idCounter++}`,
      ts: new Date(this.now()).toISOString(),
      source,
      text,
    };
    this.items.set(draft.id, draft);
    return { ...draft };
  }

  accept(id: string): BuddyDraft | null {
    const d = this.items.get(id);
    if (!d) return null;
    d.accepted = true;
    return { ...d };
  }

  dismiss(id: string): BuddyDraft | null {
    const d = this.items.get(id);
    if (!d) return null;
    d.dismissed = true;
    return { ...d };
  }

  /** Sugerencias pendientes (ni aceptadas ni descartadas). */
  pending(): BuddyDraft[] {
    return Array.from(this.items.values())
      .filter((d) => !d.accepted && !d.dismissed)
      .map((d) => ({ ...d }));
  }

  all(): BuddyDraft[] {
    return Array.from(this.items.values()).map((d) => ({ ...d }));
  }
}
