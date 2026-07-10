// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * idle_learner.ts — Aprendizaje en reposo (ADR-0092 §2.7).
 *
 * Trabajador que amplía el conocimiento de JarWinX EN MOMENTOS DE INACTIVIDAD,
 * sin interferir con la conversación: reindexa por lotes el WINXOS SDK/docs en
 * el RAG y revisa los candidatos de targeting. Cede ante actividad del usuario
 * (markActivity) o del sistema (isBusy) y trabaja en unidades acotadas.
 *
 * Es determinista para test: `tick()` hace una unidad de trabajo y el reloj se
 * inyecta. `start()` añade el bucle por temporizador en producción (opt-in).
 */

export interface IdleIndexer {
  indexBatch(limit: number): { scanned: number; updated: number; chunks: number; done: boolean };
}

export interface IdleTargeting {
  candidates(opts?: { limit?: number; minCount?: number }): Array<{ norm: string; count: number }>;
}

export interface IdleLearnerDeps {
  indexer?: IdleIndexer | null;
  targeting?: IdleTargeting | null;
  /** true → hay actividad del sistema (build, alta carga): ceder. */
  isBusy?: () => boolean;
  now?: () => number;
  onProgress?: (ev: IdleTickResult) => void;
  /** Tarea extra en reposo (p.ej. redactar un borrador). Acotada, se await-ea. */
  idleTask?: () => Promise<void> | void;
}

export interface IdleLearnerOptions {
  /** Inactividad mínima antes de trabajar (ms). Default 60 s. */
  idleAfterMs?: number;
  /** Ficheros reindexados por tick. Default 20. */
  batchFiles?: number;
}

export type IdleReason =
  | "busy" | "not-idle" | "indexed" | "scanned" | "idle-complete" | "disabled";

export interface IdleTickResult {
  worked: boolean;
  reason: IdleReason;
  updated?: number;
  chunks?: number;
  done?: boolean;
  pendingCandidates?: number;
}

export class IdleLearner {
  private readonly indexer: IdleIndexer | null;
  private readonly targeting: IdleTargeting | null;
  private readonly isBusy: (() => boolean) | undefined;
  private readonly now: () => number;
  private readonly onProgress: ((ev: IdleTickResult) => void) | undefined;
  private readonly idleTask: (() => Promise<void> | void) | undefined;
  private taskRunning = false;
  private readonly idleAfterMs: number;
  private readonly batchFiles: number;

  private lastActivity: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTick: IdleTickResult = { worked: false, reason: "idle-complete" };

  constructor(deps: IdleLearnerDeps = {}, opts: IdleLearnerOptions = {}) {
    this.indexer = deps.indexer ?? null;
    this.targeting = deps.targeting ?? null;
    this.isBusy = deps.isBusy;
    this.now = deps.now ?? (() => Date.now());
    this.onProgress = deps.onProgress;
    this.idleTask = deps.idleTask;
    this.idleAfterMs = opts.idleAfterMs ?? 60_000;
    this.batchFiles = opts.batchFiles ?? 20;
    this.lastActivity = this.now();
  }

  /** Señala actividad (llamar en cada turno) → pausa el trabajo en reposo. */
  markActivity(): void {
    this.lastActivity = this.now();
  }

  /** ¿Estamos en reposo (sin actividad reciente ni sistema ocupado)? */
  isIdle(): boolean {
    if (this.isBusy && this.isBusy()) return false;
    return this.now() - this.lastActivity >= this.idleAfterMs;
  }

  /**
   * tick — Hace una unidad de trabajo si procede. No bloquea: una pasada de
   * indexBatch acotada. Devuelve qué hizo (y lo notifica por onProgress).
   */
  tick(): IdleTickResult {
    let res: IdleTickResult;
    if (this.isBusy && this.isBusy()) {
      res = { worked: false, reason: "busy" };
    } else if (this.now() - this.lastActivity < this.idleAfterMs) {
      res = { worked: false, reason: "not-idle" };
    } else if (this.indexer) {
      const r = this.indexer.indexBatch(this.batchFiles);
      if (r.scanned > 0) {
        res = {
          worked: true,
          reason: r.updated > 0 ? "indexed" : "scanned",
          updated: r.updated,
          chunks: r.chunks,
          done: r.done,
          pendingCandidates: this._pending(),
        };
      } else {
        res = { worked: false, reason: "idle-complete", pendingCandidates: this._pending() };
      }
    } else {
      res = { worked: false, reason: "disabled" };
    }
    this.lastTick = res;
    if (res.worked) this.onProgress?.(res);
    return res;
  }

  /** Arranca el bucle por temporizador (producción). Devuelve un stopper. */
  start(intervalMs = 15_000): { stop(): void } {
    this.stop();
    this.timer = setInterval(() => {
      void this._cycle();
    }, intervalMs);
    if (typeof this.timer === "object" && this.timer && "unref" in this.timer) {
      (this.timer as { unref?: () => void }).unref?.();
    }
    return { stop: () => this.stop() };
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  /** Un ciclo del bucle: indexa una unidad y, si procede, lanza la tarea idle. */
  private async _cycle(): Promise<void> {
    try {
      const r = this.tick();
      // Cuando el índice está al día (idle-complete) y seguimos en reposo, una
      // unidad de aprendizaje extra (p.ej. redactar un borrador), no reentrante.
      if (this.idleTask && !this.taskRunning && r.reason === "idle-complete" && this.isIdle()) {
        this.taskRunning = true;
        try { await this.idleTask(); } finally { this.taskRunning = false; }
      }
    } catch { /* nunca propaga */ }
  }

  status(): { idle: boolean; lastReason: IdleReason; pendingCandidates: number } {
    return { idle: this.isIdle(), lastReason: this.lastTick.reason, pendingCandidates: this._pending() };
  }

  private _pending(): number {
    return this.targeting ? this.targeting.candidates({ limit: 1000 }).length : 0;
  }
}
