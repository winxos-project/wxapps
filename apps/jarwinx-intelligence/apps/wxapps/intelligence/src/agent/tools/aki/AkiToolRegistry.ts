// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `AkiToolRegistry` — adaptador que convierte las herramientas del kernel AKI
 * (nivel de confianza **L1**) en {@link ToolDefinition}s y las registra en un
 * {@link ToolRegistry} (M1.1).
 *
 * El cliente AKI se **inyecta** (no se importa como valor), de modo que el
 * módulo es testeable sin `node_modules` y sin red: basta con pasar un doble de
 * `AkiBridge`. Solo se importan tipos de `@winx/aki`.
 *
 * Mapeo de seguridad por herramienta:
 * - `trust` siempre `L1` (kernel pre-aprobado), salvo `dynamic.*` → `L3`.
 * - `cLevel` se deriva del impacto de la operación (ver {@link akiControlLevel}).
 * - `requiresConfirmation` se deriva del `cLevel` (ver {@link confirmationForControl}).
 * - `modes` se derivan del `cLevel` (lectura C0 en todos los modos; escritura
 *   C1+ solo en modos que actúan).
 */

import type { AkiBridge, AkiToolId, AkiToolMeta } from "@winx/aki";
import type { ToolRegistry } from "../ToolRegistry";
import type {
  AgentMode,
  CLevel,
  ConfirmationPolicy,
  ToolDefinition,
  ToolTrust,
} from "../Tool";

/**
 * Nivel de control C0–C3 asociado a cada herramienta AKI conocida del catálogo
 * v1. Las herramientas no listadas se clasifican por heurística en
 * {@link akiControlLevel}.
 */
const AKI_CONTROL_MAP: Record<string, CLevel> = {
  // C0 — observación / solo lectura.
  "fs.read": "C0",
  "fs.list": "C0",
  "process.list": "C0",
  "settings.read": "C0",
  "pkg.list": "C0",
  "clipboard.read": "C0",
  // C0 — AIML: consulta determinista, solo lectura.
  "jarwinx.aiml_match": "C0",
  // C1 — cambios reversibles de bajo impacto.
  "fs.write": "C1",
  "notifications.send": "C1",
  "clipboard.write": "C1",
  // C2 — cambios de estado reversibles.
  "fs.move_file": "C2",
  "settings.write": "C2",
  "pkg.install": "C2",
  // C3 — acciones irreversibles o críticas.
  "fs.delete_file": "C3",
  "process.kill": "C3",
  "pkg.remove": "C3",
};

/** Verbos de operación considerados de solo lectura (heurística C0). */
const READ_VERBS = ["read", "list", "get", "stat", "watch", "info"];

/**
 * Deriva el nivel de control de una herramienta AKI. Usa el mapa explícito y,
 * para herramientas no catalogadas (incluidas las dinámicas), aplica una
 * heurística conservadora basada en el verbo de la operación.
 */
export function akiControlLevel(id: AkiToolId): CLevel {
  const known = AKI_CONTROL_MAP[id];
  if (known) return known;

  const op = String(id).split(".")[1] ?? "";
  if (READ_VERBS.some((verb) => op.startsWith(verb))) return "C0";

  // Por defecto, conservador: trata cualquier operación desconocida como un
  // cambio de estado reversible que conviene confirmar (C2).
  return "C2";
}

/** Deriva la política de confirmación a partir del nivel de control. */
export function confirmationForControl(cLevel: CLevel): ConfirmationPolicy {
  switch (cLevel) {
    case "C0":
    case "C1":
      return false;
    case "C2":
      return "first_time";
    case "C3":
      return "always";
  }
}

/** Deriva los modos del agente en los que una herramienta está disponible. */
export function modesForControl(cLevel: CLevel): readonly AgentMode[] {
  if (cLevel === "C0") {
    // Lectura/observación: disponible en todos los modos, incluido no_tools.
    return ["no_tools", "explore", "agent", "task_planner", "task_agent"];
  }
  // Acciones que mutan estado: solo en modos que ejecutan.
  return ["agent", "task_agent"];
}

/**
 * Construye una {@link ToolDefinition} a partir de los metadatos de una
 * herramienta AKI y del cliente que la ejecutará.
 */
export function toolFromAkiMeta(meta: AkiToolMeta, aki: AkiBridge): ToolDefinition {
  const cLevel = akiControlLevel(meta.id);
  const trust: ToolTrust = meta.dynamic ? "L3" : "L1";
  return {
    id: meta.id,
    description: meta.description,
    trust,
    cLevel,
    requiresConfirmation: confirmationForControl(cLevel),
    modes: modesForControl(cLevel),
    schema: meta.schema,
    run: (args) => aki.invoke(meta.id, args),
  };
}

/**
 * Puebla un {@link ToolRegistry} con todas las herramientas que expone el
 * cliente AKI (`aki.listTools()`). Reemplaza las entradas existentes con el
 * mismo `id`. Devuelve el número de herramientas registradas.
 *
 * Si `declaredIds` se proporciona (lista `aki = [...]` del wxapp.toml),
 * ejecuta la validación cruzada y emite advertencias en consola por:
 *   - Herramientas declaradas en el manifiesto que el AKI no proporciona.
 *   - Herramientas que el AKI proporciona pero no están en el manifiesto
 *     (riesgo de acceso no declarado).
 */
export async function populateAkiTools(
  registry: ToolRegistry,
  aki: AkiBridge,
  declaredIds?: string[]
): Promise<number> {
  const metas = await aki.listTools();
  const defs = metas.map((meta) => toolFromAkiMeta(meta, aki));
  registry.upsertAll(defs);

  if (declaredIds) {
    validateAkiManifest(declaredIds, metas);
  }

  return defs.length;
}

/** Result of cross-validating wxapp.toml `aki` list against AKI runtime. */
export interface AkiManifestValidation {
  /** Tools in the manifest that AKI does not expose (version mismatch / renamed). */
  missing: string[];
  /** Tools AKI exposes that are absent from the manifest (undeclared access). */
  undeclared: string[];
}

/**
 * Compara la lista `aki` del wxapp.toml con los metadatos reales del AKI.
 * Emite advertencias en consola y devuelve el resultado para los tests.
 */
export function validateAkiManifest(
  declaredIds: string[],
  akiMetas: AkiToolMeta[]
): AkiManifestValidation {
  const available = new Set(akiMetas.map((m) => String(m.id)));
  const declared = new Set(declaredIds);

  const missing = declaredIds.filter((id) => !available.has(id));
  const undeclared = [...available].filter((id) => !declared.has(id));

  for (const id of missing) {
    console.warn(
      `[AkiToolRegistry] wxapp.toml declara "${id}" pero el AKI no lo expone. ` +
        "Posible cambio de nombre o versión incompatible."
    );
  }
  for (const id of undeclared) {
    console.warn(
      `[AkiToolRegistry] AKI expone "${id}" pero no está declarado en wxapp.toml. ` +
        "Actualiza el manifiesto para seguir el principio de mínimo privilegio."
    );
  }

  return { missing, undeclared };
}
