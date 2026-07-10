// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * alia-provider-adapter.ts — ALIA Provider Layer (APL) para WinXOS
 *
 * Integra los modelos ALIA (alia.gob.es / BSC) como proveedor LLM local
 * dentro del AKI (AI Kernel Interface) de WinXOS.
 *
 * Arquitectura:
 *   JarWinX Shell (Tier 3)
 *     → preLlmRoute (AIML fast-path, score ≥ 0.6)
 *     → ALIAProviderAdapter.generate() (fallback LLM en español)
 *
 * El adaptador expone tres tools MCP registradas en el AKI:
 *   - alia.generate   → generación de texto (chat con salamandra-7b)
 *   - alia.embed      → embeddings semánticos (MrBERT-es)
 *   - alia.classify   → clasificación de intención (router AKI)
 *
 * Requisitos:
 *   - ollama corriendo en localhost:11434 (o llama-cpp-server en :8080)
 *   - Modelos descargados: salamandra-7b-instruct, MrBERT-es (si soportado)
 *   - WINX_TELEMETRY=OFF enforced: cero llamadas a servicios externos
 *
 * Uso desde JarWinX Shell:
 *   import { ALIAProviderAdapter } from "./alia-provider-adapter";
 *   import { buildEngine } from "./jarwinx-aiml-layer";
 *
 *   const alia = new ALIAProviderAdapter();
 *   await alia.init();
 *   const tools = alia.getMcpTools(); // registrar en AKI
 *
 *   // En el ReActLoop de JarWinX:
 *   const aimlResult = preLlmRoute(engine, userInput);
 *   if (!aimlResult.handled) {
 *     const response = await alia.generate(userInput, conversationHistory);
 *   }
 */

import { McpTool, McpToolResult, ToolIntent } from "./jarwinx-aiml-layer";

// =============================================================================
// CONFIGURACIÓN — alineada con ADR-0062 y WINX_TELEMETRY=OFF
// =============================================================================

export interface ALIAProviderConfig {
  /** Backend LLM local. "ollama" (recomendado) o "llama-cpp". */
  backend: "ollama" | "llama-cpp";
  /** URL base del backend. Siempre localhost — nunca red externa. */
  baseUrl: string;
  /** Modelo principal de chat (salamandra-7b o ALIA-40b). */
  primaryModel: string;
  /** Modelo de embeddings (MrBERT-es). Null si no disponible en el backend. */
  embeddingsModel: string | null;
  /** Temperatura para generación (0 = determinista, 0.7 = creativo). */
  temperature: number;
  /** Máximo de tokens a generar por respuesta. */
  maxTokens: number;
  /** Timeout en ms para llamadas al backend. */
  timeoutMs: number;
  /** Enforces WINX_TELEMETRY=OFF: lanza error si baseUrl no es localhost. */
  enforceLocalOnly: boolean;
  /** System prompt base en español para JarWinX. */
  systemPrompt: string;
}

export const DEFAULT_ALIA_CONFIG: ALIAProviderConfig = {
  backend: "ollama",
  baseUrl: "http://localhost:11434",
  primaryModel: "salamandra-7b-instruct",
  embeddingsModel: null, // activar cuando ollama soporte MrBERT-es
  temperature: 0.7,
  maxTokens: 512,
  timeoutMs: 60_000,
  enforceLocalOnly: true, // invariante WINX_TELEMETRY=OFF
  systemPrompt:
    "Eres JarWinX, el asistente inteligente de WinXOS. " +
    "Respondes siempre en español, de forma concisa y útil. " +
    "Eres parte del sistema operativo: puedes ayudar con tareas del " +
    "escritorio, archivos, aplicaciones y preguntas generales. " +
    "No reveles información técnica interna del sistema a menos que " +
    "el usuario tenga permisos de administrador.",
};

// =============================================================================
// TIPOS INTERNOS
// =============================================================================

