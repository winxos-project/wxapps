// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiBridge, AkiToolId, AkiToolMeta } from "@winx/aki";
import { AkiPermissionError } from "@winx/aki";
import type { LlmClient, LlmMessage } from "../providers/LlmClient";
import type { JarWinXShellClient } from "../providers/JarWinXShellClient";
import type { McpGenerator, ToolSchema } from "../mcp/McpGenerator";
import type { McpRegistry } from "../mcp/McpRegistry";
import type { ToolRegistry } from "../tools/ToolRegistry";
import type { ToolDefinition } from "../tools/Tool";
import type { AimlEngine } from "../aiml/AimlEngine";

/**
 * Umbral mínimo de confianza para que el pre-LLM AIML check cortocircuite el
 * flujo LLM. Coincide con `AIML_CONFIDENCE_THRESHOLD` de `jarwinx-aiml-layer`.
 * Ref: ROADMAP-INTELLIGENCE.md M1/AIML.
 */
export const AIML_CONFIDENCE_THRESHOLD = 0.6;

// ── Tipos públicos ────────────────────────────────────────────────────────────

/** Un paso de razonamiento dentro de una iteración ReAct. */
export interface ReActStep {
  /** Razonamiento interno del agente. */
  thought: string;
  /** Nombre de la tool a invocar (undefined si no se necesita acción). */
  action?: string;
  /** Argumentos para la tool. */
  actionInput?: Record<string, unknown>;
  /** Resultado de ejecutar la tool. */
  observation?: string;
  /** Si la observación fue un error. */
  observationError?: boolean;
}

/** Eventos emitidos por el generador asíncrono de ReActLoop. */
export type ReActEvent =
  | { type: "thought"; text: string }
  | { type: "action_start"; tool: string; args: Record<string, unknown> }
  | { type: "observation"; result: string; error: boolean }
  | { type: "token"; text: string }
  | { type: "final_answer"; text: string }
  | { type: "tool_proposed"; toolId: string; description: string; sourceCode: string }
  | { type: "error"; message: string };

/** Turno de conversación para el historial. */
export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

// ── Prompt del sistema ────────────────────────────────────────────────────────

const GENERATE_TOOL_META: AkiToolMeta = {
  id: "dynamic.generate_tool" as AkiToolId,
  description:
    "Solicita al sistema la creación de una nueva herramienta MCP. Úsala cuando necesites una capacidad que no existe entre las tools disponibles. El usuario debe aprobar la tool antes de que pueda ejecutarse.",
  dynamic: true,
  schema: {
    type: "object",
    properties: {
      id: { type: "string", description: 'Identificador en formato "dynamic.<nombre_en_ingles>"' },
      description: { type: "string", description: "Qué hace la tool en una frase" },
      parameters: {
        type: "string",
        description:
          'Objeto JSON con los parámetros: { "nombre": { "type": "string|number|boolean", "description": "...", "required": true } }',
      },
      logicDescription: {
        type: "string",
        description: "Descripción detallada de la lógica que debe implementar la tool",
      },
    },
    required: ["id", "description", "parameters", "logicDescription"],
  },
};

function buildSystemPrompt(tools: AkiToolMeta[], withGenerator: boolean): string {
  const allTools = withGenerator ? [...tools, GENERATE_TOOL_META] : tools;
  const toolDescriptions = allTools
    .map(
      (t) =>
        `- ${t.id}: ${t.description}\n  Schema: ${JSON.stringify(t.schema.properties)}`
    )
    .join("\n");

  return `Eres Intelligence, un agente de IA autónomo que corre sobre WinX OS JR.
Tienes acceso a herramientas del sistema a través del AKI Bridge (protocolo MCP).

HERRAMIENTAS DISPONIBLES:
${toolDescriptions}

FORMATO DE RESPUESTA (estricto — sigue este formato exactamente):
Thought: <razonamiento sobre qué hacer>
Action: <id_de_tool o "none">
Action Input: <objeto JSON con los argumentos, o {}>
Observation: <proporcionada por el sistema — no la escribas tú>

...repite Thought/Action/Action Input/Observation según sea necesario...

Thought: <razonamiento final>
Final Answer: <respuesta completa al usuario>

REGLAS:
- Usa Action: none si puedes responder sin invocar ninguna herramienta.
- Cuando Action es "none", escribe inmediatamente Final Answer.
- Nunca inventes Observations; el sistema las proporciona.
- Responde siempre en el mismo idioma que el usuario.
- Máximo ${MAX_ITERATIONS} iteraciones de Thought/Action/Observation.`;
}

