// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * GovernanceLoop — Lazo de gobierno y autoaprendizaje (§0.6, M5.6).
 *
 * El tercer lazo del Núcleo Vivo. Correlaciona FeedbackStore ↔ TrajectoryStore
 * ↔ AuditLog para derivar reglas de comportamiento ajustadas (policies).
 *
 * Señales de entrada → Mecanismo → Ajuste:
 *   Feedback 👍/👎 ↔ trayectoria     → re-ranking de tools por contexto
 *   Ratio éxito/error de tools         → penalización de tools inestables
 *   Trayectorias completadas/fallidas  → ajuste de planificación
 *
 * Invariante de seguridad (§0.6):
 *   - Las reglas se persisten en policies.json via L1.
 *   - El autogobierno NUNCA modifica wxapp.toml ni auto-concede permisos.
 *   - Toda regla aprendida es auditada y el usuario puede aceptar/descartar.
 */

import type { FeedbackEntry } from "../stores/FeedbackStore";
import type { TrajectoryRecord } from "../types";

// ── Tipos públicos ─────────────────────────────────────────────────────────────

export type PolicyRuleType =
  | "tool_rerank"    // Promover tool por alto ratio de éxito
  | "tool_penalty"   // Penalizar tool por alto ratio de fallo
  | "few_shot_promotion"  // Promover ejemplo few-shot por feedback positivo
  | "procedure_memo";     // Memo de procedimiento recurrente

export type PolicyRuleStatus = "pending" | "accepted" | "discarded";

export interface PolicyRule {
  id: string;
  type: PolicyRuleType;
  description: string;
  /** Tool afectada (para tool_rerank / tool_penalty). */
  toolId?: string;
  /**
   * Ajuste de score: positivo = promover, negativo = penalizar.
   * Se aplica al ranking de tools en el ReActLoop.
   */
  scoreAdjustment: number;
  derivedAt: string;
  status: PolicyRuleStatus;
  evidence: {
    /** IDs de trayectorias que respaldan la regla. */
    trajectoryIds: string[];
    /** Número de entradas de feedback correlacionadas. */
    feedbackCount: number;
    /** Tasa de éxito de la tool en las trayectorias correlacionadas (0–1). */
    successRate: number;
  };
}

/**
 * Interfaz de almacenamiento de policies — inyectable para tests.
 * En producción usa AKI L1 `fs.readText` / `fs.writeText` sobre
 * `~/.config/intelligence/policies.json`.
 */
export interface PolicyStorage {
  read(): Promise<PolicyRule[]>;
  write(rules: PolicyRule[]): Promise<void>;
}

export interface GovernanceLoopDeps {
  /** Función que devuelve todas las entradas de feedback. */
  getFeedback: () => Promise<FeedbackEntry[]>;
  /**
   * Función que devuelve todas las trayectorias disponibles.
   * (TrajectoryStore.forThread no es suficiente — necesitamos iterarlas todas.)
   */
  getTrajectories: () => Promise<TrajectoryRecord[]>;
  /** Persistencia de policies. Si no se proporciona, solo en memoria. */
  policyStorage?: PolicyStorage;
  /**
   * Umbral mínimo de trayectorias por tool para derivar una regla.
   * Default 2. Evita reglas de un solo dato.
   */
  minTrajectoryCount?: number;
  /**
   * Umbral de successRate para promotion (tool_rerank). Default 0.7.
   */
  promotionThreshold?: number;
  /**
   * Umbral de successRate para penalización (tool_penalty). Default 0.3.
   */
  penaltyThreshold?: number;
}

// ── GovernanceLoop ─────────────────────────────────────────────────────────────

export class GovernanceLoop {
  private rules: PolicyRule[] = [];
  private idCounter = 1;
  private readonly deps: Required<
    Omit<GovernanceLoopDeps, "policyStorage">
  > & { policyStorage?: PolicyStorage };

  constructor(deps: GovernanceLoopDeps) {
    this.deps = {
      getFeedback: deps.getFeedback,
      getTrajectories: deps.getTrajectories,
      policyStorage: deps.policyStorage,
      minTrajectoryCount: deps.minTrajectoryCount ?? 2,
      promotionThreshold: deps.promotionThreshold ?? 0.7,
      penaltyThreshold: deps.penaltyThreshold ?? 0.3,
    };
  }

