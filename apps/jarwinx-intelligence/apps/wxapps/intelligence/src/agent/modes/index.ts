// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Modos de agente (M3.1) — política por modo operativo.
 *
 * Cada modo define qué niveles de confianza/control puede ejercer el agente y
 * con qué autonomía. Las tools L1 de **solo lectura** (C0) están disponibles en
 * **todos** los modos, incluido `no_tools` (M3.3). El `Runtime`/`ReActLoop`
 * consultan estas políticas para acotar el set de tools y para que el `LiveCore`
 * autónomo nunca rebase su techo de control sin elevación humana (§0.4 / §0.3.2).
 *
 * Módulo puro: sin imports de valor de `@winx/*`.
 */

import type { AgentMode, CLevel, ToolDefinition } from "../tools/Tool";
import { isToolAvailableInMode } from "../tools/Tool";

export interface ModePolicy {
  mode: AgentMode;
  /** Etiqueta legible para la UI (selector de modo, M3.4). */
  label: string;
  description: string;
  /** Clave del prompt de sistema en `agent/prompts/{promptKey}-es.md`. */
  promptKey: AgentMode;
  /** Techo de control que el agente puede ejercer en este modo. */
  maxCLevel: CLevel;
  /** Permite tools de escritura controlada (L2). */
  allowsWrite: boolean;
  /** Permite tools irreversibles (L3) — siempre con gate humano. */
  allowsIrreversible: boolean;
  /** El `LiveCore` autónomo puede operar en este modo sin intervención. */
  autonomous: boolean;
}

const C_ORDER: Record<CLevel, number> = { C0: 0, C1: 1, C2: 2, C3: 3 };

/** Política de cada modo (§0.4). */
export const MODE_POLICIES: Readonly<Record<AgentMode, ModePolicy>> = {
  no_tools: {
    mode: "no_tools",
    label: "Solo conversación",
    description:
      "Conversación pura. Sin acciones salvo lectura C0 (consultas locales sin efectos).",
    promptKey: "no_tools",
    maxCLevel: "C0",
    allowsWrite: false,
    allowsIrreversible: false,
    autonomous: true,
  },
  explore: {
    mode: "explore",
    label: "Exploración",
    description: "Lectura e inspección del sistema y de los datos (C0). Sin escrituras.",
    promptKey: "explore",
    maxCLevel: "C0",
    allowsWrite: false,
    allowsIrreversible: false,
    autonomous: true,
  },
  agent: {
    mode: "agent",
    label: "Asistente",
    description:
      "Asistente completo: puede actuar con tu confirmación, incluyendo acciones C2/C3.",
    promptKey: "agent",
    maxCLevel: "C3",
    allowsWrite: true,
    allowsIrreversible: true,
    autonomous: false,
  },
  task_planner: {
    mode: "task_planner",
    label: "Planificador",
    description: "Construye planes de tareas leyendo el contexto (C0). No ejecuta acciones.",
    promptKey: "task_planner",
    maxCLevel: "C0",
    allowsWrite: false,
    allowsIrreversible: false,
    autonomous: true,
  },
  task_agent: {
    mode: "task_agent",
    label: "Ejecutor de tareas",
    description:
      "Ejecuta un plan aprobado de forma autónoma, con gate humano en acciones irreversibles.",
    promptKey: "task_agent",
    maxCLevel: "C3",
    allowsWrite: true,
    allowsIrreversible: true,
    autonomous: false,
  },
};

/** Devuelve la política de un modo. */
export function policyForMode(mode: AgentMode): ModePolicy {
  return MODE_POLICIES[mode];
}

/** Todos los modos en orden de presentación. */
export function availableModes(): ModePolicy[] {
  return [
    MODE_POLICIES.no_tools,
    MODE_POLICIES.explore,
    MODE_POLICIES.agent,
    MODE_POLICIES.task_planner,
    MODE_POLICIES.task_agent,
  ];
}

/** Indica si el control `cLevel` está permitido por la política del modo. */
export function cLevelAllowedInMode(cLevel: CLevel, mode: AgentMode): boolean {
  return C_ORDER[cLevel] <= C_ORDER[MODE_POLICIES[mode].maxCLevel];
}

/**
 * Política de disponibilidad de una tool en un modo: combina la declaración de
 * `tool.modes` con el techo de control y los permisos de escritura del modo.
 * Las tools L1 de lectura (C0) pasan en todos los modos (M3.3).
 */
export function isToolAllowedInMode(tool: ToolDefinition, mode: AgentMode): boolean {
  const policy = MODE_POLICIES[mode];
  // Lectura C0 disponible siempre (incluido no_tools).
  if (tool.cLevel === "C0" && tool.trust === "L1") return true;
  if (!isToolAvailableInMode(tool, mode)) return false;
  if (!cLevelAllowedInMode(tool.cLevel, mode)) return false;
  if (tool.trust === "L2" && !policy.allowsWrite) return false;
  if (tool.trust === "L3" && !policy.allowsIrreversible) return false;
  return true;
}

/** Filtra una lista de tools por la política del modo (uso en `ToolRegistry`). */
export function filterToolsByMode(tools: ToolDefinition[], mode: AgentMode): ToolDefinition[] {
  return tools.filter((t) => isToolAllowedInMode(t, mode));
}