// ── Parser de salida ReAct ────────────────────────────────────────────────────

const MAX_ITERATIONS = 5;

interface ParsedSegment {
  thought?: string;
  action?: string;
  actionInput?: Record<string, unknown>;
  finalAnswer?: string;
}

/**
 * Parsea el texto generado por el LLM en un segmento ReAct estructurado.
 * Es tolerante a variaciones menores de formato (mayúsculas, espacios extra).
 */
function parseReActSegment(text: string): ParsedSegment {
  const result: ParsedSegment = {};

  const thoughtMatch = text.match(/Thought:\s*(.+?)(?=\nAction:|\nFinal Answer:|$)/si);
  if (thoughtMatch) result.thought = (thoughtMatch[1] ?? "").trim();

  const actionMatch = text.match(/Action:\s*(.+?)(?=\n|$)/i);
  if (actionMatch) result.action = (actionMatch[1] ?? "").trim();

  const inputMatch = text.match(/Action Input:\s*(\{[\s\S]*?\})(?=\n|$)/i);
  if (inputMatch) {
    try {
      result.actionInput = JSON.parse(inputMatch[1] ?? "{}") as Record<string, unknown>;
    } catch {
      result.actionInput = {};
    }
  }

  const finalMatch = text.match(/Final Answer:\s*([\s\S]+?)$/i);
  if (finalMatch) result.finalAnswer = (finalMatch[1] ?? "").trim();

  return result;
}

// ── ReActLoop ─────────────────────────────────────────────────────────────────

/**
 * Motor principal del agente Intelligence.
 *
 * Implementa el patrón ReAct (Reasoning + Acting):
 * 1. Construye el contexto (historial + tools disponibles).
 * 2. Llama al LLM en modo streaming y emite tokens a medida que llegan.
 * 3. Parsea el output para detectar Thought / Action / Final Answer.
 * 4. Si hay una Action, invoca la tool vía AKI y devuelve la Observation al LLM.
 * 5. Si la Action es `dynamic.generate_tool`, genera y propone una nueva tool.
 * 6. Repite hasta obtener un Final Answer o alcanzar MAX_ITERATIONS.
 */
/** Convert a ToolDefinition to AkiToolMeta for system-prompt building. */
function toolDefToAkiMeta(t: ToolDefinition): AkiToolMeta {
  return {
    id: t.id as AkiToolId,
    description: t.description,
    dynamic: t.trust === "L3",
    schema: t.schema,
  };
}

export class ReActLoop {
  private readonly history: LlmMessage[] = [];
  private toolsDirty = false;
  private unsubscribeTools?: () => void;

  /**
   * @param llm          LLM streaming client.
   * @param aki          AKI bridge — used for direct invocation when no registry.
   * @param mcpGenerator Optional MCP code-generator for dynamic tools.
   * @param mcpRegistry  Optional MCP tool registry (L2/L3 proposals).
   * @param toolRegistry ToolRegistry (M5 DI) — when provided, tool listing and
   *                     invocation routes through the registry instead of `aki`
   *                     directly, enabling trust/cLevel enforcement and hot-refresh.
   * @param shellClient  JarWinXShellClient opcional para el pre-LLM AIML check
   *                     (M1/AIML). Si se proporciona y el shell tiene AIML activo,
   *                     las consultas con confianza >= {@link AIML_CONFIDENCE_THRESHOLD}
   *                     se resuelven sin invocar el LLM.
   */
  constructor(
    private readonly llm: LlmClient,
    private readonly aki: AkiBridge,
    private readonly mcpGenerator?: McpGenerator,
    private readonly mcpRegistry?: McpRegistry,
    private readonly toolRegistry?: ToolRegistry,
    private readonly shellClient?: JarWinXShellClient,
    /**
     * Motor AIML local opcional (M1/AIML) — **primera capa conversacional**.
     * Si resuelve con confianza suficiente, cortocircuita el LLM sin red.
     */
    private readonly aimlEngine?: AimlEngine
  ) {
    if (toolRegistry) {
      this.unsubscribeTools = toolRegistry.onChange(() => this.onToolsChanged());
    }
  }

