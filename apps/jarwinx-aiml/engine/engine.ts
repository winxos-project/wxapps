// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * engine.ts — Motor JarWinX-AIML
 * Orquesta parser + Graphmaster + renderer.
 *
 * Uso:
 *   const engine = new AimlEngine();
 *   engine.loadAiml(textoDelArchivo);   // se puede llamar varias veces
 *   const r = engine.resolve("abre el navegador");
 *   if (r.matched) { hablar(r.text); ejecutarTools(r.intents); }
 */

import {
  AimlCategory,
  MatchResult,
  EngineConfig,
  DEFAULT_BOT_PREDICATES,
  normalize,
  tokenizeOriginal,
} from "./types";
import { parseAiml } from "./parser";
import { Graphmaster } from "./graphmaster";
import { render, RenderContext } from "./renderer";

export class AimlEngine {
  private graph = new Graphmaster();
  private bot: Record<string, string>;
  private session = new Map<string, string>();
  private defaults: string[];
  private lastBotResponse = "";

  constructor(config?: Partial<EngineConfig>) {
    this.bot = { ...DEFAULT_BOT_PREDICATES, ...(config?.botPredicates ?? {}) };
    this.defaults = config?.defaultResponses ?? [];
  }

  /** Carga categorías desde el texto de un archivo .aiml. */
  loadAiml(aimlText: string): number {
    const cats = parseAiml(aimlText);
    for (const c of cats) this.graph.add(c);
    return cats.length;
  }

  /** Carga una categoría individual (útil para learning dinámico). */
  addCategory(cat: AimlCategory): void {
    this.graph.add(cat);
  }

  get categoryCount(): number {
    return this.graph.size;
  }

  /** Ajusta o consulta un predicado del bot. */
  setBot(name: string, value: string): void {
    this.bot[name] = value;
  }

  /**
   * resolve — Intenta responder al input con la base AIML.
   * Devuelve matched=false si ningún patrón coincide (→ el caller
   * debe delegar en el LLM).
   *
   * Calcula el contexto <that> a partir de la ÚLTIMA frase de la respuesta
   * anterior del bot (semántica AIML) y el <topic> de la sesión. Solo el
   * turno de nivel superior actualiza `lastBotResponse`; las recursiones
   * <srai> no alteran el contexto.
   */
  resolve(input: string): MatchResult {
    const thatCtx = normalize(lastSentence(this.lastBotResponse));
    const topic = this.session.get("topic");
    const topicCtx = topic ? normalize(topic) : "";
    const r = this.matchRender(input, thatCtx, topicCtx);
    this.lastBotResponse = r.text;
    return r;
  }

  /**
   * matchRender — Núcleo de resolución reutilizable por <srai>. No toca
   * `lastBotResponse` (eso es responsabilidad del turno de nivel superior).
   */
  private matchRender(input: string, thatCtx: string, topicCtx: string): MatchResult {
    const norm = normalize(input);
    const origTokens = tokenizeOriginal(input);
    const m = this.graph.match(norm, thatCtx, topicCtx);

    if (!m) {
      return {
        matched: false,
        text: this.pickDefault(),
        intents: [],
        score: 0,
      };
    }

    const stars = m.starSpans.map(([s, e]) => {
      const slice = origTokens.slice(s, e);
      return slice.length ? slice.join(" ") : "";
    });
    const finalStars = stars.length === m.stars.length && stars.every((x) => x.length)
      ? stars
      : m.stars;

    const ctx: RenderContext = {
      stars: finalStars,
      bot: this.bot,
      session: this.session,
      input: norm,
      resolveSrai: (sub: string) => this.matchRender(sub, "", topicCtx).text,
    };

    const rendered = render(m.category.template, ctx);

    return {
      matched: true,
      text: rendered.text,
      intents: rendered.intents,
      score: m.score,
    };
  }

  /** Última respuesta del bot (para contexto <that>). */
  getLastResponse(): string {
    return this.lastBotResponse;
  }

  private pickDefault(): string {
    if (this.defaults.length === 0) return "";
    return this.defaults[Math.floor(Math.random() * this.defaults.length)];
  }
}

/**
 * lastSentence — Devuelve la última frase no vacía de un texto. AIML hace
 * coincidir <that> contra la última oración de la respuesta previa del bot.
 */
function lastSentence(text: string): string {
  if (!text) return "";
  const parts = text.split(/[.!?…]+/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : text.trim();
}

export type { AimlCategory, MatchResult } from "./types";