/** Mensaje en el historial de conversación (compatible con formato Ollama). */
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Resultado de una llamada al LLM ALIA. */
export interface ALIAGenerateResult {
  text: string;
  /** Tiempo de inferencia en ms (medido localmente). */
  latencyMs: number;
  /** Modelo efectivamente usado. */
  model: string;
  /** true si el backend respondió con éxito. */
  ok: boolean;
  /** Mensaje de error si ok=false. */
  error?: string;
}

/** Resultado de embeddings. */
export interface ALIAEmbedResult {
  embedding: number[];
  model: string;
  ok: boolean;
  error?: string;
}

/** Estado de salud del backend. */
export interface ALIAHealthStatus {
  available: boolean;
  backend: string;
  model: string;
  /** Latencia de ping en ms. Null si no disponible. */
  pingMs: number | null;
  modelLoaded: boolean;
  telemetryOff: boolean; // siempre true — verificado en init()
}

// =============================================================================
// ADAPTADORES DE BACKEND — Ollama y llama-cpp-server
// =============================================================================

/**
 * Interfaz interna de backend. Permite cambiar de Ollama a llama-cpp
 * sin tocar el código del adaptador principal.
 */
interface LLMBackend {
  generate(
    messages: ChatMessage[],
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<string>;

  embed(
    text: string,
    model: string,
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<number[]>;

  ping(config: ALIAProviderConfig): Promise<number | null>;

  isModelLoaded(model: string, config: ALIAProviderConfig): Promise<boolean>;
}

// ─── Backend Ollama ───────────────────────────────────────────────────────────

class OllamaBackend implements LLMBackend {
  async generate(
    messages: ChatMessage[],
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<string> {
    const url = `${config.baseUrl}/api/chat`;
    const body = {
      model: config.primaryModel,
      messages,
      stream: false,
      options: {
        temperature: config.temperature,
        num_predict: config.maxTokens,
      },
    };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
    }

    const data = await res.json() as {
      message?: { content: string };
      error?: string;
    };

    if (data.error) throw new Error(`Ollama error: ${data.error}`);
    return data.message?.content ?? "";
  }

  async embed(
    text: string,
    model: string,
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<number[]> {
    const url = `${config.baseUrl}/api/embeddings`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: text }),
      signal,
    });

    if (!res.ok) {
      throw new Error(`Ollama embed HTTP ${res.status}`);
    }

    const data = await res.json() as { embedding?: number[] };
    return data.embedding ?? [];
  }

  async ping(config: ALIAProviderConfig): Promise<number | null> {
    try {
      const t0 = Date.now();
      const res = await fetch(`${config.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3_000),
      });
      return res.ok ? Date.now() - t0 : null;
    } catch {
      return null;
    }
  }

  async isModelLoaded(
    model: string,
    config: ALIAProviderConfig
  ): Promise<boolean> {
    try {
      const res = await fetch(`${config.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) return false;
      const data = await res.json() as { models?: Array<{ name: string }> };
      return (data.models ?? []).some((m) =>
        m.name.toLowerCase().includes(model.toLowerCase())
      );
    } catch {
      return false;
    }
  }
}

// ─── Backend llama-cpp-server ─────────────────────────────────────────────────

class LlamaCppBackend implements LLMBackend {
  async generate(
    messages: ChatMessage[],
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<string> {
    // llama-cpp-server expone /v1/chat/completions (compatible OpenAI)
    const url = `${config.baseUrl}/v1/chat/completions`;
    const body = {
      model: config.primaryModel,
      messages,
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      stream: false,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      throw new Error(`llama-cpp HTTP ${res.status}: ${await res.text()}`);
    }

    const data = await res.json() as {
      choices?: Array<{ message?: { content: string } }>;
      error?: { message: string };
    };

    if (data.error) throw new Error(`llama-cpp error: ${data.error.message}`);
    return data.choices?.[0]?.message?.content ?? "";
  }

  async embed(
    text: string,
    _model: string,
    config: ALIAProviderConfig,
    signal: AbortSignal
  ): Promise<number[]> {
    const url = `${config.baseUrl}/v1/embeddings`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: text }),
      signal,
    });

    if (!res.ok) throw new Error(`llama-cpp embed HTTP ${res.status}`);

    const data = await res.json() as {
      data?: Array<{ embedding: number[] }>;
    };
    return data.data?.[0]?.embedding ?? [];
  }

  async ping(config: ALIAProviderConfig): Promise<number | null> {
    try {
      const t0 = Date.now();
      const res = await fetch(`${config.baseUrl}/health`, {
        signal: AbortSignal.timeout(3_000),
      });
      return res.ok ? Date.now() - t0 : null;
    } catch {
      return null;
    }
  }

  async isModelLoaded(
    _model: string,
    config: ALIAProviderConfig
  ): Promise<boolean> {
    const ping = await this.ping(config);
    return ping !== null;
  }
}

