// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Interfaz unificada para cualquier backend LLM compatible con Intelligence.
 * La implementación concreta se selecciona en tiempo de ejecución según el entorno.
 */

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmCompletionOptions {
  messages: LlmMessage[];
  /** Temperatura de muestreo (0 = determinista, 1 = creativo). Default: 0.3 */
  temperature?: number;
  /** Máximo de tokens a generar. Default: 1024 */
  maxTokens?: number;
}

/**
 * Cliente LLM. Las dos operaciones principales son:
 * - `complete`: genera el texto completo de una sola vez.
 * - `stream`: emite tokens de forma incremental (para UI responsiva).
 */
export interface LlmClient {
  /** Devuelve el texto completo generado por el modelo. */
  complete(options: LlmCompletionOptions): Promise<string>;
  /** Emite tokens uno a uno a medida que el modelo los genera. */
  stream(options: LlmCompletionOptions): AsyncIterable<string>;
  /** Nombre/versión del modelo activo (para mostrar en la UI). */
  readonly modelId: string;
}

/** Error del cliente LLM (timeout, modelo no disponible, etc.). */
export class LlmClientError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "LlmClientError";
  }
}
