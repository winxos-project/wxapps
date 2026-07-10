// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Scheduler (M8.1) — planificador determinista para los workflows del Buddy.
 *
 * No usa `setInterval` real: se avanza con `tick(nowMs)`, lo que lo hace 100%
 * testeable (se simula el paso del tiempo). Cada job calcula su próximo disparo a
 * partir de un `ScheduleSpec`. Los cálculos de calendario usan UTC para
 * determinismo.
 */

export type ScheduleSpec =
  | { kind: "interval"; ms: number }
  | { kind: "hourly" }
  | { kind: "daily"; hour: number; minute?: number }
  | { kind: "weekly"; weekday: number; hour?: number } // 0=domingo
  | { kind: "monthly"; day: number; hour?: number };

export interface ScheduledJob {
  id: string;
  spec: ScheduleSpec;
  run(nowMs: number): Promise<void>;
}

const HOUR_MS = 3_600_000;

/** Calcula el próximo instante de disparo (ms epoch) estrictamente > nowMs. */
export function computeNextRun(spec: ScheduleSpec, nowMs: number): number {
  switch (spec.kind) {
    case "interval":
      return nowMs + spec.ms;
    case "hourly":
      return nowMs + HOUR_MS;
    case "daily": {
      const d = new Date(nowMs);
      const next = Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate(),
        spec.hour,
        spec.minute ?? 0,
        0,
        0,
      );
      return next > nowMs ? next : next + 24 * HOUR_MS;
    }
    case "weekly": {
      const d = new Date(nowMs);
      const hour = spec.hour ?? 0;
      let candidate = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, 0, 0, 0);
      const dayDiff = (spec.weekday - d.getUTCDay() + 7) % 7;
      candidate += dayDiff * 24 * HOUR_MS;
      return candidate > nowMs ? candidate : candidate + 7 * 24 * HOUR_MS;
    }
    case "monthly": {
      const d = new Date(nowMs);
      const hour = spec.hour ?? 0;
      let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), spec.day, hour, 0, 0, 0);
      if (next <= nowMs) {
        next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, spec.day, hour, 0, 0, 0);
      }
      return next;
    }
  }
}

export class Scheduler {
  private jobs = new Map<string, { job: ScheduledJob; nextRunMs: number }>();
  /** Número de disparos ocurridos (observabilidad/tests). */
  public fireCount = 0;

  /** Registra un job; su próximo disparo se calcula desde `nowMs`. */
  register(job: ScheduledJob, nowMs: number): void {
    this.jobs.set(job.id, { job, nextRunMs: computeNextRun(job.spec, nowMs) });
  }

  unregister(id: string): void {
    this.jobs.delete(id);
  }

  get size(): number {
    return this.jobs.size;
  }

  /** Próximo disparo de un job (para tests). */
  nextRunOf(id: string): number | undefined {
    return this.jobs.get(id)?.nextRunMs;
  }

  /**
   * Avanza el reloj hasta `nowMs` y ejecuta todos los jobs vencidos. Si un job
   * tiene varios disparos vencidos (interval), se ejecuta una sola vez y se
   * reprograma desde `nowMs` (no acumula backlog).
   */
  async tick(nowMs: number): Promise<string[]> {
    const fired: string[] = [];
    for (const [id, entry] of this.jobs) {
      if (nowMs >= entry.nextRunMs) {
        await entry.job.run(nowMs);
        this.fireCount += 1;
        fired.push(id);
        entry.nextRunMs = computeNextRun(entry.job.spec, nowMs);
      }
    }
    return fired;
  }
}
