// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * graphmaster.ts — Árbol de matching de patrones (Graphmaster)
 * Estructura en árbol que indexa los patrones por palabras, con
 * soporte de wildcards '*' (uno o más) y '_' (prioridad alta).
 *
 * Orden de prioridad de matching en cada nivel (clásico AIML):
 *   1. '_'  (wildcard de máxima prioridad)
 *   2. palabra literal
 *   3. '*'  (wildcard de mínima prioridad)
 *
 * Contexto <that> y <topic>:
 *   Un mismo patrón (misma ruta de tokens) puede tener varias categorías
 *   distinguidas por su <that> (respuesta previa del bot) o su <topic>.
 *   Cada nodo terminal guarda TODAS sus categorías (en orden de inserción)
 *   y, al casar, se elige la más específica cuyo contexto encaje. Si en un
 *   nodo terminal ninguna categoría es elegible para el contexto actual,
 *   el matching hace backtracking hacia otras ramas (p.ej. un '*').
 */

import { AimlCategory } from "./types";

interface GraphNode {
  children: Map<string, GraphNode>;
  categories: AimlCategory[]; // categorías terminales en este nodo
}

export interface GraphMatch {
  category: AimlCategory;
  stars: string[];           // capturas (texto normalizado), en orden
  starSpans: Array<[number, number]>; // [inicio, fin) de cada captura en tokens
  score: number;
}

export class Graphmaster {
  private root: GraphNode = { children: new Map(), categories: [] };
  private count = 0;

  /** Inserta una categoría en el árbol. */
  add(cat: AimlCategory): void {
    const tokens = cat.pattern.split(" ").filter(Boolean);
    let node = this.root;
    for (const tok of tokens) {
      let next = node.children.get(tok);
      if (!next) {
        next = { children: new Map(), categories: [] };
        node.children.set(tok, next);
      }
      node = next;
    }
    node.categories.push(cat);
    this.count++;
  }

  get size(): number {
    return this.count;
  }

  /**
   * Busca la mejor categoría para un input normalizado, teniendo en cuenta
   * el contexto <that> (última respuesta del bot, ya normalizada) y <topic>.
   */
  match(input: string, thatCtx = "", topicCtx = ""): GraphMatch | null {
    const tokens = input.split(" ").filter(Boolean);
    const stars: string[] = [];
    const starSpans: Array<[number, number]> = [];
    const cat = this.matchNode(this.root, tokens, 0, stars, starSpans, thatCtx, topicCtx);
    if (!cat) return null;
    const score = stars.length === 0 ? 1.0 : 0.9 - 0.05 * stars.length;
    return { category: cat, stars, starSpans, score: Math.max(score, 0.5) };
  }

  /**
   * matchNode — Backtracking recursivo respetando el orden de prioridad.
   * Devuelve la categoría terminal elegible o null (lo que dispara el
   * backtracking hacia otras ramas).
   */
  private matchNode(
    node: GraphNode,
    tokens: string[],
    idx: number,
    stars: string[],
    spans: Array<[number, number]>,
    thatCtx: string,
    topicCtx: string
  ): AimlCategory | null {
    if (idx >= tokens.length) {
      return selectCategory(node.categories, thatCtx, topicCtx);
    }

    const word = tokens[idx];

    const underscore = node.children.get("_");
    if (underscore) {
      const r = this.matchWildcard(underscore, tokens, idx, stars, spans, thatCtx, topicCtx);
      if (r) return r;
    }

    const literal = node.children.get(word);
    if (literal) {
      const r = this.matchNode(literal, tokens, idx + 1, stars, spans, thatCtx, topicCtx);
      if (r) return r;
    }

    const starNode = node.children.get("*");
    if (starNode) {
      const r = this.matchWildcard(starNode, tokens, idx, stars, spans, thatCtx, topicCtx);
      if (r) return r;
    }

    return null;
  }

  /**
   * matchWildcard — Un wildcard consume entre 1 y N tokens. Probamos
   * la captura más corta primero (greedy mínimo) y hacemos backtracking.
   */
  private matchWildcard(
    wildNode: GraphNode,
    tokens: string[],
    idx: number,
    stars: string[],
    spans: Array<[number, number]>,
    thatCtx: string,
    topicCtx: string
  ): AimlCategory | null {
    for (let take = 1; idx + take <= tokens.length; take++) {
      const captured = tokens.slice(idx, idx + take).join(" ");
      stars.push(captured);
      spans.push([idx, idx + take]);
      const r = this.matchNode(wildNode, tokens, idx + take, stars, spans, thatCtx, topicCtx);
      if (r) return r;
      stars.pop();
      spans.pop();
    }
    return null;
  }
}

/**
 * selectCategory — De las categorías terminales de un nodo, elige la más
 * específica cuyo contexto <that>/<topic> encaje con el actual.
 * Prioridad: especificidad de <that> > especificidad de <topic> > última
 * insertada (las cargas posteriores ganan, p.ej. los ficheros core de
 * JarWinX cargados al final sobreescriben los de Alexia).
 * Devuelve null si NINGUNA categoría es elegible (→ backtracking).
 */
function selectCategory(
  cats: AimlCategory[],
  thatCtx: string,
  topicCtx: string
): AimlCategory | null {
  let best: AimlCategory | null = null;
  let bestRank = -1;
  for (const c of cats) {
    if (c.topic && c.topic !== topicCtx) continue;
    let thatRank = 0;
    if (c.that) {
      if (!thatPatternMatches(c.that, thatCtx)) continue;
      thatRank = 1 + c.that.split(" ").filter((t) => t && t !== "*" && t !== "_").length;
    }
    const topicRank = c.topic ? 1 : 0;
    const rank = thatRank * 100 + topicRank;
    if (rank >= bestRank) {
      bestRank = rank;
      best = c;
    }
  }
  return best;
}

/**
 * thatPatternMatches — ¿Casa el patrón de <that> (con wildcards _ y *) con
 * el contexto actual (última respuesta del bot, ya normalizada)? Booleano,
 * sin capturas (AIML <thatstar> no se usa en este corpus).
 */
function thatPatternMatches(pattern: string, input: string): boolean {
  const p = pattern.split(" ").filter(Boolean);
  const t = input.split(" ").filter(Boolean);
  return wildMatch(p, 0, t, 0);
}

function wildMatch(p: string[], pi: number, t: string[], ti: number): boolean {
  if (pi >= p.length) return ti >= t.length;
  const tok = p[pi];
  if (tok === "*" || tok === "_") {
    for (let take = 1; ti + take <= t.length; take++) {
      if (wildMatch(p, pi + 1, t, ti + take)) return true;
    }
    return false;
  }
  if (ti < t.length && t[ti] === tok) return wildMatch(p, pi + 1, t, ti + 1);
  return false;
}
