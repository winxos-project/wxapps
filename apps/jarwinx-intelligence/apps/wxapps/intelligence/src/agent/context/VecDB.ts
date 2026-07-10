// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `VecDB` — base de datos vectorial ligera para RAG (M4.9).
 *
 * Implementación mínima en memoria con producto punto (cosine similarity).
 * En producción se reemplaza por `sqlite-vec` + `transformers.js` para
 * embeddings reales (M4.9–M4.14), pero esta implementación es suficiente para
 * los tests y el prototipo M4.
 *
 * Arquitectura (M4):
 * - `EmbeddingProvider` — interfaz para generar vectores (mock | transformers.js | Ollama)
 * - `VecDB` — índice vectorial + CRUD de chunks
 * - `document.extract` tool — usa `VecDB` para indexar y buscar en documentos
 *
 * Módulo puro: sin IO, sin `@winx/*`.
 */

// ── Tipos ─────────────────────────────────────────────────────────────────────

export interface VecChunk {
  /** Identificador único del chunk. */
  id: string;
  /** ID del documento fuente. */
  documentId: string;
  /** Texto del chunk. */
  text: string;
  /** Vector de embedding (float32[]). */
  vector: number[];
  /** Metadata adicional (página, sección, etc.). */
  metadata: Record<string, unknown>;
}

export interface SearchResult {
  chunk: VecChunk;
  /** Similitud coseno (0–1). */
  score: number;
}

// ── EmbeddingProvider ─────────────────────────────────────────────────────────

/**
 * Interfaz del proveedor de embeddings. El mock usa vectores aleatorios;
 * la producción usa `transformers.js` o Ollama.
 */
export interface EmbeddingProvider {
  /** Dimensión del vector de embedding. */
  readonly dims: number;
  /** Genera el embedding para un texto. */
  embed(text: string): Promise<number[]>;
  /** Genera embeddings en batch (opcional, más eficiente). */
  embedBatch?(texts: string[]): Promise<number[][]>;
}

/**
 * Proveedor de embeddings mock: genera vectores deterministas basados en
 * el hash del texto. Solo para tests y desarrollo.
 */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly dims: number;

  constructor(dims = 128) {
    this.dims = dims;
  }

  embed(text: string): Promise<number[]> {
    // Genera vector determinista basado en los caracteres del texto
    const vec: number[] = new Array<number>(this.dims).fill(0);
    for (let i = 0; i < text.length; i++) {
      const idx = i % this.dims;
      vec[idx] = (vec[idx] ?? 0) + (text.charCodeAt(i) / 255);
    }
    // Normalizar a longitud 1
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
    return Promise.resolve(vec.map((v) => v / norm));
  }

  embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((t) => this.embed(t)));
  }
}

// ── VecDB ────────────────────────────────────────────────────────────────────

/**
 * Base de datos vectorial en memoria.
 * Para producción (sqlite-vec), esta clase se sustituye por una implementación
 * que delega en `aki.invoke("vec.index", ...)`.
 */
export class VecDB {
  private readonly chunks: Map<string, VecChunk> = new Map();
  private readonly embedder: EmbeddingProvider;

  constructor(embedder: EmbeddingProvider = new MockEmbeddingProvider()) {
    this.embedder = embedder;
  }

  // ── Indexación ───────────────────────────────────────────────────────────────

  /** Indexa un chunk de texto con su embedding. */
  async index(
    id: string,
    documentId: string,
    text: string,
    metadata: Record<string, unknown> = {}
  ): Promise<VecChunk> {
    const vector = await this.embedder.embed(text);
    const chunk: VecChunk = { id, documentId, text, vector, metadata };
    this.chunks.set(id, chunk);
    return chunk;
  }

  /** Indexa múltiples chunks en batch. */
  async indexBatch(
    items: Array<{ id: string; documentId: string; text: string; metadata?: Record<string, unknown> }>
  ): Promise<VecChunk[]> {
    if (this.embedder.embedBatch) {
      const texts = items.map((i) => i.text);
      const vectors = await this.embedder.embedBatch(texts);
      const result: VecChunk[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const vec = vectors[i];
        if (!item || !vec) continue;
        const chunk: VecChunk = {
          id: item.id,
          documentId: item.documentId,
          text: item.text,
          vector: vec,
          metadata: item.metadata ?? {},
        };
        this.chunks.set(chunk.id, chunk);
        result.push(chunk);
      }
      return result;
    }
    // Fallback secuencial
    const results: VecChunk[] = [];
    for (const item of items) {
      results.push(
        await this.index(item.id, item.documentId, item.text, item.metadata)
      );
    }
    return results;
  }

  /** Elimina todos los chunks de un documento. */
  deleteDocument(documentId: string): number {
    let count = 0;
    for (const [id, chunk] of this.chunks) {
      if (chunk.documentId === documentId) {
        this.chunks.delete(id);
        count++;
      }
    }
    return count;
  }

  // ── Búsqueda ──────────────────────────────────────────────────────────────────

  /**
   * Busca los `topK` chunks más similares a la query.
   * @param query Texto de consulta.
   * @param topK Número de resultados. Default: 5.
   * @param minScore Similitud mínima (0–1). Default: 0.0.
   */
  async search(
    query: string,
    topK = 5,
    minScore = 0.0
  ): Promise<SearchResult[]> {
    const queryVec = await this.embedder.embed(query);
    const results: SearchResult[] = [];

    for (const chunk of this.chunks.values()) {
      const score = cosineSimilarity(queryVec, chunk.vector);
      if (score >= minScore) {
        results.push({ chunk, score });
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  /** Lista todos los chunks de un documento. */
  getByDocument(documentId: string): VecChunk[] {
    return Array.from(this.chunks.values()).filter(
      (c) => c.documentId === documentId
    );
  }

  /** Total de chunks indexados. */
  get size(): number {
    return this.chunks.size;
  }
}

// ── Utilidad: cosine similarity ───────────────────────────────────────────────

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const ai = a[i] ?? 0;
    const bi = b[i] ?? 0;
    dot += ai * bi;
    normA += ai * ai;
    normB += bi * bi;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
