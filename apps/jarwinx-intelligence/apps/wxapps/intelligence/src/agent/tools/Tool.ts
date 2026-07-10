// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Contrato unificado de **herramienta** del agente Intelligence (M1.1).
 *
 * Una `ToolDefinition` describe cualquier capacidad invocable por el agente,
 * con independencia de su origen:
 *
 * - **L1** — herramientas AKI del kernel (pre-aprobadas, sin diálogo).
 * - **L2** — herramientas de MCP externos (aprobadas al añadir el servidor).
 * - **L3** — herramientas de MCP dinámicos generadas por el agente (gate humano
 *   antes de registrar).
 *
 * El nivel de confianza (`trust`) es ortogonal al **nivel de control** (`cLevel`,
 * C0–C3) que mide el impacto de la acción sobre el sistema. La combinación de
 * ambos, junto con `requiresConfirmation`, determina cuándo el `Runtime` debe
 * pedir confirmación al humano antes de ejecutar.
 *
 * Este módulo es solo-tipos + predicados puros: no importa valores de
 * `@winx/*`, de modo que es testeable sin `node_modules`.
 */

import type { CLevel } from "@winx/web-bridge";

// Reexportar el nivel de control como parte de la superficie pública del
// subsistema de herramientas, para que los consumidores no dependan
// directamente del SDK.
export type { CLevel };

/**
 * Nivel de confianza por origen de la herramienta (modelo de seguridad).
 *
 * - `L1` Kernel AKI: pre-aprobadas, nunca abren diálogo por origen.
 * - `L2` MCP externo: aprobadas al registrar el servidor.
 * - `L3` MCP dinámico: requieren gate humano antes de quedar registradas.
 */
export type ToolTrust = "L1" | "L2" | "L3";

/**
 * Modos operativos del agente (M3.1). Cada herramienta declara en qué modos
 * está disponible.
 *
 * - `no_tools`     Solo conversación; sin acciones (salvo lectura C0).
 * - `explore`      Exploración de solo lectura (C0).
 * - `agent`        Modo asistente completo (puede actuar con confirmación).
 * - `task_planner` Planificación de tareas (lectura para construir el plan).
 * - `task_agent`   Ejecución autónoma de un plan aprobado.
 */
export type AgentMode =
  | "no_tools"
  | "explore"
  | "agent"
  | "task_planner"
  | "task_agent";

/** Conjunto de todos los modos válidos (para validación/iteración). */
export const AGENT_MODES: readonly AgentMode[] = [
  "no_tools",
  "explore",
  "agent",
  "task_planner",
  "task_agent",
] as const;

/**
 * Política de confirmación humana antes de ejecutar una herramienta.
 *
 * - `false`        Nunca pide confirmación (acciones C0/C1 de confianza L1).
 * - `"first_time"` Pide confirmación la primera vez en la sesión, luego recuerda.
 * - `"always"`     Pide confirmación en cada invocación (acciones C3 críticas).
 */
export type ConfirmationPolicy = false | "first_time" | "always";

/**
 * Esquema JSON simplificado para describir los argumentos de una herramienta.
 * Compatible estructuralmente con el `JsonSchema` de `@winx/aki`.
 */
export interface ToolSchema {
  type: "object";
  properties: Record<string, { type: string; description?: string }>;
  required?: string[];
}

/**
 * Definición unificada de una herramienta invocable por el agente.
 */
export interface ToolDefinition {
  /** Identificador único (e.g. `"fs.read"`, `"dynamic.parse_csv"`). */
  id: string;
  /** Descripción legible que se inyecta en el prompt del LLM. */
  description: string;
  /** Nivel de confianza por origen. */
  trust: ToolTrust;
  /** Nivel de control (impacto sobre el sistema). */
  cLevel: CLevel;
  /** Política de confirmación humana. */
  requiresConfirmation: ConfirmationPolicy;
  /** Modos del agente en los que la herramienta está disponible. */
  modes: readonly AgentMode[];
  /** Esquema de argumentos. */
  schema: ToolSchema;
  /** Ejecuta la herramienta con los argumentos dados. */
  run: (args: Record<string, unknown>) => Promise<unknown>;
}

/** Indica si una herramienta está disponible en el modo indicado. */
export function isToolAvailableInMode(
  tool: ToolDefinition,
  mode: AgentMode
): boolean {
  return tool.modes.includes(mode);
}

/**
 * Determina si una invocación concreta requiere confirmación del humano,
 * teniendo en cuenta si la herramienta ya fue confirmada antes en la sesión.
 *
 * @param tool Definición de la herramienta.
 * @param alreadyConfirmed Si el humano ya aprobó esta herramienta en la sesión.
 */
export function needsConfirmation(
  tool: ToolDefinition,
  alreadyConfirmed: boolean
): boolean {
  switch (tool.requiresConfirmation) {
    case false:
      return false;
    case "always":
      return true;
    case "first_time":
      return !alreadyConfirmed;
  }
}
