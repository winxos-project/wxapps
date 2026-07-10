// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * BuddyEventBus (M8.1) — bus de eventos dedicado del Buddy, **separado** del bus
 * principal del agente para no interferir con el ciclo ReAct. Buffer circular con
 * `seq` monótono y snapshot, igual patrón que `runtime/EventBus` pero aislado.
 */

import type { BuddyEvent } from "./types";

export type BuddyEventListener = (event: BuddyEvent) => void;

export class BuddyEventBus {
  private readonly buffer: BuddyEvent[] = [];
  private readonly listeners = new Set<BuddyEventListener>();
  private readonly maxBuffer: number;
  private seqCounter = 0;

  constructor(maxBuffer = 200) {
    this.maxBuffer = maxBuffer;
  }

  publish(event: BuddyEvent): void {
    this.seqCounter += 1;
    this.buffer.push(event);
    if (this.buffer.length > this.maxBuffer) this.buffer.shift();
    for (const l of this.listeners) l(event);
  }

  subscribe(listener: BuddyEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): BuddyEvent[] {
    return this.buffer.map((e) => ({ ...e }));
  }

  get seq(): number {
    return this.seqCounter;
  }

  /** Filtra el buffer por clasificación (para el BuddyPanel). */
  byClass(cls: BuddyEvent["classification"]): BuddyEvent[] {
    return this.buffer.filter((e) => e.classification === cls).map((e) => ({ ...e }));
  }
}
