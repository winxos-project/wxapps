// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * `Phi4EsProvider` — cliente LLM para Phi-4-mini-es (M1.10).
 *
 * Phi-4 usa un formato de function calling nativo distinto al ReAct textual:
 *
 *   <|tool_call|>{"name":"fs.read","arguments":{"path":"~/x.txt"}}<|/tool_call|>
 *
 * Este provider:
 * 1. Se apoya en `JarWinXLlmClient` como transporte HTTP OpenAI-compatible.
 * 2. Añade la detección del bloque `<|tool_call|>` durante el streaming y
 *    convierte el resultado al formato `Action/Action Input` que espera
 *    `ReActLoop`, sin romper la compatibilidad con otros providers.
 * 3. Declara las capacidades del modelo para que `ProviderRegistry` pueda
 *    seleccionar el provider adecuado según el rol (M1.14).
 *
 * Ref: ROADMAP-INTELLIGENCE.md M1.10–M1.17
 */

import { JarWinXLlmClient } from "./JarWinXLlmClient";
import type { LlmClient, LlmCompletionOptions } from "./LlmClient";

// ── Tipos de capacidades ─────────────────────────────────────────────────────

export interface ProviderCapabilities {
  name: string;
  contextWindow: number;
  functionCalling: "native" | "text" | "none";
  spanish: boolean;
  vision: boolean;
  audio: boolean;
}

// ── Parser de bloques <|tool_call|> ──────────────────────────────────────────

export interface ParsedToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Extrae el primer bloque `<|tool_call|>…<|/tool_call|>` de un texto.
 * Devuelve `null` si no se encuentra o el JSON interior está malformado.
 */
export function parsePhi4ToolCall(text: string): ParsedToolCall | null {
  const match = text.match(/<\|tool_call\|>([\s\S]*?)<\|\/tool_call\|>/);
  if (!match) return null;
  try {
    const parsed = JSON.parse((match[1] ?? "{}").trim()) as Record<string, unknown>;
    return {
      name: String(parsed["name"] ?? parsed["tool"] ?? ""),
      arguments: (parsed["arguments"] ?? parsed["args"] ?? {}) as Record<
        string,
        unknown
      >,
    };
  } catch {
    return null;
  }
}

/**
 * Convierte un bloque `<|tool_call|>` al formato textual ReAct que parsea
 * `ReActLoop`. Si el bloque no contiene un tool_call válido, el texto pasa
 * sin modificar.
 */
export function rewritePhi4ToReAct(chunk: string): string {
  const toolCall = parsePhi4ToolCall(chunk);
  if (!toolCall) return chunk;

  const withoutBlock = chunk
    .replace(/<\|tool_call\|>[\s\S]*?<\|\/tool_call\|>/, "")
    .trimEnd();

  const reActSuffix =
    `\nAction: ${toolCall.name}\n` +
    `Action Input: ${JSON.stringify(toolCall.arguments)}`;

  return withoutBlock + reActSuffix;
}

// ── Phi4EsProvider ───────────────────────────────────────────────────────────

export interface Phi4EsProviderOptions {
  /**
   * URL del servidor de inferencia (vLLM / llama.cpp / jarwinx-models-daemon).
   * Por defecto: `WINX_PHI4_URL` o `http://127.0.0.1:11434`.
   */
  baseUrl?: string;
  /** Nombre del modelo. Por defecto `"phi4-mini-es"`. */
  model?: string;
  /**
   * Si `true`, activa la reescritura de bloques `<|tool_call|>` a formato ReAct.
   * Desactivar solo en tests que quieran ver el formato nativo.
   * Por defecto: `true`.
   */
  rewriteToolCalls?: boolean;
}

/**
 * Provider para Phi-4-mini-es.
 *
 * Implementa `LlmClient` y delega el transporte a `JarWinXLlmClient`,
 * añadiendo la interceptación del stream para reescribir bloques
 * `<|tool_call|>` al formato ReAct.
 */
export class Phi4EsProvider implements LlmClient {
  static readonly CAPABILITIES: ProviderCapabilities = {
    name: "phi4-mini-es",
    contextWindow: 131_072,
    functionCalling: "native",
    spanish: true,
    vision: false,
    audio: false,
  };

  private readonly inner: JarWinXLlmClient;
  private readonly rewrite: boolean;

  get modelId(): string {
    return this.inner.modelId;
  }

  get capabilities(): ProviderCapabilities {
    return Phi4EsProvider.CAPABILITIES;
  }

  constructor(opts: Phi4EsProviderOptions = {}) {
    const baseUrl =
      opts.baseUrl ??
      (typeof process !== "undefined"
        ? (process.env["WINX_PHI4_URL"] ?? "http://127.0.0.1:11434")
        : "http://127.0.0.1:11434");

    this.inner = new JarWinXLlmClient(baseUrl, opts.model ?? "phi4-mini-es");
    this.rewrite = opts.rewriteToolCalls !== false;
  }

  /**
   * Streaming con reescritura opcional de bloques `<|tool_call|>`.
   *
   * Los tokens se acumulan hasta detectar el cierre del bloque nativo;
   * cuando se cierra, se emite la versión reescrita en formato ReAct.
   */
  async *stream(opts: LlmCompletionOptions): AsyncGenerator<string> {
    let buffer = "";
    let inToolCall = false;

    for await (const chunk of this.inner.stream(opts)) {
      if (!this.rewrite) {
        yield chunk;
        continue;
      }

      buffer += chunk;

      if (!inToolCall && buffer.includes("<|tool_call|>")) {
        inToolCall = true;
      }

      if (inToolCall) {
        // Esperar a que se cierre el bloque antes de emitir.
        if (buffer.includes("<|/tool_call|>")) {
          yield rewritePhi4ToReAct(buffer);
          buffer = "";
          inToolCall = false;
        }
        // Mientras el bloque no cierre, buffering silencioso.
        continue;
      }

      // Fuera de bloque: emitir y vaciar.
      if (buffer) {
        yield buffer;
        buffer = "";
      }
    }

    // Flush: emitir lo que quede (bloque incompleto o texto sin tool_call).
    if (buffer) {
      yield this.rewrite ? rewritePhi4ToReAct(buffer) : buffer;
    }
  }

  async complete(opts: LlmCompletionOptions): Promise<string> {
    const raw = await this.inner.complete(opts);
    return this.rewrite ? rewritePhi4ToReAct(raw) : raw;
  }
}
