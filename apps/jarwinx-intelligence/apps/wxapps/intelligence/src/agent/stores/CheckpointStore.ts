// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * CheckpointStore — Snapshots de workspace reversibles (M5.2).
 *
 * Permite al usuario revisar y restaurar cualquier estado anterior del
 * workspace del agente. Los checkpoints se crean:
 *   - Manualmente: usuario pulsa "Guardar checkpoint".
 *   - Automáticamente: antes de cualquier tool destructiva (C3) si
 *     `auto_checkpoint_on_destructive` está activo en policies.json.
 *
 * Un Checkpoint captura un mapa path→contenido. En producción, los contenidos
 * se leen via AKI L1 fs.readText; aquí se inyectan directamente para tests.
 */

// ── Tipos públicos ─────────────────────────────────────────────────────────────

export interface Checkpoint {
  id: string;
  label: string;
  /**
   * Snapshot de archivos del workspace: path → contenido (texto o base64).
   * Inmutable tras la creación.
   */
  readonly snapshotFiles: Readonly<Record<string, string>>;
  createdAt: string;
  /** Tool que disparó la creación automática (undefined si fue manual). */
  triggerTool?: string;
}

/**
 * Diferencia entre un checkpoint y el estado actual del workspace.
 */
export interface CheckpointDiff {
  checkpointId: string;
  /** Archivos presentes en el estado actual pero NO en el checkpoint. */
  added: string[];
  /** Archivos presentes en ambos pero con contenido diferente. */
  modified: string[];
  /** Archivos en el checkpoint pero ausentes en el estado actual. */
  removed: string[];
}

// ── CheckpointStore ────────────────────────────────────────────────────────────

/**
 * CheckpointStore — CRUD de checkpoints + diff de workspaces.
 *
 * Los checkpoints son inmutables una vez creados; solo se pueden listar,
 * consultar, comparar y eliminar.
 */
export class CheckpointStore {
  private readonly checkpoints = new Map<string, Checkpoint>();
  private idCounter = 1;

  // ── Escritura ────────────────────────────────────────────────────────────────

  /**
   * Crea un checkpoint con el snapshot del workspace actual.
   *
   * @param label       Etiqueta legible (ej: "Antes de envío masivo").
   * @param files       Mapa path→contenido del workspace a capturar.
   * @param triggerTool ID de la tool que activó el checkpoint (auto) o undefined (manual).
   */
  async create(
    label: string,
    files: Record<string, string>,
    triggerTool?: string
  ): Promise<Checkpoint> {
    const cp: Checkpoint = {
      id: `cp-${this.idCounter++}`,
      label,
      // Snapshot inmutable: copiar shallow para evitar mutación externa
      snapshotFiles: Object.freeze({ ...files }),
      createdAt: new Date().toISOString(),
      triggerTool,
    };
    this.checkpoints.set(cp.id, cp);
    return cp;
  }

  /**
   * Elimina un checkpoint por id.
   * No lanza si no existe (idempotente).
   */
  async delete(id: string): Promise<void> {
    this.checkpoints.delete(id);
  }

  // ── Lectura ──────────────────────────────────────────────────────────────────

  /** Obtiene un checkpoint por id. */
  async get(id: string): Promise<Checkpoint | null> {
    return this.checkpoints.get(id) ?? null;
  }

  /**
   * Lista todos los checkpoints ordenados por `createdAt` ascendente.
   */
  async list(): Promise<Checkpoint[]> {
    return Array.from(this.checkpoints.values()).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
  }

  // ── Diff ─────────────────────────────────────────────────────────────────────

  /**
   * Compara un checkpoint con el estado actual del workspace.
   *
   * @param id           ID del checkpoint de referencia.
   * @param currentFiles Estado actual del workspace (path→contenido).
   * @returns            Diff con archivos añadidos, modificados y eliminados.
   * @throws             Error si el checkpoint no existe.
   */
  diff(id: string, currentFiles: Record<string, string>): CheckpointDiff {
    const cp = this.checkpoints.get(id);
    if (!cp) throw new Error(`Checkpoint not found: ${id}`);

    const snap = cp.snapshotFiles;
    const snapKeys = new Set(Object.keys(snap));
    const currKeys = new Set(Object.keys(currentFiles));

    const added: string[] = [];
    const modified: string[] = [];
    const removed: string[] = [];

    for (const k of currKeys) {
      if (!snapKeys.has(k)) {
        added.push(k);
      } else if (currentFiles[k] !== snap[k]) {
        modified.push(k);
      }
    }
    for (const k of snapKeys) {
      if (!currKeys.has(k)) {
        removed.push(k);
      }
    }

    return { checkpointId: id, added, modified, removed };
  }

  /** Número de checkpoints almacenados. */
  get size(): number {
    return this.checkpoints.size;
  }
}