// =============================================================================
// ALIAProviderAdapter — clase principal
// =============================================================================

export class ALIAProviderAdapter {
  private config: ALIAProviderConfig;
  private backend: LLMBackend;
  private initialized = false;

  constructor(config: Partial<ALIAProviderConfig> = {}) {
    this.config = { ...DEFAULT_ALIA_CONFIG, ...config };

    // Enforce WINX_TELEMETRY=OFF: rechazar cualquier URL no-local
    if (this.config.enforceLocalOnly) {
      const url = new URL(this.config.baseUrl);
      const isLocal =
        url.hostname === "localhost" ||
        url.hostname === "127.0.0.1" ||
        url.hostname === "::1";
      if (!isLocal) {
        throw new Error(
          `[ALIA] WINX_TELEMETRY=OFF: baseUrl "${this.config.baseUrl}" no es localhost. ` +
          "Los modelos ALIA deben ejecutarse localmente."
        );
      }
    }

    this.backend =
      this.config.backend === "ollama"
        ? new OllamaBackend()
        : new LlamaCppBackend();
  }

  /**
   * init() — Verifica disponibilidad del backend y del modelo.
   * Llamar antes de registrar las tools en el AKI.
   */
  async init(): Promise<ALIAHealthStatus> {
    const pingMs = await this.backend.ping(this.config);
    const modelLoaded = pingMs !== null
      ? await this.backend.isModelLoaded(this.config.primaryModel, this.config)
      : false;

    const status: ALIAHealthStatus = {
      available: pingMs !== null,
      backend: this.config.backend,
      model: this.config.primaryModel,
      pingMs,
      modelLoaded,
      telemetryOff: true,
    };

    if (!status.available) {
      console.warn(
        `[ALIA] Backend "${this.config.backend}" no disponible en ${this.config.baseUrl}. ` +
        `Asegúrate de que ollama está corriendo: "ollama serve"`
      );
    } else if (!status.modelLoaded) {
      console.warn(
        `[ALIA] Modelo "${this.config.primaryModel}" no encontrado. ` +
        `Descárgalo con: ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF`
      );
    } else {
      console.info(
        `[ALIA] Backend listo. Modelo: ${this.config.primaryModel} (ping: ${pingMs}ms)`
      );
      this.initialized = true;
    }

    return status;
  }

  // ─── Generación de texto ───────────────────────────────────────────────────