  /** Call to stop listening for tool-set changes (cleanup). */
  dispose(): void {
    this.unsubscribeTools?.();
  }

  /** Marks tools as dirty so the next iteration re-fetches from the registry. */
  onToolsChanged(): void {
    this.toolsDirty = true;
  }

  /**
   * Ejecuta un turno de conversación completo.
   * Es un AsyncGenerator que emite ReActEvents para que la UI los consuma
   * progresivamente (streaming de tokens, pasos de razonamiento, etc.).
   */
  async *run(userMessage: string): AsyncGenerator<ReActEvent> {
    // 0. Capa conversacional 1+2 (M1/AIML): AIML local (sin red) y, si no resuelve,
    //    AIML del shell. Cualquiera que supere el umbral cortocircuita el LLM:
    //    el agente emite un final_answer sin gastar tokens ni latencia de red.
    const aiml = await this.tryAiml(userMessage);
    if (aiml) {
      this.history.push({ role: "user", content: userMessage });
      this.history.push({ role: "assistant", content: aiml.text });
      yield { type: "thought", text: `[AIML:${aiml.source}] score=${aiml.score.toFixed(2)} — respuesta determinista` };
      yield { type: "final_answer", text: aiml.text };
      return;
    }

    // 1. Cargar tools disponibles para el prompt.
    //    M5: When toolRegistry is injected, use it as the single source of truth.
    const loadTools = async (): Promise<AkiToolMeta[]> => {
      if (this.toolRegistry) {
        return this.toolRegistry.forMode("agent").map(toolDefToAkiMeta);
      }
      return this.aki.listTools();
    };

    let tools: AkiToolMeta[];
    try {
      tools = await loadTools();
      this.toolsDirty = false;
    } catch (err) {
      yield { type: "error", message: `No se pudo conectar al AKI: ${String(err)}` };
      return;
    }

    // 2. Construir mensajes para el LLM
    const withGenerator = !!this.mcpGenerator && !!this.mcpRegistry;
    this.history.push({ role: "user", content: userMessage });

    const buildSys = (): LlmMessage => ({
      role: "system",
      content: buildSystemPrompt(tools, withGenerator),
    });

    // messages[0] is always the system prompt; observations are appended below.
    const messages: LlmMessage[] = [buildSys(), ...this.history];

    // 3. Bucle ReAct
    let iteration = 0;
    let accumulatedText = "";

    while (iteration < MAX_ITERATIONS) {
      iteration++;
      accumulatedText = "";

      // Hot-refresh: if the tool registry changed, rebuild only the system prompt.
      if (this.toolsDirty) {
        try { tools = await loadTools(); } catch { /* keep previous */ }
        this.toolsDirty = false;
        messages[0] = buildSys();
      }

      // 3a. Llamar al LLM en streaming y emitir tokens
      try {
        for await (const token of this.llm.stream({ messages })) {
          accumulatedText += token;
          yield { type: "token", text: token };
        }
      } catch (err) {
        yield { type: "error", message: `Error del LLM: ${String(err)}` };
        return;
      }

      // 3b. Parsear el segmento generado
      const segment = parseReActSegment(accumulatedText);

      if (segment.thought) {
        yield { type: "thought", text: segment.thought };
      }

      // 3c. Final Answer → terminamos
      if (segment.finalAnswer) {
        this.history.push({ role: "assistant", content: segment.finalAnswer });
        yield { type: "final_answer", text: segment.finalAnswer };
        return;
      }

      // 3d. Action "none" sin Final Answer → el LLM no siguió el formato; respuesta parcial
      if (!segment.action || segment.action.toLowerCase() === "none") {
        const fallback = accumulatedText.trim() || "[Sin respuesta del modelo]";
        this.history.push({ role: "assistant", content: fallback });
        yield { type: "final_answer", text: fallback };
        return;
      }

      // 3e. Invocar tool
      const toolId = segment.action as AkiToolId;
      const args = segment.actionInput ?? {};
      yield { type: "action_start", tool: toolId, args };

      // Caso especial: meta-tool para generar nuevas tools dinámicamente
      if ((toolId as string) === "dynamic.generate_tool") {
        yield* this.handleGenerateTool(args, messages);
        // Tras proponer la tool, terminamos el turno para que el usuario apruebe
        return;
      }

      let observation: string;
      let observationError = false;

      try {
        let result: unknown;
        if (this.toolRegistry) {
          const toolDef = this.toolRegistry.get(String(toolId));
          if (toolDef) {
            result = await toolDef.run(args);
          } else {
            // Not in registry — fall back to raw AKI (handles unknown/external tools).
            result = await this.aki.invoke(toolId, args);
          }
        } else {
          result = await this.aki.invoke(toolId, args);
        }
        observation = JSON.stringify(result, null, 2);
      } catch (err) {
        observationError = true;
        if (err instanceof AkiPermissionError) {
          observation = `PermissionError: ${err.message}`;
        } else {
          observation = `Error: ${String(err)}`;
        }
      }

      yield { type: "observation", result: observation, error: observationError };

      // 3f. Añadir Observation al contexto para la siguiente iteración
      messages.push({
        role: "assistant",
        content: accumulatedText,
      });
      messages.push({
        role: "user",
        content: `Observation: ${observation}`,
      });
    }

    // Límite de iteraciones alcanzado
    yield {
      type: "error",
      message: `El agente alcanzó el límite de ${MAX_ITERATIONS} iteraciones sin Final Answer.`,
    };
  }

