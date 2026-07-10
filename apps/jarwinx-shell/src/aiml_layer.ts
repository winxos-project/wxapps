// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * aiml_layer.ts — Capa AIML determinista previa al LLM (ADR-0042 / jarwinx-aiml).
 *
 * Carga las bases de conocimiento de `jarwinx-aiml` y expone:
 *  - tryRoute(text): respuesta instantánea + intents si AIML resuelve con
 *    confianza; null si debe continuar el flujo Ollama habitual.
 *  - aimlTool: definición MCP "jarwinx.aiml_match" expuesta por la superficie
 *    IPC del shell (Tier 3): tools.list / tools.call. NO toca el catálogo AKI
 *    v1.2 congelado (8.3).
 *
 * La capa es opcional: si las bases no están disponibles, JarWinX funciona
 * exactamente igual que antes (solo LLM). Nunca bloquea el arranque (Tier 3).
 */

import { readFileSync, readdirSync, appendFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildEngine,
  createAimlTool,
  dispatchIntents,
  type McpTool,
  preLlmRoute,
} from "jarwinx-aiml";
import type { AimlEngine } from "jarwinx-aiml/engine";
import type { AkiClient } from "./aki_client.ts";
import type { TargetingLike, TargetingCandidate } from "./targeting.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Ruta de las bases .aiml: instalación del sistema o checkout del repo. */
function resolveKnowledgeDir(): string {
  if (process.env["JARWINX_AIML_DIR"]) return process.env["JARWINX_AIML_DIR"];
  return join(__dirname, "..", "..", "jarwinx-aiml", "knowledge");
}

export interface AimlLayer {
  /** Devuelve la respuesta AIML (y ejecuta sus intents) o null → seguir con LLM. */
  tryRoute(userText: string): Promise<string | null>;
  /** Tool MCP "jarwinx.aiml_match" (descubrible vía tools.list / tools.call del shell). */
  aimlTool: McpTool;
  /** Candidatos a nueva categoría (frases que cayeron al LLM), por frecuencia. */
  targetingCandidates(opts?: { limit?: number; minCount?: number }): TargetingCandidate[];
  /** Vacía el registro de targeting. */
  targetingClear(): void;
  /** Aprende una categoría en caliente (la añade al motor y la persiste local). */
  learn(pattern: string, template: string): { ok: boolean; error?: string };
}

function userCategoriesPath(): string {
  if (process.env["JARWINX_AIML_USER_CATEGORIES"]) return process.env["JARWINX_AIML_USER_CATEGORIES"];
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return join(state, "user-categories.aiml");
}

/**
 * Construye la capa AIML. Devuelve null si las bases no se pueden cargar
 * (la ausencia de AIML degrada a flujo LLM puro, nunca a error fatal).
 */
export function createAimlLayer(
  aki: AkiClient,
  whitelist: string[] | null,
  targeting?: TargetingLike | null,
): AimlLayer | null {
  let engine: AimlEngine;
  try {
    const kdir = resolveKnowledgeDir();
    // Carga TODAS las bases .aiml del directorio (núcleo JarWinX + corpus
    // conversacional fusionado de ALEXIA + overrides). El orden de prioridad
    // ante patrones homónimos lo aplica buildEngine (núcleo y overrides al final).
    const sources: Record<string, string> = {};
    for (const f of readdirSync(kdir)) {
      if (f.endsWith(".aiml")) {
        sources[f.replace(/\.aiml$/, "")] = readFileSync(join(kdir, f), "utf8");
      }
    }
    if (Object.keys(sources).length === 0) {
      throw new Error(`sin bases .aiml en ${kdir}`);
    }
    engine = buildEngine(sources);
    // Categorías aprendidas en caliente (aiml.learn): se cargan AL FINAL para
    // que prevalezcan sobre el corpus. Su ausencia no es error.
    try {
      const ucp = userCategoriesPath();
      if (existsSync(ucp)) engine.loadAiml(readFileSync(ucp, "utf8"));
    } catch { /* opcional */ }
  } catch (err: unknown) {
    process.stderr.write(
      `jarwinx-shell: AIML layer disabled (knowledge not found): ${String(err)}\n`,
    );
    return null;
  }

  const akiCall = async (
    tool: string,
    args: Record<string, unknown>,
  ): Promise<unknown> => {
    const result = await aki.callTool({ tool, params: args });
    if (!result.success) throw new Error(result.error ?? `tool ${tool} failed`);
    return result.output;
  };

  return {
    async tryRoute(userText: string): Promise<string | null> {
      const r = preLlmRoute(engine, userText);
      if (!r.handled) {
        // Targeting: la frase no la cubre el AIML → candidata a categoría nueva.
        if (targeting) targeting.record(userText);
        return null;
      }

      // Sin texto ni intents no hay nada que ofrecer: que responda el LLM.
      if (r.text === "" && r.intents.length === 0) return null;

      if (r.intents.length > 0) {
        const outcomes = await dispatchIntents(r.intents, akiCall, whitelist ?? undefined);
        const failed = outcomes.filter((o) => !o.ok);
        for (const f of failed) {
          process.stderr.write(
            `jarwinx-shell: AIML intent ${f.tool} failed: ${f.error ?? "?"}\n`,
          );
        }
        if (r.text === "") {
          return failed.length === 0 ? "Hecho." : "No he podido completar la acción.";
        }
      }
      return r.text;
    },
    aimlTool: createAimlTool(engine),
    targetingCandidates(opts) {
      return targeting ? targeting.candidates(opts) : [];
    },
    targetingClear() {
      if (targeting) targeting.clear();
    },
    learn(pattern: string, template: string) {
      const pat = pattern.trim();
      const tpl = template.trim();
      if (!pat || !tpl) return { ok: false, error: "pattern y template son obligatorios" };
      const block = `  <category><pattern>${pat}</pattern><template>${tpl}</template></category>\n`;
      try {
        engine.loadAiml(block); // añade en caliente (gana por orden de carga)
      } catch (e) {
        return { ok: false, error: `motor rechazó la categoría: ${String(e)}` };
      }
      try {
        const ucp = userCategoriesPath();
        mkdirSync(dirname(ucp), { recursive: true });
        if (!existsSync(ucp)) {
          writeFileSync(ucp, `<?xml version="1.0" encoding="UTF-8"?>\n<aiml version="2.0">\n`);
        }
        appendFileSync(ucp, block);
      } catch (e) {
        // La categoría ya está viva en el motor; solo falló la persistencia.
        return { ok: true, error: `no persistida: ${String(e)}` };
      }
      return { ok: true };
    },
  };
}
