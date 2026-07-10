// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Tokenizer (M4.1/M4.2) — estimación de tokens y niveles de compresión.
 *
 * No empaqueta `tiktoken` en el bundle base: usa una heurística rápida (~4 chars
 * por token para texto latino, con ajuste por palabras) que es suficiente para
 * decidir cuándo comprimir el historial. Si se dispone de un tokenizador exacto
 * (tiktoken WASM / el del propio modelo), se inyecta vía `CountFn`.
 *
 * Niveles de compresión (M4.2): `Absent → Low → Medium → High`, configurables por
 * ventana de contexto del modelo (Phi-4-mini-es = 131 072 tokens).
 */

import type { LlmMessage } from "../providers/LlmClient";

export type CompressionLevel = "Absent" | "Low" | "Medium" | "High";

/** Función de conteo exacta inyectable (p.ej. tiktoken). */
export type CountFn = (text: string) => number;

export interface TokenizerOptions {
  /** Caracteres por token (heurística). Default 4. */
  charsPerToken?: number;
  /** Conteo exacto inyectado; si está, tiene prioridad sobre la heurística. */
  exact?: CountFn;
}

/** Umbrales (fracción de la ventana de contexto) para cada nivel. */
export const LEVEL_THRESHOLDS: ReadonlyArray<{ level: CompressionLevel; ratio: number }> = [
  { level: "High", ratio: 0.9 },
  { level: "Medium", ratio: 0.7 },
  { level: "Low", ratio: 0.5 },
  { level: "Absent", ratio: 0 },
];

export class Tokenizer {
  private readonly charsPerToken: number;
  private readonly exact?: CountFn;

  constructor(opts: TokenizerOptions = {}) {
    this.charsPerToken = opts.charsPerToken ?? 4;
    this.exact = opts.exact;
  }

  /** Estima (o cuenta) los tokens de un texto. */
  count(text: string): number {
    if (this.exact) return this.exact(text);
    if (!text) return 0;
    // Combinación de longitud y nº de palabras: max(chars/4, palabras).
    const byChars = Math.ceil(text.length / this.charsPerToken);
    const byWords = text.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(byChars, byWords);
  }

  /** Cuenta los tokens de una lista de mensajes (incluye overhead por mensaje). */
  countMessages(messages: LlmMessage[]): number {
    // +4 tokens de overhead por mensaje (rol, separadores), aproximación habitual.
    return messages.reduce((sum, m) => sum + this.count(m.content) + 4, 0);
  }

  /**
   * Determina el nivel de compresión necesario dado el uso actual respecto a la
   * ventana de contexto del modelo.
   */
  levelFor(usedTokens: number, contextWindow: number): CompressionLevel {
    if (contextWindow <= 0) return "Absent";
    const ratio = usedTokens / contextWindow;
    for (const { level, ratio: threshold } of LEVEL_THRESHOLDS) {
      if (ratio >= threshold) return level;
    }
    return "Absent";
  }

  /** Conveniencia: nivel de compresión para un conjunto de mensajes. */
  levelForMessages(messages: LlmMessage[], contextWindow: number): CompressionLevel {
    return this.levelFor(this.countMessages(messages), contextWindow);
  }
}

/** Tokenizer por defecto (heurístico). */
export const defaultTokenizer = new Tokenizer();
