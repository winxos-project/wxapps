// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `HistoryCompressor` — compresor de historial de conversación en 4 fases (M4.1).
 *
 * El historial crece con cada turno y puede superar la ventana de contexto del
 * LLM. El compresor reduce su tamaño manteniendo la coherencia semántica:
 *
 * **Fase 1 — Deduplicación** (`dedup`):
 *   Elimina mensajes idénticos o casi idénticos consecutivos (ej: el usuario
 *   repite la misma pregunta). Criterio: distancia de Levenshtein normalizada < 0.1.
 *
 * **Fase 2 — Compresión de observaciones** (`compress`):
 *   Acrota las observaciones largas de tools (>1000 chars) a los primeros N
 *   caracteres + "… [truncado]". Mantiene la lógica de razonamiento intacta.
 *
 * **Fase 3 — Reparación de huérfanos** (`orphan`):
 *   Un mensaje `assistant` seguido de otro `assistant` (sin `user` entre medio)
 *   es una huérfana de reintento. Se fusionan o se descarta el primero vacío.
 *
 * **Fase 4 — Límite duro** (`limit`):
 *   Si el historial sigue siendo más largo que `maxMessages`, se expulsan los
 *   mensajes más antiguos preservando siempre el primero (el system prompt).
 *
 * Módulo puro: sin IO, sin deps externas. Testeable directamente.
 */

import type { LlmMessage } from "../providers/LlmClient";
import type { Tokenizer, CompressionLevel } from "./Tokenizer";

// ── Opciones ──────────────────────────────────────────────────────────────────

export interface HistoryCompressorOptions {
  /**
   * Número máximo de mensajes tras la compresión (fase 4).
   * Default: 40. Incluye el system prompt.
   */
  maxMessages?: number;
  /**
   * Longitud máxima de una observación de tool antes de truncarla (fase 2).
   * Default: 800 caracteres.
   */
  maxObservationLength?: number;
  /**
   * Umbral de similaridad para deduplicación (0–1, valores bajos = más agresivo).
   * Default: 0.1 (10% de diferencia → duplicado).
   */
  dedupThreshold?: number;
  /**
   * Si `true`, ejecuta todas las fases. Si `false`, solo la fase 4 (límite).
   * Útil para deshabilitar el compresor en tests que necesitan historial completo.
   * Default: `true`.
   */
  enabled?: boolean;
  /**
   * Tokenizer opcional para emitir métricas de tokens (M4.3). Si se proporciona
   * junto con `contextWindow`, el resultado incluye `tokensBefore`, `tokensAfter`
   * y `level` (nivel de compresión sugerido por uso de contexto).
   */
  tokenizer?: Tokenizer;
  /** Ventana de contexto del modelo (tokens) para calcular el nivel. */
  contextWindow?: number;
}

// ── Resultado de compresión ───────────────────────────────────────────────────

export interface CompressionResult {
  /** Historial comprimido. */
  messages: LlmMessage[];
  /** Cuántos mensajes se eliminaron en total. */
  removed: number;
  /** Desglose por fase. */
  stats: {
    dedup: number;
    compress: number;
    orphan: number;
    limit: number;
  };
  /** Tokens antes de comprimir (si hay tokenizer). M4.3 */
  tokensBefore?: number;
  /** Tokens después de comprimir (si hay tokenizer). M4.3 */
  tokensAfter?: number;
  /** Nivel de compresión sugerido por uso de contexto (si hay contextWindow). */
  level?: CompressionLevel;
}

// ── HistoryCompressor ─────────────────────────────────────────────────────────

export class HistoryCompressor {
  private readonly maxMessages: number;
  private readonly maxObservationLength: number;
  private readonly dedupThreshold: number;
  private readonly enabled: boolean;
  private readonly tokenizer?: Tokenizer;
  private readonly contextWindow?: number;

  constructor(opts: HistoryCompressorOptions = {}) {
    this.maxMessages = opts.maxMessages ?? 40;
    this.maxObservationLength = opts.maxObservationLength ?? 800;
    this.dedupThreshold = opts.dedupThreshold ?? 0.1;
    this.enabled = opts.enabled ?? true;
    this.tokenizer = opts.tokenizer;
    this.contextWindow = opts.contextWindow;
  }

  /** Añade métricas de tokens al resultado si hay tokenizer configurado. */
  private withTokenMetrics(result: CompressionResult, original: LlmMessage[]): CompressionResult {
    if (!this.tokenizer) return result;
    const tokensBefore = this.tokenizer.countMessages(original);
    const tokensAfter = this.tokenizer.countMessages(result.messages);
    const out: CompressionResult = { ...result, tokensBefore, tokensAfter };
    if (this.contextWindow) out.level = this.tokenizer.levelFor(tokensBefore, this.contextWindow);
    return out;
  }

