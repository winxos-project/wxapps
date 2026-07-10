// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { LlmClientError, type LlmClient, type LlmCompletionOptions } from "./LlmClient";

/**
 * Estructura de respuesta del endpoint OpenAI-compatible /v1/chat/completions.
 * Compatible con Ollama, llama.cpp server y jarwinx-models.
 */
interface OaiChatResponse {
  choices: Array<{
    message: { content: string };
    finish_reason: string;
  }>;
}

/** Chunk SSE del endpoint de streaming. */
interface OaiStreamChunk {
  choices: Array<{
    delta: { content?: string };
    finish_reason: string | null;
  }>;
}

/**
 * Cliente HTTP para el servidor de modelos JarWinX (API OpenAI-compatible).
 *
 * Endpoint de producción por defecto: http://127.0.0.1:11434/v1
 * (compatible con Ollama, llama.cpp, vLLM y jarwinx-models-daemon).
 *
 * Configuración:
 *   JARWINX_MODELS_URL  — URL base del servidor (sin barra final)
 *   JARWINX_MODEL_ID    — nombre del modelo a usar (default: qwen2.5:7b-instruct-q4_K_M)
 */
export class JarWinXLlmClient implements LlmClient {
  readonly modelId: string;
  private readonly baseUrl: string;

  constructor(baseUrl: string, modelId?: string) {
    // Sanitizar la URL de entrada — solo permitir localhost o IPs privadas
    const url = new URL(baseUrl);
    const isPrivate =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname.startsWith("192.168.") ||
      url.hostname.startsWith("10.") ||
      url.hostname.startsWith("172.");
    if (!isPrivate) {
      throw new LlmClientError(
        `URL de LLM rechazada: "${url.hostname}" no es una dirección local/privada. ` +
          "Intelligence no permite conectar con servidores LLM externos para proteger la privacidad."
      );
    }
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.modelId = modelId ?? "qwen2.5:7b-instruct-q4_K_M";
  }

  /**
   * POST a /v1/chat/completions con REINTENTO ante 503 "modelo cargando".
   *
   * El runtime winx-models hace bind-first: :11434 escucha de inmediato y responde
   * 503 mientras winx-llama-server carga el GGUF (típico 10–20 s la 1ª vez). Antes,
   * el cliente trataba ese 503 como error terminal → el chat fallaba justo al abrir.
   * Ahora esperamos a que el modelo esté listo (hasta ~40 s) antes de rendirnos.
   */
  private async _postChat(body: unknown, signal?: AbortSignal): Promise<Response> {
    const MAX_LOADING_MS = 40_000;
    const DELAY_MS = 2500;
    const deadline = Date.now() + MAX_LOADING_MS;
    for (;;) {
      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") throw err;
        throw new LlmClientError(
          `No se pudo conectar al servidor LLM en ${this.baseUrl}. ¿Está el servicio winx-models activo?`,
          err
        );
      }
      // 503 = modelo aún cargando (bind-first). Reintenta hasta el deadline.
      if (response.status === 503 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, DELAY_MS));
        continue;
      }
      if (response.status === 503) {
        throw new LlmClientError(
          "El modelo no terminó de cargar a tiempo (winx-models). Puede faltar memoria; " +
            "reintenta en unos segundos o elige un modelo más pequeño (winx-models default)."
        );
      }
      return response;
    }
  }

  async complete(options: LlmCompletionOptions): Promise<string> {
    const body = {
      model: this.modelId,
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
      stream: false,
    };

    const response = await this._postChat(body);

    if (!response.ok) {
      throw new LlmClientError(
        `Error HTTP ${response.status} desde el servidor LLM: ${await response.text()}`
      );
    }

    const data = (await response.json()) as OaiChatResponse;
    const content = data.choices[0]?.message.content;
    if (!content) throw new LlmClientError("El servidor LLM devolvió una respuesta vacía.");
    return content;
  }

  /** Health-check asíncrono: GET /api/version con timeout 2 s (M8). */
  async healthCheck(): Promise<{ ok: boolean; reason?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(`${this.baseUrl}/api/version`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        return { ok: false, reason: `HTTP ${res.status} desde ${this.baseUrl}/api/version` };
      }
      return { ok: true };
    } catch (err) {
      clearTimeout(timer);
      const isTimeout = (err as Error).name === "AbortError";
      const reason = isTimeout
        ? `timeout (2 s) — ${this.baseUrl} no respondió`
        : `conexión rechazada — ${(err as Error).message}`;
      return { ok: false, reason };
    }
  }

  async *stream(options: LlmCompletionOptions & { signal?: AbortSignal }): AsyncIterable<string> {
    const body = {
      model: this.modelId,
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
      stream: true,
    };

    // AbortController con presupuesto amplio (90 s): cubre la carga del modelo
    // (bind-first: 503 con reintentos hasta ~40 s) MÁS la generación. Antes eran
    // 30 s y el arranque en frío del GGUF ya los agotaba.
    const localController = new AbortController();
    const timeoutId = setTimeout(() => localController.abort(), 90_000);
    const signal = options.signal
      ? AbortSignal.any([options.signal, localController.signal])
      : localController.signal;

    let response: Response;
    try {
      // _postChat reintenta ante 503 "modelo cargando" hasta que esté listo.
      response = await this._postChat(body, signal);
    } catch (err) {
      clearTimeout(timeoutId);
      if ((err as Error).name === "AbortError") {
        throw new LlmClientError("LLM stream cancelado (timeout 90 s o señal de aborto).");
      }
      throw err instanceof LlmClientError
        ? err
        : new LlmClientError(`No se pudo conectar al servidor LLM en ${this.baseUrl}.`, err);
    }

    if (!response.ok || !response.body) {
      clearTimeout(timeoutId);
      throw new LlmClientError(`Error HTTP ${response.status} desde el servidor LLM.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") return;
          try {
            const chunk = JSON.parse(payload) as OaiStreamChunk;
            const token = chunk.choices[0]?.delta?.content;
            if (token) yield token;
          } catch {
            // línea SSE malformada — ignorar
          }
        }
      }
    } finally {
      clearTimeout(timeoutId);
      reader.releaseLock();
    }
  }
}
