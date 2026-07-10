// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * subagent.spawn — Tool L1/C1 para lanzar subagentes desde el ReActLoop.
 *
 * Disponible en modos task_planner y task_agent.
 * No requiere confirmación (C1: cambio reversible de bajo impacto).
 */

import type { ToolDefinition } from "../Tool";
import type {
  SubagentRunner,
  SubagentConfig,
  SubagentRole,
} from "../../runtime/SubagentRunner";
import { ROLE_PRESETS } from "../../runtime/SubagentRunner";

export interface SubagentSpawnDeps {
  runner: SubagentRunner;
}

const VALID_ROLES: SubagentRole[] = [
  "DataAnalyst",
  "DocumentProcessor",
  "Communicator",
  "TaskPlanner",
  "custom",
];

export function createSubagentSpawnTool(
  deps: SubagentSpawnDeps
): ToolDefinition {
  return {
    id: "subagent.spawn",
    trust: "L1",
    cLevel: "C1",
    requiresConfirmation: false,
    modes: ["task_planner", "task_agent"],
    description:
      "Lanza uno o varios subagentes para manejar subtareas empresariales en paralelo. " +
      "Roles: DataAnalyst, DocumentProcessor, Communicator, TaskPlanner, custom.",
    schema: {
      type: "object",
      properties: {
        agents: {
          type: "array",
          description:
            "Lista de subagentes. Cada elemento: { role: DataAnalyst|DocumentProcessor|Communicator|TaskPlanner|custom, prompt: string, tools_allowed?: string[] }",
        },
      },
      required: ["agents"],
    },
    run: async (args: Record<string, unknown>) => {
      const agentDefs = args["agents"] as Array<{
        role: SubagentRole;
        prompt: string;
        tools_allowed?: string[];
      }>;

      const configs: SubagentConfig[] = agentDefs.map((a) => {
        const preset = ROLE_PRESETS[a.role];
        return {
          role: a.role,
          mode: preset.mode,
          prompt: a.prompt,
          tools_allowed: [
            ...preset.tools_allowed,
            ...(a.tools_allowed ?? []),
          ],
          parallel: true,
        };
      });

      const results = await deps.runner.spawnParallel(configs);

      return results.map((r) => ({
        subagentId: r.subagentId,
        role: r.role,
        completed: r.completed,
        result: r.result,
        error: r.error,
        toolCallsCount: r.toolCallsCount,
        durationMs: r.durationMs,
      }));
    },
  };
}