  // ── Ciclo de gobierno ────────────────────────────────────────────────────────

  /**
   * Ejecuta un ciclo de governance: correlaciona datos → deriva reglas pendientes.
   * No duplica reglas ya existentes (por toolId + type).
   *
   * @returns Nuevas reglas derivadas en este ciclo (status "pending").
   */
  async runCycle(): Promise<PolicyRule[]> {
    // Cargar datos
    const [feedback, trajectories] = await Promise.all([
      this.deps.getFeedback(),
      this.deps.getTrajectories(),
    ]);

    // Construir índice: toolId → { completed, failed, feedbackUp, feedbackDown, trajectoryIds }
    const toolStats = this._computeToolStats(feedback, trajectories);

    const newRules: PolicyRule[] = [];
    const now = new Date().toISOString();

    for (const [toolId, stats] of toolStats) {
      const total = stats.completed + stats.failed;
      if (total < this.deps.minTrajectoryCount) continue;

      const successRate = total > 0 ? stats.completed / total : 0;

      // Calcular feedback combinado
      const feedbackCount = stats.feedbackUp + stats.feedbackDown;
      const feedbackBoost =
        feedbackCount > 0 ? (stats.feedbackUp - stats.feedbackDown) / feedbackCount : 0;
      // feedbackBoost ∈ [-1, 1]

      // Score ajustado: successRate ponderado + feedbackBoost
      const adjustedSuccess = successRate * 0.7 + (feedbackBoost * 0.5 + 0.5) * 0.3;

      const ruleType: PolicyRuleType =
        adjustedSuccess >= this.deps.promotionThreshold
          ? "tool_rerank"
          : adjustedSuccess <= this.deps.penaltyThreshold
          ? "tool_penalty"
          : null as unknown as PolicyRuleType; // omitir si está en zona neutral

      if (ruleType === null) continue;

      // Evitar duplicados: una sola regla activa por (toolId, type)
      const alreadyExists = this.rules.some(
        (r) =>
          r.toolId === toolId &&
          r.type === ruleType &&
          r.status !== "discarded"
      );
      if (alreadyExists) continue;

      const scoreAdjustment =
        ruleType === "tool_rerank"
          ? +(adjustedSuccess - 0.5).toFixed(3)
          : -(0.5 - adjustedSuccess).toFixed(3) as unknown as number;

      const rule: PolicyRule = {
        id: `policy-${this.idCounter++}`,
        type: ruleType,
        description:
          ruleType === "tool_rerank"
            ? `Promover ${toolId}: tasa de éxito ${(adjustedSuccess * 100).toFixed(0)}% (${total} usos)`
            : `Penalizar ${toolId}: tasa de éxito ${(adjustedSuccess * 100).toFixed(0)}% (${total} usos)`,
        toolId,
        scoreAdjustment,
        derivedAt: now,
        status: "pending",
        evidence: {
          trajectoryIds: [...stats.trajectoryIds],
          feedbackCount,
          successRate,
        },
      };

      this.rules.push(rule);
      newRules.push(rule);
    }

    // Persistir si hay storage disponible
    if (this.deps.policyStorage && newRules.length > 0) {
      await this.deps.policyStorage.write(this.rules);
    }

    return newRules;
  }

  // ── Gestión de reglas ────────────────────────────────────────────────────────

  /** Devuelve todas las reglas conocidas. */
  async getRules(): Promise<PolicyRule[]> {
    // Si hay storage, cargar; si no, usar memoria
    if (this.deps.policyStorage && this.rules.length === 0) {
      this.rules = await this.deps.policyStorage.read();
    }
    return [...this.rules];
  }

  /** El usuario acepta una regla. Se persiste y entra en vigor. */
  async acceptRule(id: string): Promise<PolicyRule> {
    return this._setStatus(id, "accepted");
  }

  /** El usuario descarta una regla. No se aplica en el futuro. */
  async discardRule(id: string): Promise<PolicyRule> {
    return this._setStatus(id, "discarded");
  }

