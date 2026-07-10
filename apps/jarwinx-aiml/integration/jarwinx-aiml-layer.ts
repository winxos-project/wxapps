// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * jarwinx-aiml-layer.ts — Integración de AIML con JarWinX Shell
 *
 * Dos puntos de integración (según diseño acordado):
 *
 *  A) CAPA PREVIA AL LLM (preLlmRoute)
 *     JarWinX Shell llama a esta función ANTES de invocar a Ollama.
 *     Si AIML resuelve con confianza suficiente, se devuelve la respuesta
 *     y las intenciones de tool al instante (latencia ~0, sin gastar el LLM).
 *     Si no, se devuelve null y el Shell continúa con el flujo LLM normal.
 *
 *  B) TOOL MCP (createAimlTool)
 *     Registra "jarwinx.aiml_match" en el AKI. Permite que cualquier
 *     componente (jarwinx-flow, otra app, el propio LLM como tool-use)
 *     consulte la base AIML de forma explícita.
 *
 * El motor es el mismo en ambos casos: una única instancia compartida.
 */

import { AimlEngine } from "../engine/engine";
import { MatchResult, ToolIntent } from "../engine/types";
// Re-export para consumidores del layer (p.ej. alia-provider-adapter).
export type { ToolIntent } from "../engine/types";
import { realToolsFor, routeIntent } from "./intent-router";

// =============================================================================
// CONSTRUCCIÓN DE LA INSTANCIA COMPARTIDA
// =============================================================================

/**
 * buildEngine — Crea y rellena el motor con las 4 bases de conocimiento.
 * En winx-jr, `loadFiles` lee del paquete instalado; aquí recibe el texto.
 */
export function buildEngine(
  aimlSources: Record<string, string>,
  botPredicates?: Record<string, string>
): AimlEngine {
  const engine = new AimlEngine({
    botPredicates,
    // Sin defaults: cuando no hay match devolvemos matched=false para
    // que el Shell delegue en el LLM, en vez de dar una respuesta genérica.
    defaultResponses: [],
  });

  // Orden de carga (la selección "última gana" ante patrones homónimos):
  //  1. Corpus conversacional importado de ALEXIA + conocimiento WinX.
  //  2. Núcleo JarWinX (comandos, identidad, FAQ, small talk) → gana al corpus.
  //  3. Overrides de personalidad → ganan a todo (voz neutra, sin interrogatorio).
  const core = ["comandos", "personalidad", "faq", "smalltalk"];
  const last = ["jarwinx-overrides"];

  // 1. Todo lo que no sea núcleo ni overrides, en orden estable.
  for (const key of Object.keys(aimlSources).sort()) {
    if (!core.includes(key) && !last.includes(key)) engine.loadAiml(aimlSources[key]);
  }
  // 2. Núcleo JarWinX, al final, para que prevalezca sobre el corpus.
  for (const key of core) {
    if (aimlSources[key]) engine.loadAiml(aimlSources[key]);
  }
  // 3. Overrides de personalidad, los últimos de todos.
  for (const key of last) {
    if (aimlSources[key]) engine.loadAiml(aimlSources[key]);
  }

  return engine;
}

// =============================================================================
// A) CAPA PREVIA AL LLM
// =============================================================================

/** Umbral mínimo de confianza para resolver sin pasar al LLM. */
export const AIML_CONFIDENCE_THRESHOLD = 0.6;

export interface PreLlmResult {
  handled: boolean;          // true → no llamar al LLM
  text: string;              // respuesta hablada/escrita
  intents: ToolIntent[];     // tools a ejecutar vía AKI
  source: "aiml" | "llm";    // de dónde salió (para logging/telemetría local)
  score: number;
}

/**
 * preLlmRoute — Punto de entrada de la capa previa.
 * Devuelve handled=true si AIML responde con confianza; si no, handled=false
 * y JarWinX Shell debe continuar con su ReActLoop + Ollama.
 */
export function preLlmRoute(engine: AimlEngine, userText: string): PreLlmResult {
  const r: MatchResult = engine.resolve(userText);

  if (r.matched && r.score >= AIML_CONFIDENCE_THRESHOLD) {
    return {
      handled: true,
      text: r.text,
      intents: r.intents,
      source: "aiml",
      score: r.score,
    };
  }

  return {
    handled: false,
    text: "",
    intents: [],
    source: "llm",
    score: r.score,
  };
}

// =============================================================================
// B) TOOL MCP — jarwinx.aiml_match
// =============================================================================

/**
 * Estructura mínima de una tool MCP tal como la espera el AKI de WinXOS.
 * (JSON-RPC 2.0: tools/call → {name, arguments} ; result → {content:[...]})
 */
export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<McpToolResult>;
}

export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  // Campo extra propio de WinXOS para propagar intenciones de tool
  // que el AIML quiere encadenar (el AKI las despachará).
  _intents?: ToolIntent[];
  isError?: boolean;
}

/**
 * createAimlTool — Devuelve la definición de la tool MCP para registrar
 * en el AKI. El AKI la expondrá como "jarwinx.aiml_match".
 */
export function createAimlTool(engine: AimlEngine): McpTool {
  return {
    name: "jarwinx.aiml_match",
    description:
      "Consulta la base de conocimiento AIML de JarWinX. Devuelve una respuesta " +
      "determinista para comandos del sistema, identidad, FAQ y small talk. " +
      "Si no hay coincidencia, matched=false (conviene entonces usar el LLM).",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "Texto del usuario a resolver.",
        },
      },
      required: ["text"],
    },
    handler: async (args) => {
      const text = String(args.text ?? "");
      const r = engine.resolve(text);

      const payload = {
        matched: r.matched,
        text: r.text,
        score: r.score,
        intents: r.intents,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(payload) }],
        _intents: r.matched ? r.intents : [],
      };
    },
  };
}

// =============================================================================
// HELPER — Despacho de intenciones contra el AKI
// =============================================================================

/**
 * dispatchIntents — Ejecuta las ToolIntent producidas por AIML llamando
 * a las tools reales del AKI. `akiCall` es la función de bajo nivel que
 * JarWinX ya usa para hablar con el broker (JSON-RPC sobre Unix socket).
 *
 * Las tools de AIML usan nombres alineados con el AKI (apps.launch,
 * notifications.show, system.status, etc.). Las que no existan como tool
 * real se ignoran de forma segura y se registran.
 */
export async function dispatchIntents(
  intents: ToolIntent[],
  akiCall: (tool: string, args: Record<string, unknown>) => Promise<unknown>,
  allowed?: string[]
): Promise<Array<{ tool: string; ok: boolean; result?: unknown; error?: string }>> {
  const results: Array<{ tool: string; ok: boolean; result?: unknown; error?: string }> = [];

  for (const intent of intents) {
    // Los intents AIML son SEMÁNTICOS; el router los materializa contra el
    // catálogo AKI v1.2 congelado (intent-router.ts). La whitelist se evalúa
    // sobre las tools REALES que la ruta puede invocar.
    if (allowed) {
      const real = realToolsFor(intent.tool);
      const blocked = real.filter((t) => !allowed.includes(t));
      if (blocked.length > 0) {
        results.push({
          tool: intent.tool,
          ok: false,
          error: `tool no permitida en este modo: ${blocked.join(", ")}`,
        });
        continue;
      }
    }
    const outcome = await routeIntent(intent.tool, intent.args, akiCall);
    results.push({
      tool: outcome.tool,
      ok: outcome.ok,
      result: outcome.result,
      error: outcome.error,
    });
  }

  return results;
}