  /**
   * Comprime el historial en las 4 fases.
   * @param messages Historial original (no se muta).
   */
  compress(messages: LlmMessage[]): CompressionResult {
    if (!this.enabled) {
      return this.withTokenMetrics(
        {
          messages: [...messages],
          removed: 0,
          stats: { dedup: 0, compress: 0, orphan: 0, limit: 0 },
        },
        messages,
      );
    }

    let current = [...messages];
    const stats = { dedup: 0, compress: 0, orphan: 0, limit: 0 };
    const initial = current.length;

    // Fase 1: Deduplicación
    const afterDedup = this._phaseDedup(current);
    stats.dedup = current.length - afterDedup.length;
    current = afterDedup;

    // Fase 2: Compresión de observaciones largas
    const afterCompress = this._phaseCompress(current);
    stats.compress = afterCompress.compressedCount;
    current = afterCompress.messages;

    // Fase 3: Reparación de huérfanos
    const afterOrphan = this._phaseOrphan(current);
    stats.orphan = current.length - afterOrphan.length;
    current = afterOrphan;

    // Fase 4: Límite duro
    const afterLimit = this._phaseLimit(current);
    stats.limit = current.length - afterLimit.length;
    current = afterLimit;

    return this.withTokenMetrics(
      {
        messages: current,
        removed: initial - current.length,
        stats,
      },
      messages,
    );
  }

  // ── Fase 1: Deduplicación ──────────────────────────────────────────────────

  private _phaseDedup(messages: LlmMessage[]): LlmMessage[] {
    const result: LlmMessage[] = [];
    for (const msg of messages) {
      if (result.length === 0) {
        result.push(msg);
        continue;
      }
      const prev: LlmMessage | undefined = result[result.length - 1];
      // Solo deduplicar mensajes del mismo rol
      if (
        prev !== undefined &&
        prev.role === msg.role &&
        this._isSimilar(prev.content, msg.content)
      ) {
        // Descartar duplicado (mantener el más reciente)
        result.splice(result.length - 1, 1, msg);
      } else {
        result.push(msg);
      }
    }
    return result;
  }

  /**
   * Detecta si dos strings son "similares" (duplicados funcionales).
   * Implementación ligera: normaliza y compara longitudes + caracteres compartidos.
   * No usa Levenshtein completo para mantener el módulo puro y rápido.
   */
  private _isSimilar(a: string, b: string): boolean {
    const na = a.trim().toLowerCase();
    const nb = b.trim().toLowerCase();
    if (na === nb) return true;
    // Diferencia de longitud > 20% → no son duplicados
    const lenRatio = Math.abs(na.length - nb.length) / Math.max(na.length, nb.length, 1);
    if (lenRatio > 0.2) return false;
    // Compara bigramas compartidos (aproximación rápida a Jaccard)
    const bigramsA = new Set<string>();
    for (let i = 0; i < na.length - 1; i++) bigramsA.add(na.slice(i, i + 2));
    const bigramsB = new Set<string>();
    for (let i = 0; i < nb.length - 1; i++) bigramsB.add(nb.slice(i, i + 2));
    let shared = 0;
    for (const bg of bigramsB) {
      if (bigramsA.has(bg)) shared++;
    }
    const union = bigramsA.size + bigramsB.size - shared;
    const jaccard = union > 0 ? shared / union : 1;
    return jaccard >= 1 - this.dedupThreshold;
  }

  // ── Fase 2: Compresión de observaciones ────────────────────────────────────

  private _phaseCompress(messages: LlmMessage[]): {
    messages: LlmMessage[];
    compressedCount: number;
  } {
    let compressedCount = 0;
    const result = messages.map((msg) => {
      if (msg.role !== "assistant" && msg.role !== "user") return msg;
      if (msg.content.length <= this.maxObservationLength) return msg;

      // Solo truncar si parece una observación de tool (contiene "Observation:")
      const isObservation =
        msg.content.includes("Observation:") ||
        msg.content.includes("observation:") ||
        msg.content.startsWith("{") ||
        msg.content.startsWith("[");

      if (!isObservation) return msg;

      compressedCount++;
      return {
        ...msg,
        content:
          msg.content.slice(0, this.maxObservationLength) +
          `\n… [truncado, ${msg.content.length - this.maxObservationLength} chars omitidos]`,
      };
    });
    return { messages: result, compressedCount };
  }

  // ── Fase 3: Huérfanos ───────────────────────────────────────────────────────

  private _phaseOrphan(messages: LlmMessage[]): LlmMessage[] {
    const result: LlmMessage[] = [];
    for (const msg of messages) {
      const prev: LlmMessage | undefined = result[result.length - 1];

      // Dos mensajes assistant seguidos: fusionar si el primero está incompleto
      if (prev !== undefined && prev.role === "assistant" && msg.role === "assistant") {
        // Si el primero es muy corto (< 20 chars), descartarlo (truncado de reintento)
        if (prev.content.trim().length < 20) {
          result.splice(result.length - 1, 1, msg);
        } else {
          // Fusionar: añadir el segundo como continuación
          result.splice(result.length - 1, 1, {
            ...prev,
            content: prev.content + "\n\n" + msg.content,
          });
        }
      } else {
        result.push(msg);
      }
    }
    return result;
  }

  // ── Fase 4: Límite duro ─────────────────────────────────────────────────────

  private _phaseLimit(messages: LlmMessage[]): LlmMessage[] {
    if (messages.length <= this.maxMessages) return messages;

    // Preservar siempre el primer mensaje (system prompt)
    const first: LlmMessage | undefined = messages[0];
    const rest = messages.slice(1);
    const keep = rest.slice(rest.length - (this.maxMessages - 1));

    return first !== undefined ? [first, ...keep] : keep;
  }
}
