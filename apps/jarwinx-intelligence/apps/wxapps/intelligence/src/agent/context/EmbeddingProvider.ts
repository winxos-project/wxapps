// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * EmbeddingProvider (M4.3/M4.10/M4.11) — proveedores de embeddings y caché.
 *
 * Reutiliza la interfaz `EmbeddingProvider` y el `MockEmbeddingProvider` de
 * `VecDB` (fuente única). Añade:
 *   - `TransformersEmbeddingProvider`: transformers.js (all-MiniLM-L6-v2 /
 *     nomic-embed-text). El pipeline real se **inyecta** para no empaquetar el
 *     modelo en la lógica testeable.
 *   - `OllamaEmbeddingProvider`: endpoint local OpenAI-compatible (`/api/embeddings`),
 *     con `fetch` inyectable.
 *   - `CachedEmbeddingProvider`: caché por hash de contenido (M4.11), evita
 *     recalcular embeddings de chunks ya vistos.
 *   - `shouldSkipPath`: filtros de privacidad para no indexar secretos (M4.14).
 *
 * Offline-first y privacidad por diseño (ADR-0003): solo endpoints locales.
 */

import type { EmbeddingProvider } from "./VecDB";
import { MockEmbeddingProvider } from "./VecDB";

export type { EmbeddingProvider };
export { MockEmbeddingProvider };

// ── Transformers.js (DI) ────────────────────────────────────────────────────────

/** Pipeline mínimo de transformers.js inyectable: texto → vector. */
export type EmbedPipeline = (text: string) => Promise<number[]>;

export class TransformersEmbeddingProvider implements EmbeddingProvider {
  readonly dims: number;
  constructor(
    private readonly pipeline: EmbedPipeline,
    dims = 384, // all-MiniLM-L6-v2
  ) {
    this.dims = dims;
  }
  async embed(text: string): Promise<number[]> {
    return this.pipeline(text);
  }
  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((t) => this.pipeline(t)));
  }
}

// ── Ollama (DI fetch) ───────────────────────────────────────────────────────────

type EmbedFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface OllamaEmbeddingOptions {
  baseUrl?: string;
  model?: string;
  dims?: number;
  fetchFn?: EmbedFetch;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly dims: number;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly fetchFn: EmbedFetch;

  constructor(opts: OllamaEmbeddingOptions = {}) {
    this.baseUrl = opts.baseUrl ?? "http://127.0.0.1:11434";
    this.model = opts.model ?? "nomic-embed-text";
    this.dims = opts.dims ?? 768;
    this.fetchFn =
      opts.fetchFn ??
      (((url, init) => (globalThis.fetch as unknown as EmbedFetch)(url, init)) as EmbedFetch);
  }

  async embed(text: string): Promise<number[]> {
    const res = await this.fetchFn(`${this.baseUrl}/api/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, prompt: text }),
    });
    if (!res.ok) throw new Error("Ollama embeddings: respuesta no OK");
    const data = (await res.json()) as { embedding?: number[] };
    if (!Array.isArray(data.embedding)) throw new Error("Ollama embeddings: sin 'embedding'");
    return data.embedding;
  }
}

// ── Caché por hash de contenido (M4.11) ──────────────────────────────────────────

/** Hash FNV-1a de 32 bits en hex (rápido, determinista, sin deps). */
export function fnv1aHex(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export class CachedEmbeddingProvider implements EmbeddingProvider {
  readonly dims: number;
  private readonly cache = new Map<string, number[]>();
  public hits = 0;
  public misses = 0;

  constructor(private readonly inner: EmbeddingProvider) {
    this.dims = inner.dims;
  }

  async embed(text: string): Promise<number[]> {
    const key = fnv1aHex(text);
    const cached = this.cache.get(key);
    if (cached) {
      this.hits += 1;
      return cached;
    }
    this.misses += 1;
    const vec = await this.inner.embed(text);
    this.cache.set(key, vec);
    return vec;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((t) => this.embed(t)));
  }

  get cacheSize(): number {
    return this.cache.size;
  }
}

// ── Filtros de privacidad (M4.14) ─────────────────────────────────────────────────

const PRIVACY_PATTERNS: RegExp[] = [
  /\.env(\.|$)/i,
  /secret/i,
  /\bnif\b/i,
  /\biban\b/i,
  /node_modules\//i,
  /\.pem$/i,
  /\.key$/i,
  /id_rsa/i,
];

/** Indica si una ruta debe excluirse del indexado por privacidad (M4.14). */
export function shouldSkipPath(path: string): boolean {
  return PRIVACY_PATTERNS.some((re) => re.test(path));
}
