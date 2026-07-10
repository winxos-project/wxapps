// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `TrajectoryStore` — persistencia de trayectorias de razonamiento (M2.13).
 *
 * Una trayectoria registra el ciclo ReAct completo (pensamiento → acción →
 * observación → respuesta final) para un turno de conversación. Se usa para:
 *
 * - **Auditoría y trazabilidad**: el usuario puede revisar exactamente qué
 *   pasos siguió el agente.
 * - **Autoaprendizaje (M5)**: correlación feedback ↔ trayectoria para mejorar
 *   la elección de tools y el estilo de razonamiento.
 * - **Depuración**: diagnóstico de loops infinitos o invocaciones fallidas.
 *
 * El backend por defecto es `MemoryStore`; en producción se proporciona un
 * `FsStore` que persiste en `~/Documents/intelligence/trajectories/`.
 *
 * Módulo puro: sin imports de valor de `@winx/*`, testeable sin `node_modules`.
 */

import { MemoryStore, FsStore } from "./Store";
import type { Store, FsStoreOptions } from "./Store";
import type { TrajectoryRecord, TrajectoryStep } from "../types";

export type { TrajectoryRecord, TrajectoryStep };

// ── Opciones de construcción ──────────────────────────────────────────────────

export interface TrajectoryStoreOptions {
  /**
   * Backend de persistencia.
   * - `"memory"` (default): en memoria; adecuado para tests y desarrollo.
   * - `"fs"`: backend FS via AKI (requiere `aki`).
   */
  backend?: "memory" | "fs";
  /** Opciones del FsStore (requeridas si `backend === "fs"`). */
  fs?: Omit<FsStoreOptions, "extension">;
  /**
   * Número máximo de trayectorias a retener por hilo.
   * Las más antiguas se expulsan cuando se supera el límite.
   * Default: 50.
   */
  maxPerThread?: number;
  /** Reloj inyectable para timestamps deterministas (tests). */
  now?: () => number;
}

// ── TrajectoryStore ───────────────────────────────────────────────────────────

/**
 * Store de trayectorias de razonamiento del agente.
 *
 * Las trayectorias se indexan por `id` y se agrupan por `threadId` para
 * consultas eficientes (`forThread`).
 */
export class TrajectoryStore {
  private readonly store: Store<TrajectoryRecord>;
  private readonly maxPerThread: number;
  private readonly now: () => number;
  /** Índice inverso: threadId → [id…] en orden de creación. */
  private readonly threadIndex: Map<string, string[]> = new Map();

  constructor(opts: TrajectoryStoreOptions = {}) {
    this.maxPerThread = opts.maxPerThread ?? 50;
    this.now = opts.now ?? (() => Date.now());

    if (opts.backend === "fs" && opts.fs) {
      this.store = new FsStore<TrajectoryRecord>({
        ...opts.fs,
        extension: ".json",
      });
    } else {
      this.store = new MemoryStore<TrajectoryRecord>();
    }
  }

  // ── CRUD ────────────────────────────────────────────────────────────────────

  /** Persiste una trayectoria nueva o la actualiza si ya existe. */
  async save(record: TrajectoryRecord): Promise<void> {
    await this.store.set(record.id, record);
    this._indexThread(record.threadId, record.id);
    await this._enforceThreadLimit(record.threadId);
  }

  /** Recupera una trayectoria por id. */
  async get(id: string): Promise<TrajectoryRecord | null> {
    return this.store.get(id);
  }

  /** Elimina una trayectoria. */
  async delete(id: string): Promise<void> {
    const record = await this.store.get(id);
    if (record) {
      this._removeFromIndex(record.threadId, id);
    }
    await this.store.delete(id);
  }

  /** Lista todas las trayectorias de un hilo, ordenadas de más antigua a más nueva. */
  async forThread(threadId: string): Promise<TrajectoryRecord[]> {
    const ids = this.threadIndex.get(threadId) ?? [];
    const records: TrajectoryRecord[] = [];
    for (const id of ids) {
      const r = await this.store.get(id);
      if (r !== null) records.push(r);
    }
    return records;
  }

  /** Lista todas las trayectorias. */
  async list(): Promise<TrajectoryRecord[]> {
    return this.store.list();
  }

  // ── Builder API ─────────────────────────────────────────────────────────────

