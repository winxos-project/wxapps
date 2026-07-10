// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Selección automática de modelo IA por perfil de hardware (ADR-0046, R2).
 *
 * En equipos modestos (<16 GB RAM o sin acelerador) se usa Phi-4-mini-es (3.8B)
 * por defecto; con GPU/NPU y memoria suficiente se permite un modelo 7-8B. La
 * heurística es **conservadora** para evitar OOM. La detección de hardware real
 * se delega a AKI (ADR-0045); aquí vive la tabla de perfiles + el selector puro,
 * que es testeable sin hardware.
 */

/** Tipo de acelerador de inferencia disponible en el equipo. */
export type Accelerator = "none" | "gpu" | "npu";

/** Perfil de hardware mínimo necesario para elegir modelo. */
export interface HardwareProfile {
  /** RAM total del sistema en GiB. */
  ramGB: number;
  /** Acelerador de cómputo disponible. */
  accelerator: Accelerator;
  /** VRAM dedicada del acelerador en GiB (0 si no aplica). */
  vramGB: number;
}

/** Recomendación de modelo para un perfil de hardware. */
export interface ModelRecommendation {
  /** Identificador del modelo para el servidor OpenAI-compatible. */
  modelId: string;
  /** Etiqueta legible para UI. */
  label: string;
  /** Tamaño aproximado en miles de millones de parámetros. */
  parametersB: number;
  /** Por qué se eligió (para logs / UI de Settings). */
  reason: string;
}

// Los modelos por defecto son los HORNEADOS en la ISO (catálogo winx-models,
// Apache-2.0). Antes esto recomendaba "phi4-mini-es" (REQUISITO-0 aspiracional que
// nunca se produjo) y "qwen2.5:7b" (no se envía) → el chat mostraba un modelo
// inexistente y no cambiable. La selección real la hace winx-models (RAM-consciente).

/** Modelo ligero por defecto: cabe en equipos modestos (2 GB) sin OOM. */
export const LIGHT_MODEL: ModelRecommendation = {
  modelId: "qwen2.5:0.5b",
  label: "Qwen2.5 0.5B (Q4)",
  parametersB: 0.5,
  reason: "Hardware modesto (2 GB): prioriza estabilidad y arranque rápido.",
};

/** Modelo mayor: con más memoria (4 GB+). Lo selecciona winx-models según la RAM. */
export const LARGE_MODEL: ModelRecommendation = {
  modelId: "qwen2.5:1.5b",
  label: "Qwen2.5 1.5B (Q4)",
  parametersB: 1.5,
  reason: "Memoria suficiente (4 GB+): mayor coherencia y mejor español.",
};

/** Umbrales de la heurística (conservadores). */
export const SELECTION_THRESHOLDS = {
  /** RAM mínima para considerar un modelo 7-8B. */
  minRamGB: 16,
  /** VRAM mínima en GPU para descargar el modelo grande. */
  minVramGB: 6,
} as const;

/**
 * Elige el modelo por defecto para un perfil de hardware dado.
 *
 * Regla (conservadora, ADR-0046):
 *  - NPU con ≥16 GB RAM           → modelo grande (la NPU descarga el cómputo).
 *  - GPU con ≥16 GB RAM y ≥6 GB VRAM → modelo grande.
 *  - En cualquier otro caso       → modelo ligero (Phi-4-mini-es).
 *
 * @param hw Perfil de hardware detectado.
 * @returns Recomendación de modelo.
 */
export function selectDefaultModel(hw: HardwareProfile): ModelRecommendation {
  const hasRam = hw.ramGB >= SELECTION_THRESHOLDS.minRamGB;
  if (hasRam && hw.accelerator === "npu") {
    return LARGE_MODEL;
  }
  if (hasRam && hw.accelerator === "gpu" && hw.vramGB >= SELECTION_THRESHOLDS.minVramGB) {
    return LARGE_MODEL;
  }
  return LIGHT_MODEL;
}

/**
 * Construye un perfil de hardware a partir de pistas de entorno, con un
 * fallback **conservador** (equipo modesto) cuando no hay datos. Permite forzar
 * el perfil en CI/tests sin depender de una sonda AKI real.
 *
 * Variables reconocidas (todas opcionales):
 *   WINX_HW_RAM_GB   — entero, RAM total en GiB.
 *   WINX_HW_ACCEL    — "none" | "gpu" | "npu".
 *   WINX_HW_VRAM_GB  — entero, VRAM en GiB.
 */
export function hardwareProfileFromEnv(
  env: Record<string, string | undefined> = typeof process !== "undefined"
    ? (process.env as Record<string, string | undefined>)
    : {},
): HardwareProfile {
  const ramGB = Number.parseInt(env["WINX_HW_RAM_GB"] ?? "", 10);
  const vramGB = Number.parseInt(env["WINX_HW_VRAM_GB"] ?? "", 10);
  const accelRaw = env["WINX_HW_ACCEL"];
  const accelerator: Accelerator =
    accelRaw === "gpu" || accelRaw === "npu" ? accelRaw : "none";
  return {
    // Fallback conservador: asume equipo modesto si no hay dato.
    ramGB: Number.isFinite(ramGB) && ramGB > 0 ? ramGB : 8,
    accelerator,
    vramGB: Number.isFinite(vramGB) && vramGB > 0 ? vramGB : 0,
  };
}

/**
 * Resuelve el `modelId` por defecto: respeta un override explícito si existe;
 * si no, lo deriva del perfil de hardware (ADR-0046). El override persistente de
 * usuario (UI de Settings/JarWinX Shell) se mapea a `JARWINX_MODEL_ID`.
 *
 * @param env Entorno (para override y pistas de HW).
 * @returns `modelId` a usar por el cliente LLM.
 */
export function resolveDefaultModelId(
  env: Record<string, string | undefined> = typeof process !== "undefined"
    ? (process.env as Record<string, string | undefined>)
    : {},
): string {
  const override = env["JARWINX_MODEL_ID"];
  if (override && override.trim().length > 0) {
    return override.trim();
  }
  return selectDefaultModel(hardwareProfileFromEnv(env)).modelId;
}
