// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * TaskStore — Kanban empresarial de tareas del agente (M5.4).
 *
 * Tipos de tarea especializados para flujos de negocio habituales:
 *   InvoiceReview, ContractRenewal, ReportGeneration, ClientFollowUp, EmailApproval.
 *
 * La integración M4→M5 crea tareas InvoiceReview cuando document.extract
 * detecta facturas con vencimiento próximo.
 *
 * Persistencia: MemoryStore en desarrollo; FsBackend vía L1 en producción.
 */

// ── Tipos públicos ─────────────────────────────────────────────────────────────

/** Estados del ciclo de vida de una tarea. */
export type TaskState =
  | "planning"
  | "active"
  | "paused"
  | "completed"
  | "abandoned";

/**
 * Tipos de tarea empresarial.
 *
 * | Tipo               | Cuándo se crea                                       |
 * | ------------------ | ---------------------------------------------------- |
 * | generic            | Cualquier subtarea libre                             |
 * | InvoiceReview      | Factura con vencimiento próximo detectada por M4     |
 * | ContractRenewal    | Contrato a punto de expirar detectado en BusinessStore |
 * | ReportGeneration   | Planificador solicita informe periódico              |
 * | ClientFollowUp     | CRM detecta cliente sin actividad reciente           |
 * | EmailApproval      | Borrador de email listo para revisión humana         |
 */
export type TaskType =
  | "generic"
  | "InvoiceReview"
  | "ContractRenewal"
  | "ReportGeneration"
  | "ClientFollowUp"
  | "EmailApproval";

export interface Task {
  id: string;
  type: TaskType;
  title: string;
  description?: string;
  state: TaskState;
  /** Quién es responsable de avanzar la tarea. */
  assignee: "agent" | "user" | "unassigned";
  /** Fecha límite (ISO 8601). */
  dueAt?: string;
  /** ID de un registro relacionado en el BusinessStore. */
  relatedRecordId?: string;
  /** Colección del registro relacionado ("invoices", "contracts", …). */
  relatedCollection?: string;
  createdAt: string;
  updatedAt: string;
  /** Solo presente cuando state === "completed". */
  completedAt?: string;
}

export interface TaskFilter {
  state?: TaskState;
  type?: TaskType;
  assignee?: "agent" | "user" | "unassigned";
}

// ── TaskStore ──────────────────────────────────────────────────────────────────

/**
 * TaskStore — CRUD de tareas con soporte de filtros y transiciones de estado.
 *
 * Implementación en memoria (tests + dev). Sustituir `MemoryStore` por
 * `FsStore` para persistencia vía AKI L1 en producción.
 */
export class TaskStore {
  private readonly tasks = new Map<string, Task>();
  private idCounter = 1;

  // ── Escritura ────────────────────────────────────────────────────────────────

  /**
   * Crea una nueva tarea. Los campos `id`, `createdAt` y `updatedAt`
   * se generan automáticamente.
   */
  async create(
    partial: Omit<Task, "id" | "createdAt" | "updatedAt">
  ): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      ...partial,
      id: `task-${this.idCounter++}`,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return { ...task };
  }

  /**
   * Actualiza campos parciales de una tarea existente.
   * No permite cambiar `id` ni `createdAt`.
   */
  async update(
    id: string,
    patch: Partial<Omit<Task, "id" | "createdAt">>
  ): Promise<Task> {
    const existing = this.tasks.get(id);
    if (!existing) throw new Error(`Task not found: ${id}`);
    const updated: Task = {
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(id, updated);
    return { ...updated };
  }

  /**
   * Transiciona el estado de una tarea.
   * Si el nuevo estado es "completed", registra `completedAt`.
   */
  async move(id: string, state: TaskState): Promise<Task> {
    const patch: Partial<Task> = { state };
    if (state === "completed") {
      patch.completedAt = new Date().toISOString();
    } else {
      // Limpiar completedAt si se re-abre la tarea
      patch.completedAt = undefined;
    }
    return this.update(id, patch);
  }

  /**
   * Elimina una tarea permanentemente.
   */
  async delete(id: string): Promise<void> {
    this.tasks.delete(id);
  }

  // ── Lectura ──────────────────────────────────────────────────────────────────

  /** Obtiene una tarea por id. */
  async get(id: string): Promise<Task | null> {
    const t = this.tasks.get(id);
    return t !== undefined ? { ...t } : null;
  }

  /**
   * Lista tareas con filtros opcionales.
   * Todos los filtros se aplican en AND.
   */
  async list(filter?: TaskFilter): Promise<Task[]> {
    let results = Array.from(this.tasks.values());

    if (filter?.state !== undefined) {
      const s = filter.state;
      results = results.filter((t) => t.state === s);
    }
    if (filter?.type !== undefined) {
      const ty = filter.type;
      results = results.filter((t) => t.type === ty);
    }
    if (filter?.assignee !== undefined) {
      const a = filter.assignee;
      results = results.filter((t) => t.assignee === a);
    }

    return results.map((t) => ({ ...t }));
  }

  /** Número de tareas en el store. */
  get size(): number {
    return this.tasks.size;
  }
}