  /**
   * Crea un nuevo builder para construir una trayectoria incrementalmente
   * durante un ciclo ReAct.
   */
  createBuilder(opts: {
    threadId: string;
    userMessage: string;
    provider?: string;
  }): TrajectoryBuilder {
    const id = `traj-${opts.threadId}-${this.now()}`;
    const now = new Date(this.now()).toISOString();
    const initial: TrajectoryRecord = {
      id,
      threadId: opts.threadId,
      userMessage: opts.userMessage,
      steps: [],
      status: "running",
      durationMs: 0,
      provider: opts.provider,
      createdAt: now,
      updatedAt: now,
    };
    return new TrajectoryBuilder(initial, this, this.now);
  }

  // ── Índice de hilos ──────────────────────────────────────────────────────────

  private _indexThread(threadId: string, id: string): void {
    const ids = this.threadIndex.get(threadId) ?? [];
    if (!ids.includes(id)) ids.push(id);
    this.threadIndex.set(threadId, ids);
  }

  private _removeFromIndex(threadId: string, id: string): void {
    const ids = this.threadIndex.get(threadId) ?? [];
    this.threadIndex.set(threadId, ids.filter((x) => x !== id));
  }

  private async _enforceThreadLimit(threadId: string): Promise<void> {
    const ids = this.threadIndex.get(threadId) ?? [];
    if (ids.length <= this.maxPerThread) return;
    // Expulsar las más antiguas
    const toRemove = ids.slice(0, ids.length - this.maxPerThread);
    for (const id of toRemove) {
      await this.store.delete(id);
    }
    this.threadIndex.set(threadId, ids.slice(ids.length - this.maxPerThread));
  }
}

// ── TrajectoryBuilder ─────────────────────────────────────────────────────────

/**
 * Constructor incremental de una trayectoria durante un ciclo ReAct.
 * Se obtiene via `TrajectoryStore.createBuilder(…)`.
 *
 * @example
 * ```typescript
 * const builder = store.createBuilder({ threadId, userMessage });
 * builder.addThought("El usuario quiere listar facturas pendientes.");
 * builder.addAction("business.query", { collection: "invoices", filter: { status: "overdue" } });
 * builder.addObservation(result);
 * builder.addFinalAnswer("Tienes 3 facturas pendientes...");
 * await builder.complete("completed");
 * ```
 */
export class TrajectoryBuilder {
  private record: TrajectoryRecord;
  private readonly startMs: number;

  constructor(
    initial: TrajectoryRecord,
    private readonly storeRef: TrajectoryStore,
    private readonly now: () => number
  ) {
    this.record = { ...initial };
    this.startMs = now();
  }

  get id(): string {
    return this.record.id;
  }

  addThought(content: string): void {
    this._addStep({ type: "thought", content });
  }

  addAction(tool: string, args: Record<string, unknown>): void {
    this._addStep({ type: "action", content: `${tool}(${JSON.stringify(args)})`, tool, args });
  }

  addObservation(result: unknown): void {
    const content = typeof result === "string" ? result : JSON.stringify(result);
    this._addStep({ type: "observation", content, result });
  }

  addAimlMatch(text: string, score: number): void {
    this._addStep({
      type: "aiml_match",
      content: `[AIML score=${score.toFixed(2)}] ${text}`,
    });
  }

  addFinalAnswer(text: string): void {
    this.record.finalAnswer = text;
    this._addStep({ type: "final_answer", content: text });
  }

  setTokensUsed(n: number): void {
    this.record.tokensUsed = n;
  }

  /**
   * Finaliza la trayectoria, calcula la duración y la persiste en el store.
   */
  async complete(
    status: "completed" | "failed" | "aborted"
  ): Promise<TrajectoryRecord> {
    const now = this.now();
    this.record.status = status;
    this.record.durationMs = now - this.startMs;
    this.record.updatedAt = new Date(now).toISOString();
    await this.storeRef.save(this.record);
    return this.record;
  }

  /** Devuelve una copia inmutable del estado actual. */
  snapshot(): TrajectoryRecord {
    return { ...this.record, steps: [...this.record.steps] };
  }

  private _addStep(partial: Omit<TrajectoryStep, "timestamp">): void {
    const step: TrajectoryStep = { ...partial, timestamp: this.now() };
    this.record.steps = [...this.record.steps, step];
    this.record.updatedAt = new Date(this.now()).toISOString();
  }
}
