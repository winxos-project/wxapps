// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * embedder.ts — Embedder local para el recall semántico de la memoria.
 *
 * Usa el endpoint de embeddings de Ollama (el MISMO runtime local que ya usa
 * JarWinX para el LLM): POST {baseUrl}/api/embeddings { model, prompt }.
 * Todo ocurre en el equipo (ADR-0003); no se abre red externa.
 *
 * Es OPCIONAL: si no hay modelo de embeddings configurado, la memoria usa el
 * recall léxico. El `fetch` se inyecta para poder testear sin Ollama.
 */

import type { AsyncEmbedder } from "./memory.ts";

/** Contrato mínimo de fetch (inyectable). */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface OllamaEmbedderOptions {
  model: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

export class OllamaEmbedder implements AsyncEmbedder {
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(opts: OllamaEmbedderOptions) {
    this.model = opts.model;
    this.baseUrl = (opts.baseUrl ?? "http://127.0.0.1:11434").replace(/\/$/, "");
    this.fetchImpl = opts.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
    this.timeoutMs = opts.timeoutMs ?? 10_000;
  }

  async embed(text: string): Promise<number[]> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/embeddings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: this.model, prompt: text }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`embeddings HTTP ${res.status}`);
      const data = (await res.json()) as { embedding?: number[] };
      if (!Array.isArray(data.embedding)) throw new Error("respuesta sin embedding");
      return data.embedding;
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * embedderFromEnv — Crea un OllamaEmbedder si `JARWINX_EMBED_MODEL` está puesto
 * (p.ej. "nomic-embed-text"); si no, devuelve null (→ recall léxico). Reusa la
 * misma URL de Ollama del shell (`JARWINX_OLLAMA_URL`).
 */
export function embedderFromEnv(): OllamaEmbedder | null {
  const model = process.env["JARWINX_EMBED_MODEL"];
  if (!model) return null;
  return new OllamaEmbedder({
    model,
    baseUrl: process.env["JARWINX_OLLAMA_URL"] ?? "http://127.0.0.1:11434",
  });
}
