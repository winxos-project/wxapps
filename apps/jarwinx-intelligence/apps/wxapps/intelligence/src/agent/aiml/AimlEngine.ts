// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * AimlEngine — motor AIML local, **primera capa conversacional** (M1/AIML).
 *
 * Resuelve de forma determinista y sin LLM las consultas frecuentes (saludos,
 * despedidas, ayuda, identidad, fecha/hora…). Es un matcher AIML puro en
 * TypeScript: patrones con comodín `*`, redirecciones `<srai>`, sustitución de
 * `<star/>` y plantillas dinámicas. No depende de `node_modules` ni de red, de
 * modo que funciona aunque `jarwinx-shell` no esté disponible.
 *
 * Orden de capas conversacionales (ver `ReActLoop`):
 *   1. AIML local (este motor)         → respuesta instantánea, score >= umbral
 *   2. AIML del shell (jarwinx-shell)  → base de conocimiento del backend
 *   3. LLM (Phi-4-mini-es / provider)  → razonamiento ReAct completo
 *
 * Diseño puro: sin imports de valor de `@winx/*`; testeable con `bun test`.
 */

import { matchPattern, scoreMatch } from "./match";

export interface AimlCategory {
  /** Patrón AIML (admite `*` como comodín de una o más palabras). */
  pattern: string;
  /**
   * Plantilla de respuesta. Admite:
   *   - `<star/>` o `<star index="N"/>` → texto capturado por el N-ésimo comodín.
   *   - `<srai>OTRO PATRÓN</srai>`       → redirección a otra categoría.
   *   - `{fn:nombre}`                    → plantilla dinámica (reloj, fecha…).
   * También puede ser una función que recibe los `stars` capturados.
   */
  template: string | ((stars: string[]) => string);
  /** Tema opcional para desambiguar (no usado por defecto). */
  topic?: string;
}

export interface AimlMatch {
  text: string;
  score: number;
  intents: Array<{ pattern: string; stars: string[] }>;
}

/** Funciones dinámicas disponibles en plantillas `{fn:...}`. */
export interface AimlDynamicFns {
  [name: string]: (stars: string[]) => string;
}

const DEFAULT_THRESHOLD = 0.6;
const MAX_SRAI_DEPTH = 8;

/** Normaliza un texto: minúsculas, sin acentos, sin puntuación, espacios simples. */
export function normalizeAiml(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // quitar diacríticos
    .replace(/[¿?¡!.,;:"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface CompiledCategory {
  raw: string;
  tokens: string[]; // tokens del patrón normalizado, "*" = comodín
  template: AimlCategory["template"];
}

export class AimlEngine {
  private readonly categories: CompiledCategory[] = [];
  private readonly fns: AimlDynamicFns;
  private readonly threshold: number;

  constructor(
    categories: AimlCategory[] = [],
    opts: { dynamicFns?: AimlDynamicFns; threshold?: number } = {},
  ) {
    this.fns = opts.dynamicFns ?? {};
    this.threshold = opts.threshold ?? DEFAULT_THRESHOLD;
    for (const c of categories) this.add(c);
  }

  /** Añade una categoría AIML. */
  add(category: AimlCategory): void {
    this.categories.push({
      raw: category.pattern,
      tokens: normalizeAiml(category.pattern).split(" ").filter(Boolean),
      template: category.template,
    });
  }

  get size(): number {
    return this.categories.length;
  }

  /**
   * Intenta resolver `input`. Devuelve la mejor coincidencia con score >= umbral,
   * o `null` si ninguna categoría supera el umbral.
   */
  match(input: string): AimlMatch | null {
    const tokens = normalizeAiml(input).split(" ").filter(Boolean);
    let best: { cat: CompiledCategory; stars: string[]; score: number } | null = null;

    for (const cat of this.categories) {
      const stars = matchPattern(cat.tokens, tokens);
      if (stars === null) continue;
      const score = scoreMatch(cat.tokens, tokens, stars);
      if (!best || score > best.score) best = { cat, stars, score };
    }

    if (!best || best.score < this.threshold) return null;

    const text = this.render(best.cat.template, best.stars, 0);
    if (!text) return null;
    return {
      text,
      score: best.score,
      intents: [{ pattern: best.cat.raw, stars: best.stars }],
    };
  }

  /** Resuelve la plantilla (srai recursivo, star, funciones dinámicas). */
  private render(template: AimlCategory["template"], stars: string[], depth: number): string {
    if (typeof template === "function") return template(stars).trim();
    let out = template;

    // <srai>...</srai> → re-match recursivo
    if (depth < MAX_SRAI_DEPTH) {
      out = out.replace(/<srai>([\s\S]*?)<\/srai>/gi, (_m, inner: string) => {
        const redirect = this.match(this.substituteStars(inner, stars));
        return redirect ? redirect.text : "";
      });
    }

    // {fn:nombre}
    out = out.replace(/\{fn:(\w+)\}/g, (_m, name: string) => {
      const fn = this.fns[name];
      return fn ? fn(stars) : "";
    });

    out = this.substituteStars(out, stars);
    return out.trim();
  }

  private substituteStars(template: string, stars: string[]): string {
    return template
      .replace(/<star\s+index="(\d+)"\s*\/>/gi, (_m, idx: string) => stars[Number(idx) - 1] ?? "")
      .replace(/<star\s*\/>/gi, () => stars[0] ?? "");
  }
}
