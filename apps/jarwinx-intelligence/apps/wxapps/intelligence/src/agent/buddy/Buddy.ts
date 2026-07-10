// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Buddy (M8.1) — orquestador del modo Buddy, **feature-flag OFF por defecto**.
 *
 * Cuando `enabled !== true`, `start()` es un no-op: no registra workflows ni
 * observers y no consume recursos (aceptación M8: app idéntica a M7, 0 overhead).
 * Activado, cablea Scheduler + workflows + observers + bus dedicado + ledger
 * (AuditLog) + drafts. El avance del tiempo es explícito (`tick`), de modo que el
 * subsistema es 100% determinista y testeable.
 */

import { Scheduler } from "./Scheduler";
import { BuddyEventBus } from "./BuddyEventBus";
import { Drafts } from "./Drafts";
import { allWorkflows } from "./workflows";
import { allObservers } from "./observers";
import type { BuddyConfig, BuddyContext, BuddyEvent, BuddyObserver } from "./types";
import type { BuddyDeps } from "./deps";
import type { ConversationLedger } from "./ConversationLedger";

export interface BuddyServices {
  deps: BuddyDeps;
  bus?: BuddyEventBus;
  drafts?: Drafts;
  ledger?: ConversationLedger;
}

export class Buddy {
  readonly bus: BuddyEventBus;
  readonly drafts: Drafts;
  private readonly scheduler = new Scheduler();
  private readonly observers: BuddyObserver[] = [];
  private readonly deps: BuddyDeps;
  private readonly ledger?: ConversationLedger;
  private readonly now: () => number;
  private readonly enabled: boolean;
  private started = false;
  private idCounter = 1;
  private ledgerTail: Promise<unknown> = Promise.resolve();

  constructor(config: BuddyConfig, services: BuddyServices) {
    this.enabled = config.enabled === true;
    this.now = config.now ?? (() => Date.now());
    this.deps = services.deps;
    this.bus = services.bus ?? new BuddyEventBus();
    this.drafts = services.drafts ?? this.deps.drafts ?? new Drafts(this.now);
    this.ledger = services.ledger;
    // Asegurar que los workflows/observers escriben en el mismo Drafts.
    if (!this.deps.drafts) this.deps.drafts = this.drafts;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  get isStarted(): boolean {
    return this.started;
  }

  /** Número de workflows registrados (0 si está desactivado). */
  get workflowCount(): number {
    return this.scheduler.size;
  }

  get observerCount(): number {
    return this.observers.length;
  }

  /** Arranca el Buddy. No-op si el feature-flag está OFF (0 overhead). */
  start(): void {
    if (!this.enabled || this.started) return;
    const nowMs = this.now();
    for (const wf of allWorkflows(this.deps)) {
      this.scheduler.register(
        { id: wf.id, spec: scheduleSpecFor(wf.schedule), run: (now) => wf.run(this.contextAt(now)) },
        nowMs,
      );
    }
    this.observers.push(...allObservers(this.deps));
    this.started = true;
  }

  /** Detiene el Buddy y libera los jobs. */
  stop(): void {
    this.started = false;
    this.observers.length = 0;
    for (const id of [...workflowIds]) this.scheduler.unregister(id);
  }

  /**
   * Avanza el reloj del Buddy hasta `nowMs`: dispara los workflows vencidos y
   * ejecuta todos los observers. Devuelve los eventos emitidos en este tick.
   */
  async tick(nowMs: number): Promise<BuddyEvent[]> {
    if (!this.enabled || !this.started) return [];
    const collected: BuddyEvent[] = [];
    const unsub = this.bus.subscribe((e) => collected.push(e));
    try {
      await this.scheduler.tick(nowMs);
      const ctx = this.contextAt(nowMs);
      for (const obs of this.observers) await obs.check(ctx);
    } finally {
      unsub();
    }
    await this.flushLedger();
    return collected;
  }

  /** Espera a que todas las escrituras pendientes en el ledger terminen. */
  async flushLedger(): Promise<void> {
    await this.ledgerTail;
  }

  private contextAt(nowMs: number): BuddyContext {
    return {
      now: () => nowMs,
      emit: (partial) => {
        const event: BuddyEvent = {
          ...partial,
          id: `buddy-evt-${this.idCounter++}`,
          ts: new Date(nowMs).toISOString(),
        };
        this.bus.publish(event);
        if (event.suggestion) this.drafts.add(event.source, event.suggestion);
        if (this.ledger) {
          this.ledgerTail = this.ledgerTail.then(() => this.ledger!.record(event)).catch(() => undefined);
        }
        return event;
      },
    };
  }
}

// ── Mapeo de schedule legible → ScheduleSpec ────────────────────────────────────

import type { ScheduleSpec } from "./Scheduler";

const workflowIds = [
  "invoice_monitor",
  "monthly_close",
  "email_backlog",
  "security_whisperer",
  "memory_gardener",
];

function scheduleSpecFor(schedule: string): ScheduleSpec {
  if (schedule.startsWith("daily")) {
    const m = schedule.match(/(\d{1,2}):(\d{2})/);
    return { kind: "daily", hour: m ? Number(m[1]) : 8, minute: m ? Number(m[2]) : 0 };
  }
  if (schedule.startsWith("monthly")) return { kind: "monthly", day: 1, hour: 8 };
  if (schedule.startsWith("weekly")) return { kind: "weekly", weekday: 1, hour: 8 };
  if (schedule.startsWith("hourly")) return { kind: "hourly" };
  return { kind: "interval", ms: 3_600_000 };
}