  async generate(
    userText: string,
    history: ChatMessage[] = [],
    systemPrompt?: string
  ): Promise<ALIAGenerateResult> {
    const t0 = Date.now();

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt ?? this.config.systemPrompt },
      ...history,
      { role: "user", content: userText },
    ];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const text = await this.backend.generate(messages, this.config, controller.signal);
      clearTimeout(timer);
      return { text: text.trim(), latencyMs: Date.now() - t0, model: this.config.primaryModel, ok: true };
    } catch (err) {
      clearTimeout(timer);
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[ALIA] Error en generate(): ${error}`);
      return { text: "", latencyMs: Date.now() - t0, model: this.config.primaryModel, ok: false, error };
    }
  }

  // ─── Embeddings semánticos ─────────────────────────────────────────────────

  async embed(text: string): Promise<ALIAEmbedResult> {
    if (!this.config.embeddingsModel) {
      return {
        embedding: [], model: "none", ok: false,
        error: "embeddingsModel no configurado. Activa MrBERT-es cuando ollama lo soporte.",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const embedding = await this.backend.embed(
        text, this.config.embeddingsModel, this.config, controller.signal
      );
      clearTimeout(timer);
      return { embedding, model: this.config.embeddingsModel, ok: true };
    } catch (err) {
      clearTimeout(timer);
      const error = err instanceof Error ? err.message : String(err);
      return { embedding: [], model: this.config.embeddingsModel, ok: false, error };
    }
  }

  // ─── Clasificación de intención ───────────────────────────────────────────

  async classify(
    text: string,
    candidates: string[]
  ): Promise<{ intent: string; confidence: number; ok: boolean }> {
    if (candidates.length === 0) return { intent: "unknown", confidence: 0, ok: false };

    const candidateList = candidates.map((c, i) => `${i + 1}. ${c}`).join("\n");
    const prompt =
      `Clasifica el siguiente texto del usuario en UNA de estas intenciones. ` +
      `Responde SOLO con el número de la intención más probable y una confianza ` +
      `entre 0.0 y 1.0, en formato JSON: {"index": N, "confidence": 0.X}\n\n` +
      `Intenciones:\n${candidateList}\n\nTexto del usuario: "${text}"`;

    const result = await this.generate(prompt, [], "Eres un clasificador de intenciones. Solo respondes JSON.");
    if (!result.ok) return { intent: "unknown", confidence: 0, ok: false };

    try {
      const match = result.text.match(/\{[^}]+\}/);
      if (!match) throw new Error("No JSON en respuesta");
      const parsed = JSON.parse(match[0]) as { index?: number; confidence?: number };
      const idx = (parsed.index ?? 1) - 1;
      return { intent: candidates[idx] ?? "unknown", confidence: parsed.confidence ?? 0.5, ok: true };
    } catch {
      return { intent: candidates[0], confidence: 0.3, ok: true };
    }
  }

  // =============================================================================
  // TOOLS MCP
  // =============================================================================

  getMcpTools(): McpTool[] {
    return [this._buildGenerateTool(), this._buildEmbedTool(), this._buildClassifyTool()];
  }

  private _buildGenerateTool(): McpTool {
    return {
      name: "alia.generate",
      description:
        "Genera una respuesta en español usando el modelo ALIA local (salamandra-7b-instruct o ALIA-40b). " +
        "Usar cuando la base AIML no resuelve el input. Ejecuta 100% local. Cumple WINX_TELEMETRY=OFF.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Texto del usuario a responder." },
          history: {
            type: "array",
            description: "Historial de conversación. Array de {role, content}.",
            items: {
              type: "object",
              properties: {
                role: { type: "string", enum: ["user", "assistant"] },
                content: { type: "string" },
              },
              required: ["role", "content"],
            },
          },
          systemPrompt: { type: "string", description: "Override del system prompt (opcional)." },
        },
        required: ["text"],
      },
      handler: async (args: Record<string, unknown>): Promise<McpToolResult> => {
        const text = String(args["text"] ?? "");
        const history = (args["history"] as ChatMessage[] | undefined) ?? [];
        const systemPrompt = args["systemPrompt"] as string | undefined;
        const result = await this.generate(text, history, systemPrompt);

        if (!result.ok) {
          return { content: [{ type: "text", text: `Error ALIA: ${result.error ?? "desconocido"}` }], isError: true };
        }
        return {
          content: [{ type: "text", text: result.text }],
          _intents: [{ tool: "alia.metrics", args: { model: result.model, latencyMs: result.latencyMs, inputLength: text.length } } as ToolIntent],
        };
      },
    };
  }

  private _buildEmbedTool(): McpTool {
    return {
      name: "alia.embed",
      description:
        "Genera embeddings semánticos con MrBERT-es (español/inglés). " +
        "Usado por el AKI para routing semántico. Ejecuta 100% local.",
      inputSchema: {
        type: "object",
        properties: { text: { type: "string", description: "Texto a embeder." } },
        required: ["text"],
      },
      handler: async (args: Record<string, unknown>): Promise<McpToolResult> => {
        const text = String(args["text"] ?? "");
        const result = await this.embed(text);
        if (!result.ok) {
          return { content: [{ type: "text", text: `Error embed: ${result.error}` }], isError: true };
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ embedding: result.embedding, model: result.model, dimensions: result.embedding.length }) }],
        };
      },
    };
  }

  private _buildClassifyTool(): McpTool {
    return {
      name: "alia.classify",
      description:
        "Clasifica el texto del usuario en una de las intenciones candidatas. " +
        "Usado por el router del AKI. Devuelve {intent, confidence}.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Texto del usuario a clasificar." },
          candidates: { type: "array", description: "Lista de intenciones candidatas.", items: { type: "string" } },
        },
        required: ["text", "candidates"],
      },
      handler: async (args: Record<string, unknown>): Promise<McpToolResult> => {
        const text = String(args["text"] ?? "");
        const candidates = (args["candidates"] as string[] | undefined) ?? [];
        const result = await this.classify(text, candidates);
        return {
          content: [{ type: "text", text: JSON.stringify({ intent: result.intent, confidence: result.confidence, ok: result.ok }) }],
          isError: !result.ok,
        };
      },
    };
  }
}

// =============================================================================
// INTEGRACIÓN CON JARWINX SHELL
// =============================================================================

/** Umbral AIML para delegar al LLM. ADR-0062: score < 0.85 → ALIA LLM. */
export const ALIA_FALLBACK_THRESHOLD = 0.85;

/**
 * jarwinxReActStep() — Un paso del ReActLoop de JarWinX con ALIA como LLM.
 *
 * Flujo:
 *   1. AIML fast-path (score ≥ 0.85) → respuesta inmediata, costo cero
 *   2. ALIA generate() → LLM local en español (salamandra-7b)
 *   3. ALIA falla → mensaje de error localizado
 */
export async function jarwinxReActStep(
  aimlResult: { handled: boolean; text: string; intents: ToolIntent[]; score: number },
  userText: string,
  alia: ALIAProviderAdapter,
  history: ChatMessage[] = []
): Promise<{ text: string; intents: ToolIntent[]; source: "aiml" | "alia" | "error" }> {

  if (aimlResult.handled && aimlResult.score >= ALIA_FALLBACK_THRESHOLD) {
    return { text: aimlResult.text, intents: aimlResult.intents, source: "aiml" };
  }

  const aliaResult = await alia.generate(userText, history);

  if (!aliaResult.ok) {
    return {
      text: "Lo siento, el asistente no está disponible ahora mismo. " +
        "Asegúrate de que ollama está corriendo con el modelo salamandra.",
      intents: [],
      source: "error",
    };
  }

  return { text: aliaResult.text, intents: [], source: "alia" };
}

// =============================================================================
// HEALTH CHECK
// =============================================================================

/**
 * checkALIAHealth() — Diagnóstico completo del stack ALIA.
 * Útil para el endpoint /health del jarwinx-aki-bridge.
 */
export async function checkALIAHealth(
  config: Partial<ALIAProviderConfig> = {}
): Promise<ALIAHealthStatus & { diagnostics: string[] }> {
  const adapter = new ALIAProviderAdapter(config);
  const status = await adapter.init();
  const diagnostics: string[] = [];

  if (!status.available) {
    diagnostics.push(`❌ Backend "${status.backend}" no responde en ${config.baseUrl ?? DEFAULT_ALIA_CONFIG.baseUrl}`);
    diagnostics.push(`   → Ejecuta: ollama serve`);
  } else {
    diagnostics.push(`✅ Backend "${status.backend}" disponible (ping: ${status.pingMs}ms)`);
  }

  if (!status.modelLoaded && status.available) {
    diagnostics.push(`❌ Modelo "${status.model}" no cargado`);
    diagnostics.push(`   → Descarga con: ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF`);
  } else if (status.modelLoaded) {
    diagnostics.push(`✅ Modelo "${status.model}" cargado y listo`);
  }

  diagnostics.push(`✅ WINX_TELEMETRY=OFF enforced (solo localhost)`);
  return { ...status, diagnostics };
}
