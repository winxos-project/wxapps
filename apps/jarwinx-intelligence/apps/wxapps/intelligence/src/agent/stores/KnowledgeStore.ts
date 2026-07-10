// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { PrivacyFilter } from "./PrivacyFilter";

/**
 * KnowledgeStore — Base de conocimiento local del agente (RAG).
 *
 * Implementa un índice TF-IDF en memoria, construido a partir del historial
 * de conversaciones. No requiere embeddings ni red: todo se calcula localmente.
 *
 * Almacenamiento: ~/Documents/intelligence/knowledge-index.json (vía AKI)
 * En modo mock opera exclusivamente en memoria.
 *
 * Flujo:
 *   1. Al arrancar: `loadIndex()` — carga el índice desde disco.
 *   2. Tras cada conversación: `indexConversation()` — actualiza el índice.
 *   3. En cada turno del agente: `retrieve(query)` — devuelve los fragmentos
 *      más relevantes para enriquecer el contexto del LLM.
 */

export interface KnowledgeEntry {
  id: string;
  content: string;
  /** Tags para filtrado rápido (e.g. "conversation", "tool-eval", "feedback"). */
  tags: string[];
  createdAt: string; // ISO 8601
  /** TF-IDF term frequencies calculadas al indexar */
  tf: Record<string, number>;
}

export interface RetrievedChunk {
  entry: KnowledgeEntry;
  /** Puntuación TF-IDF normalizada [0-1] */
  score: number;
}

// ── Tokenización ──────────────────────────────────────────────────────────────

const STOPWORDS = new Set([
  "de", "la", "el", "en", "y", "a", "que", "los", "del", "se", "las",
  "por", "un", "una", "con", "para", "es", "son", "al", "o", "lo",
  "the", "a", "an", "is", "are", "was", "were", "and", "or", "in", "of",
  "to", "it", "that", "this", "for", "with", "on", "at", "by", "from",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-záéíóúüñ0-9\s]/gi, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function computeTf(tokens: string[]): Record<string, number> {
  const freq: Record<string, number> = {};
  for (const t of tokens) freq[t] = (freq[t] ?? 0) + 1;
  const total = tokens.length || 1;
  const tf: Record<string, number> = {};
  for (const [term, count] of Object.entries(freq)) {
    tf[term] = count / total;
  }
  return tf;
}

function cosineSimilarity(
  queryTokens: string[],
  entryTf: Record<string, number>,
  idf: Record<string, number>
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  const queryTf = computeTf(queryTokens);

  for (const [term, qtf] of Object.entries(queryTf)) {
    const weight = (idf[term] ?? 0.1) * qtf;
    const entryWeight = (idf[term] ?? 0.1) * (entryTf[term] ?? 0);
    dot += weight * entryWeight;
    normA += weight * weight;
  }
  for (const [term, etf] of Object.entries(entryTf)) {
    const w = (idf[term] ?? 0.1) * etf;
    normB += w * w;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ── KnowledgeStore ────────────────────────────────────────────────────────────

const INDEX_PATH = "~/Documents/intelligence/knowledge-index.json";

export class KnowledgeStore {
  private entries: Map<string, KnowledgeEntry> = new Map();
  /** IDF precalculado sobre todos los documentos del índice */
  private idf: Record<string, number> = {};
  private aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null;

  constructor(
    aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null = null
  ) {
    this.aki = aki;
  }

  // ── API pública ─────────────────────────────────────────────────────────────

  /**
   * Indexa un fragmento de texto con las etiquetas indicadas.
   * Devuelve el id generado.
   */
  async store(
    entry: Omit<KnowledgeEntry, "id" | "createdAt" | "tf">
  ): Promise<string> {
    // M6: redactar patrones sensibles antes de indexar (ADR-0003)
    const { text: safeContent, redactedCount } = PrivacyFilter.redact(entry.content);
    if (redactedCount > 0) {
      console.info(`[KnowledgeStore] ${redactedCount} patrón(es) sensible(s) redactado(s) antes de indexar`);
    }

    const id = `ke-${Date.now()}-${Math.floor(Math.random() * 1e5)}`;
    const tokens = tokenize(safeContent);
    const tf = computeTf(tokens);
    const full: KnowledgeEntry = {
      id,
      content: safeContent,
      tags: entry.tags,
      createdAt: new Date().toISOString(),
      tf,
    };
    this.entries.set(id, full);
    this.rebuildIdf();
    await this.persistIndex();
    return id;
  }

  /**
   * Recupera los `topK` fragmentos más relevantes para la query.
   * Usa TF-IDF con similitud coseno.
   */
  async retrieve(query: string, topK = 5): Promise<RetrievedChunk[]> {
    if (this.entries.size === 0) return [];

    const queryTokens = tokenize(query);
    if (queryTokens.length === 0) return [];

    const scored: RetrievedChunk[] = Array.from(this.entries.values()).map(
      (entry) => ({
        entry,
        score: cosineSimilarity(queryTokens, entry.tf, this.idf),
      })
    );

    return scored
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  /**
   * Indexa todos los mensajes de una conversación como entradas de conocimiento.
   * Sólo indexa respuestas del asistente (son las que contienen conocimiento útil).
   */
  async indexConversation(
    sessionId: string,
    messages: { role: string; content: string }[]
  ): Promise<void> {
    for (const msg of messages) {
      if (msg.role !== "assistant" || msg.content.trim().length < 50) continue;
      await this.store({
        content: msg.content,
        tags: ["conversation", sessionId],
      });
    }
  }

  /** Carga el índice persistido desde disco. */
  async loadIndex(): Promise<void> {
    if (!this.aki) return;
    try {
      const result = await this.aki.invoke("fs.read", {
        path: INDEX_PATH,
        encoding: "utf-8",
      }) as { content: string };

      const data = JSON.parse(result.content) as {
        entries: KnowledgeEntry[];
        idf: Record<string, number>;
      };

      this.entries.clear();
      for (const e of data.entries) {
        this.entries.set(e.id, e);
      }
      this.idf = data.idf;
    } catch {
      // No existe todavía — se crea al primer store()
    }
  }

  get size(): number {
    return this.entries.size;
  }

  // ── Internos ────────────────────────────────────────────────────────────────

  private rebuildIdf(): void {
    const N = this.entries.size;
    const df: Record<string, number> = {};
    for (const entry of this.entries.values()) {
      for (const term of Object.keys(entry.tf)) {
        df[term] = (df[term] ?? 0) + 1;
      }
    }
    this.idf = {};
    for (const [term, count] of Object.entries(df)) {
      this.idf[term] = Math.log((N + 1) / (count + 1)) + 1;
    }
  }

  private async persistIndex(): Promise<void> {
    if (!this.aki) return;
    try {
      await this.aki.invoke("fs.write", {
        path: INDEX_PATH,
        content: JSON.stringify(
          { entries: Array.from(this.entries.values()), idf: this.idf },
          null,
          2
        ),
        encoding: "utf-8",
      });
    } catch {
      // Best-effort
    }
  }
}

