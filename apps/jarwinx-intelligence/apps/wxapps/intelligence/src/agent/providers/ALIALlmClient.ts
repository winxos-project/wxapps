// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * ALIALlmClient — proveedor LLM en castellano (ADR-0042, aceptado §8.3
 * 2026-06-11). Modelos open-weight de ALIA (alia.gob.es / BSC) servidos en
 * GGUF por el endpoint OpenAI-compatible local (Ollama / llama.cpp server).
 *
 * Privacidad (ADR-0003): SOLO endpoints locales; este cliente rechaza en
 * construcción cualquier URL que no sea loopback. Sin telemetría.
 *
 * Asignación por hardware (tabla del ROADMAP §6.4):
 *   CPU-only          → ALIA-7B-Q4
 *   GPU ≥ 4 GB VRAM   → ALIA-40B-Q4
 *   NPU               → ALIA-3B-Q8
 */

import type { LlmClient, LlmCompletionOptions } from "./LlmClient";
import { JarWinXLlmClient } from "./JarWinXLlmClient";
import type { Accelerator, HardwareProfile } from "./model-selection";

/** Catálogo ALIA publicado en GGUF (ids del servidor OpenAI-compatible). */
export interface AliaModel {
  modelId: string;
  label: string;
  parametersB: number;
  quantization: string;
  reason: string;
}

export const ALIA_40B_Q4: AliaModel = {
  modelId: "alia-40b-instruct-q4_k_m",
  label: "ALIA 40B (principal)",
  parametersB: 40,
  quantization: "Q4_K_M",
  reason: "GPU con VRAM suficiente: máxima calidad en castellano.",
};

export const ALIA_7B_Q8: AliaModel = {
  modelId: "alia-7b-instruct-q8_0",
  label: "ALIA 7B (rápido)",
  parametersB: 7,
  quantization: "Q8_0",
  reason: "Equilibrio calidad/latencia en CPU con RAM holgada.",
};

export const ALIA_7B_Q4: AliaModel = {
  modelId: "alia-7b-instruct-q4_k_m",
  label: "ALIA 7B (CPU)",
  parametersB: 7,
  quantization: "Q4_K_M",
  reason: "CPU-only: cuantización agresiva para evitar OOM.",
};

export const ALIA_3B_Q8: AliaModel = {
  modelId: "alia-3b-instruct-q8_0",
  label: "ALIA 3B (NPU)",
  parametersB: 3,
  quantization: "Q8_0",
  reason: "NPU detectada: modelo compacto best-effort (ADR-0015).",
};

/**
 * Selector puro de modelo ALIA por perfil de hardware (testeable sin HW).
 * Sigue la tabla del ROADMAP §6.4; heurística conservadora como ADR-0046.
 */
export function selectAliaModel(profile: HardwareProfile): AliaModel {
  if (profile.accelerator === "npu") return ALIA_3B_Q8;
  if (profile.accelerator === "gpu" && profile.vramGB >= 4) return ALIA_40B_Q4;
  if (profile.ramGB >= 16) return ALIA_7B_Q8;
  return ALIA_7B_Q4;
}

/** Perfil por defecto cuando la detección AKI no está disponible. */
export const DEFAULT_PROFILE: HardwareProfile = {
  ramGB: 8,
  accelerator: "none" as Accelerator,
  vramGB: 0,
};

/** Preámbulo de sistema en castellano que ALIA espera para mejor calidad. */
export const ALIA_SYSTEM_PREAMBLE =
  "Eres JarWinX, el asistente de WinX OS. Responde siempre en castellano " +
  "claro y conciso. Si el usuario escribe en otra lengua cooficial " +
  "(catalán, euskera, gallego), responde en esa lengua.";

function assertLoopback(url: string): void {
  const u = new URL(url);
  const host = u.hostname;
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]") {
    throw new Error(
      `ALIALlmClient: solo endpoints locales (ADR-0003); rechazado: ${host}`,
    );
  }
}

export class ALIALlmClient implements LlmClient {
  private readonly inner: JarWinXLlmClient;
  readonly model: AliaModel;
  readonly modelId: string;

  /**
   * @param baseUrl  Endpoint OpenAI-compatible LOCAL (default Ollama).
   * @param profile  Perfil HW para elegir modelo (default conservador).
   * @param modelId  Override explícito del modelo (Settings avanzado).
   */
  constructor(
    baseUrl: string = "http://127.0.0.1:11434",
    profile: HardwareProfile = DEFAULT_PROFILE,
    modelId?: string,
  ) {
    assertLoopback(baseUrl);
    this.model = modelId
      ? { ...selectAliaModel(profile), modelId, reason: "override de usuario" }
      : selectAliaModel(profile);
    this.modelId = this.model.modelId;
    this.inner = new JarWinXLlmClient(baseUrl, this.model.modelId);
  }

  /** Antepone el preámbulo castellano si el caller no trae system prompt. */
  private withPreamble(options: LlmCompletionOptions): LlmCompletionOptions {
    const hasSystem = options.messages.some((m) => m.role === "system");
    if (hasSystem) return options;
    return {
      ...options,
      messages: [{ role: "system", content: ALIA_SYSTEM_PREAMBLE }, ...options.messages],
    };
  }

  complete(options: LlmCompletionOptions): Promise<string> {
    return this.inner.complete(this.withPreamble(options));
  }

  stream(options: LlmCompletionOptions): AsyncIterable<string> {
    return this.inner.stream(this.withPreamble(options));
  }

  healthCheck(): ReturnType<JarWinXLlmClient["healthCheck"]> {
    return this.inner.healthCheck();
  }
}
