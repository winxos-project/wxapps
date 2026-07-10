// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * FollowupSuggester (M6.8) — sugiere 2-3 prompts de seguimiento en español bajo
 * el último mensaje del asistente.
 *
 * Usa el LLM si está disponible; si no, cae a un heurístico basado en palabras
 * clave del último turno. El módulo es puro (LLM inyectado) y testeable sin red.
 */

import type { LlmClient, LlmMessage } from "../providers/LlmClient";

export interface FollowupSuggesterOptions {
  llm?: LlmClient;
  /** Máximo de sugerencias. Default 3. */
  max?: number;
}

const SYSTEM_PROMPT =
  "Eres un asistente que propone preguntas de seguimiento en español. A partir de " +
  "la conversación, sugiere preguntas cortas y útiles que el usuario podría querer " +
  'hacer a continuación. Responde SOLO con un array JSON de strings, p.ej. ["...","..."].';

export class FollowupSuggester {
  private readonly llm?: LlmClient;
  private readonly max: number;

  constructor(opts: FollowupSuggesterOptions = {}) {
    this.llm = opts.llm;
    this.max = Math.max(1, Math.min(opts.max ?? 3, 4));
  }

  /** Genera sugerencias a partir del historial de un hilo. */
  async suggest(messages: LlmMessage[]): Promise<string[]> {
    if (messages.length === 0) return [];
    if (this.llm) {
      try {
        const raw = await this.llm.complete({
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: `Conversación:\n${messages
                .slice(-6)
                .map((m) => `${m.role}: ${m.content}`)
                .join("\n")}`,
            },
          ],
          temperature: 0.5,
        });
        const arr = this.parseArray(raw);
        if (arr.length > 0) return arr.slice(0, this.max);
      } catch {
        /* cae al heurístico */
      }
    }
    return this.heuristic(messages).slice(0, this.max);
  }

  private parseArray(raw: string): string[] {
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [];
    try {
      const parsed = JSON.parse(match[0]) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
      }
    } catch {
      /* ignore */
    }
    return [];
  }

  private heuristic(messages: LlmMessage[]): string[] {
    const last = messages[messages.length - 1]?.content.toLowerCase() ?? "";
    const out: string[] = [];
    if (/factura|invoice|cobr/.test(last)) {
      out.push("¿Quieres que revise las facturas vencidas?");
      out.push("¿Genero un informe de facturación de este mes?");
    }
    if (/contrato|contract/.test(last)) {
      out.push("¿Reviso qué contratos vencen pronto?");
    }
    if (/reunión|audio|meeting/.test(last)) {
      out.push("¿Transcribo y resumo la reunión?");
    }
    if (out.length === 0) {
      out.push("¿Quieres que profundice en algún punto?");
      out.push("¿Te preparo un resumen de lo anterior?");
      out.push("¿Hay alguna acción que deba crear como tarea?");
    }
    return out;
  }
}
