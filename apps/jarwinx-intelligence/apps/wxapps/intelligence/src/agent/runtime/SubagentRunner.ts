// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * SubagentRunner — Infraestructura de subagentes del Núcleo Vivo (M5.1).
 *
 * Un subagente es un Runtime con herencia de bridge AKI y set de tools acotado.
 * En producción, cada subagente corre en su propio Web Worker; en test/dev se
 * usa un executor inyectable. El runner NO impone el mecanismo de aislamiento —
 * eso es responsabilidad del SubagentExecutor concreto.
 *
 * Roles empresariales predefinidos (§M5.5–M5.8):
 *   DataAnalyst, DocumentProcessor, Communicator, TaskPlanner
 */

import type { AgentMode } from "../tools/Tool";

// ── Tipos públicos ─────────────────────────────────────────────────────────────

export type SubagentRole =
  | "DataAnalyst"
  | "DocumentProcessor"
  | "Communicator"
  | "TaskPlanner"
  | "custom";

export interface SubagentConfig {
  /** Identificador único del subagente. Se genera si no se proporciona. */
  subagentId?: string;
  /** Rol empresarial predefinido. */
  role: SubagentRole;
  /** Modo de agente para este subagente. */
  mode: AgentMode;
  /** Prompt / objetivo de la subtarea. */
  prompt: string;
  /** IDs de tools que este subagente puede invocar (subconjunto del registry). */
  tools_allowed: string[];
  /** Si true, puede correr concurrentemente con otros subagentes. */
  parallel?: boolean;
  /** Timeout en ms. Default 30 000. */
  timeoutMs?: number;
}

export interface SubagentResult {
  subagentId: string;
  role: SubagentRole;
  mode: AgentMode;
  completed: boolean;
  result?: string;
  error?: string;
  toolCallsCount: number;
  durationMs: number;
}

/**
 * Interfaz de ejecución — inyectable para tests o producción (Web Worker).
 */
export interface SubagentExecutor {
  run(config: SubagentConfig): Promise<SubagentResult>;
}

// ── Presets de roles ───────────────────────────────────────────────────────────

/** Tools y modo predefinidos para cada rol empresarial (§M5.5–M5.8). */
export const ROLE_PRESETS: Readonly<
  Record<SubagentRole, Pick<SubagentConfig, "mode" | "tools_allowed">>
> = {
  DataAnalyst: {
    mode: "agent",
    tools_allowed: [
      "business.query",
      "search.business",
      "report.generate",
      "vec.search",
    ],
  },
  DocumentProcessor: {
    mode: "task_agent",
    tools_allowed: ["document.extract", "vec.index", "business.write"],
  },
  Communicator: {
    mode: "agent",
    tools_allowed: ["email.draft", "email.send", "calendar.list"],
  },
  TaskPlanner: {
    mode: "task_planner",
    tools_allowed: [
      "task.create",
      "task.move",
      "task.complete",
      "business.query",
    ],
  },
  custom: {
    mode: "agent",
    tools_allowed: [],
  },
};

// ── SubagentRunner ─────────────────────────────────────────────────────────────

/**
 * SubagentRunner — Spawnea y coordina subagentes.
 *
 * Uso básico:
 *   const runner = new SubagentRunner(executor);
 *   const result = await runner.spawn(SubagentRunner.fromRole("DataAnalyst", "Analiza facturas de abril"));
 *   const results = await runner.spawnParallel([config1, config2]);
 */
export class SubagentRunner {
  private readonly executor: SubagentExecutor;
  private idCounter = 1;

  constructor(executor: SubagentExecutor) {
    this.executor = executor;
  }

  /** Lanza un único subagente. */
  async spawn(config: SubagentConfig): Promise<SubagentResult> {
    const resolved = this._resolve(config);
    return this.executor.run(resolved);
  }

  /**
   * Lanza varios subagentes en paralelo (Promise.all).
   * Si un subagente falla, el resto continúa; el error se captura en result.error.
   */
  async spawnParallel(configs: SubagentConfig[]): Promise<SubagentResult[]> {
    const resolved = configs.map((c) => this._resolve(c));
    return Promise.all(
      resolved.map((c) =>
        this.executor.run(c).catch(
          (err: unknown): SubagentResult => ({
            subagentId: c.subagentId ?? "unknown",
            role: c.role,
            mode: c.mode,
            completed: false,
            error: err instanceof Error ? err.message : String(err),
            toolCallsCount: 0,
            durationMs: 0,
          })
        )
      )
    );
  }

  /** Construye un SubagentConfig desde un preset de rol con overrides. */
  static fromRole(
    role: SubagentRole,
    prompt: string,
    overrides: Partial<SubagentConfig> = {}
  ): SubagentConfig {
    const preset = ROLE_PRESETS[role];
    return {
      ...preset,
      role,
      prompt,
      ...overrides,
      tools_allowed: [
        ...preset.tools_allowed,
        ...(overrides.tools_allowed ?? []),
      ],
    };
  }

  private _resolve(config: SubagentConfig): SubagentConfig {
    return {
      ...config,
      subagentId: config.subagentId ?? `subagent-${this.idCounter++}`,
    };
  }
}

// ── MockSubagentExecutor ───────────────────────────────────────────────────────

/**
 * Executor mock para tests. Registra llamadas y devuelve respuestas configurables.
 */
export class MockSubagentExecutor implements SubagentExecutor {
  private responses = new Map<SubagentRole, Partial<SubagentResult>>();
  private defaultResult: Partial<SubagentResult> = {};
  public readonly calls: SubagentConfig[] = [];

  setDefault(result: Partial<SubagentResult>): void {
    this.defaultResult = result;
  }

  setForRole(role: SubagentRole, result: Partial<SubagentResult>): void {
    this.responses.set(role, result);
  }

  async run(config: SubagentConfig): Promise<SubagentResult> {
    this.calls.push(config);
    const override = this.responses.get(config.role) ?? this.defaultResult;
    return {
      subagentId: config.subagentId ?? `mock-${config.role}`,
      role: config.role,
      mode: config.mode,
      completed: override.completed ?? true,
      result: override.result ?? `Mock result from ${config.role}`,
      error: override.error,
      toolCallsCount: override.toolCallsCount ?? 1,
      durationMs: override.durationMs ?? 10,
    };
  }
}