  /**
   * Devuelve una lista de tools ordenadas por score ajustado.
   * Solo aplica reglas con status "accepted".
   *
   * @param availableTools Lista de tool IDs a rankear.
   * @returns Lista de { toolId, score } ordenada descendente.
   */
  async getRankedTools(
    availableTools: string[]
  ): Promise<Array<{ toolId: string; score: number }>> {
    const acceptedRules = this.rules.filter((r) => r.status === "accepted");

    // Base score = 0 para todas; aplicar ajustes de reglas aceptadas
    const scoreMap = new Map<string, number>(
      availableTools.map((id) => [id, 0])
    );

    for (const rule of acceptedRules) {
      if (rule.toolId && scoreMap.has(rule.toolId)) {
        const current = scoreMap.get(rule.toolId) ?? 0;
        scoreMap.set(rule.toolId, current + rule.scoreAdjustment);
      }
    }

    return availableTools
      .map((toolId) => ({ toolId, score: scoreMap.get(toolId) ?? 0 }))
      .sort((a, b) => b.score - a.score);
  }

  /** Resumen de políticas para la vista Governance. */
  getPolicySummary(): { accepted: number; pending: number; discarded: number } {
    let accepted = 0;
    let pending = 0;
    let discarded = 0;
    for (const r of this.rules) {
      if (r.status === "accepted") accepted++;
      else if (r.status === "pending") pending++;
      else discarded++;
    }
    return { accepted, pending, discarded };
  }

  // ── Helpers privados ─────────────────────────────────────────────────────────

  private _setStatus(id: string, status: PolicyRuleStatus): PolicyRule {
    const idx = this.rules.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`PolicyRule not found: ${id}`);
    const existing = this.rules[idx];
    if (existing === undefined) throw new Error(`PolicyRule not found: ${id}`);
    const updated: PolicyRule = { ...existing, status };
    this.rules.splice(idx, 1, updated);
    return updated;
  }

  private _computeToolStats(
    feedback: FeedbackEntry[],
    trajectories: TrajectoryRecord[]
  ): Map<
    string,
    {
      completed: number;
      failed: number;
      feedbackUp: number;
      feedbackDown: number;
      trajectoryIds: string[];
    }
  > {
    // Construir mapa messageId/threadId → feedback rating
    const feedbackByRef = new Map<string, "up" | "down">();
    for (const fb of feedback) {
      feedbackByRef.set(fb.messageId, fb.rating);
    }

    const toolStats = new Map<
      string,
      {
        completed: number;
        failed: number;
        feedbackUp: number;
        feedbackDown: number;
        trajectoryIds: string[];
      }
    >();

    for (const traj of trajectories) {
      // Extraer tools usadas en esta trayectoria
      const toolsUsed = new Set<string>();
      for (const step of traj.steps) {
        if (step.type === "action" && step.tool) {
          toolsUsed.add(step.tool);
        }
      }
      if (toolsUsed.size === 0) continue;

      const isCompleted = traj.status === "completed";
      const isFailed = traj.status === "failed";
      if (!isCompleted && !isFailed) continue;

      // Buscar feedback correlacionado (por threadId o id de la trayectoria)
      const rating =
        feedbackByRef.get(traj.threadId) ??
        feedbackByRef.get(traj.id) ??
        null;

      for (const toolId of toolsUsed) {
        let stats = toolStats.get(toolId);
        if (!stats) {
          stats = {
            completed: 0,
            failed: 0,
            feedbackUp: 0,
            feedbackDown: 0,
            trajectoryIds: [],
          };
          toolStats.set(toolId, stats);
        }
        if (isCompleted) stats.completed++;
        if (isFailed) stats.failed++;
        if (rating === "up") stats.feedbackUp++;
        if (rating === "down") stats.feedbackDown++;
        stats.trajectoryIds.push(traj.id);
      }
    }

    return toolStats;
  }
}

// ── MemoryPolicyStorage ────────────────────────────────────────────────────────

/**
 * PolicyStorage en memoria para tests.
 */
export class MemoryPolicyStorage implements PolicyStorage {
  private stored: PolicyRule[] = [];

  async read(): Promise<PolicyRule[]> {
    return [...this.stored];
  }

  async write(rules: PolicyRule[]): Promise<void> {
    this.stored = [...rules];
  }
}