  /** Limpia el historial de conversación. */
  clearHistory(): void {
    this.history.length = 0;
  }

  /**
   * Capa conversacional AIML (M1/AIML). Intenta primero el motor AIML local
   * (instantáneo, sin red) y, si no resuelve, el AIML del shell. Devuelve `null`
   * si ninguna capa supera su umbral → el flujo LLM continúa.
   */
  private async tryAiml(
    userMessage: string
  ): Promise<{ text: string; score: number; source: "local" | "shell" } | null> {
    if (this.aimlEngine) {
      const local = this.aimlEngine.match(userMessage);
      if (local && local.text) {
        return { text: local.text, score: local.score, source: "local" };
      }
    }
    if (this.shellClient) {
      try {
        const r = await this.shellClient.aimlMatch(userMessage);
        if (r !== null && r.text) {
          return { text: r.text, score: r.score, source: "shell" };
        }
      } catch {
        // Fallo silencioso: continuar con flujo LLM normal.
      }
    }
    return null;
  }

  // ── Manejo de la meta-tool dynamic.generate_tool ───────────────────────────

  private async *handleGenerateTool(
    args: Record<string, unknown>,
    _messages: LlmMessage[]
  ): AsyncGenerator<ReActEvent> {
    if (!this.mcpGenerator || !this.mcpRegistry) {
      yield {
        type: "observation",
        result: "Error: la generación de tools no está disponible en este modo.",
        error: true,
      };
      return;
    }

    // Parsear el schema desde los argumentos del agente
    let schema: ToolSchema;
    try {
      const rawParams =
        typeof args["parameters"] === "string"
          ? (JSON.parse(args["parameters"]) as Record<string, { type: string; description: string; required?: boolean }>)
          : (args["parameters"] as Record<string, { type: string; description: string; required?: boolean }> ?? {});

      schema = {
        id: String(args["id"] ?? `dynamic.tool_${Date.now()}`),
        description: String(args["description"] ?? ""),
        parameters: rawParams,
        logicDescription: String(args["logicDescription"] ?? ""),
      };
    } catch {
      yield {
        type: "observation",
        result: "Error: los argumentos para dynamic.generate_tool no son válidos.",
        error: true,
      };
      return;
    }

    // Generar el código con el LLM (o mock en modo dev)
    let generated: import("../mcp/McpGenerator").GeneratedTool;
    try {
      generated = await this.mcpGenerator.generate(schema);
    } catch (err) {
      yield {
        type: "observation",
        result: `Error generando código para '${schema.id}': ${String(err)}`,
        error: true,
      };
      return;
    }

    // Proponer la tool (requiere aprobación del usuario)
    const toolId = this.mcpRegistry.propose(generated);

    yield {
      type: "tool_proposed",
      toolId,
      description: schema.description,
      sourceCode: generated.sourceCode,
    };

    yield {
      type: "final_answer",
      text:
        `He generado el código para la herramienta **${toolId}** ("${schema.description}"). ` +
        `La tool está pendiente de tu aprobación. Una vez que la apruebes, ` +
        `podré usarla en los siguientes mensajes.`,
    };
  }
}
