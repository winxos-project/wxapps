// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * knowledge.ts — Almacén de conocimiento del sistema para el RAG de JarWinX.
 *
 * A diferencia de la memoria conversacional (memory.ts), aquí viven DOCUMENTOS
 * del propio sistema: el WINXOS SDK (apps/SDK, scope canónico @winxos/*), su
 * documentación y ejemplos, y las docs del repositorio. Permite que JarWinX
 * explique, genere y opere el sistema con conocimiento de primera mano
 * (ADR-0092). Todo LOCAL (ADR-0003): nada sale del equipo.
 *
 * Recall léxico por defecto (offline); semántico opcional con AsyncEmbedder.
 * Persistencia JSONL local reescrita en bloque (el índice es acotado).
 */

import { memNormalize, type AsyncEmbedder } from "./memory.ts";

export interface KnowledgeFs {
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  ensureDir(path: string): void;
}

export interface KnowledgeChunk {
  id: string;        // `${path}#${i}`
  source: string;    // etiqueta de origen: "sdk" | "docs" | "code" | ...
  path: string;      // ruta lógica (con @winxos/* canónico)
  title: string;
  text: string;
  ts: number;
}

export interface KnowledgeHit {
  chunk: KnowledgeChunk;
  score: number;
}

export interface KnowledgeOptions {
  path?: string;
  fs?: KnowledgeFs;
  now?: () => number;
  asyncEmbedder?: AsyncEmbedder | null;
  /** Tamaño objetivo de chunk en caracteres. Default 900. */
  chunkChars?: number;
  maxChunks?: number;
}

const STOP = new Set([
  "el","la","los","las","un","una","de","del","a","con","sin","por","para","y","o",
  "que","se","su","en","al","como","mas","muy","ya","no","si","es","son",
]);

function tokenize(s: string): string[] {
  return memNormalize(s).split(" ").filter((t) => t.length > 1 && !STOP.has(t));
}
function dot(a: number[], b: number[]): number {
  let s = 0; const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i]! * b[i]!;
  return s;
}
function norm(a: number[]): number { return Math.sqrt(dot(a, a)) || 1; }

/** Normaliza una ruta del SDK al scope canónico @winxos/* (migración naming). */
export function canonicalizePath(path: string): string {
  return path.replace(/@winx\//g, "@winxos/");
}

/** djb2 simple para detectar cambios de contenido (incremental). */
export function contentHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

/** Trocea texto en chunks ~chunkChars respetando límites de párrafo/línea. */
export function chunkText(text: string, chunkChars = 900): string[] {
  const paras = text.split(/\n\s*\n/);
  const out: string[] = [];
  let cur = "";
  for (const p of paras) {
    const seg = p.trim();
    if (!seg) continue;
    if (cur.length + seg.length + 2 > chunkChars && cur) { out.push(cur.trim()); cur = ""; }
    if (seg.length > chunkChars) {
      // párrafo enorme: trocear por líneas
      for (const line of seg.split("\n")) {
        if (cur.length + line.length + 1 > chunkChars && cur) { out.push(cur.trim()); cur = ""; }
        cur += line + "\n";
      }
    } else {
      cur += seg + "\n\n";
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export class KnowledgeStore {
  private readonly path: string;
  private readonly fs: KnowledgeFs;
  private readonly now: () => number;
  private readonly asyncEmbedder: AsyncEmbedder | null;
  private readonly chunkChars: number;
  private readonly maxChunks: number;

  private chunks: KnowledgeChunk[] = [];
  private fileHash = new Map<string, string>();   // path -> hash
  private tokCache = new WeakMap<KnowledgeChunk, string[]>();
  private vecCache = new WeakMap<KnowledgeChunk, number[]>();
  private dirty = false;

  constructor(opts: KnowledgeOptions = {}) {
    this.fs = opts.fs ?? nodeFs();
    this.path = opts.path ?? defaultPath();
    this.now = opts.now ?? (() => Date.now());
    this.asyncEmbedder = opts.asyncEmbedder ?? null;
    this.chunkChars = opts.chunkChars ?? 900;
    this.maxChunks = opts.maxChunks ?? 20000;
    this.load();
  }

  load(): void {
    this.chunks = [];
    this.fileHash = new Map();
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      try {
        const rec = JSON.parse(t) as { kind: string } & Record<string, unknown>;
        if (rec.kind === "chunk") this.chunks.push(rec as unknown as KnowledgeChunk);
        else if (rec.kind === "file") this.fileHash.set(rec.path as string, rec.hash as string);
      } catch { /* línea corrupta ignorada */ }
    }
  }

  /** ¿El fichero ya está indexado con este contenido? (incremental). */
  isUpToDate(path: string, hash: string): boolean {
    return this.fileHash.get(canonicalizePath(path)) === hash;
  }

  /**
   * upsertFile — (Re)indexa un fichero: reemplaza sus chunks por los nuevos.
   * No persiste por sí mismo; llama a save() tras un lote.
   */
  upsertFile(source: string, rawPath: string, title: string, text: string): number {
    const path = canonicalizePath(rawPath);
    const hash = contentHash(text);
    if (this.fileHash.get(path) === hash) return 0; // sin cambios
    this.removeFile(path);
    const parts = chunkText(canonicalizeText(text), this.chunkChars);
    const ts = this.now();
    parts.forEach((p, i) => {
      this.chunks.push({ id: `${path}#${i}`, source, path, title, text: p, ts });
    });
    this.fileHash.set(path, hash);
    if (this.chunks.length > this.maxChunks) {
      this.chunks = this.chunks.slice(this.chunks.length - this.maxChunks);
    }
    this.dirty = true;
    return parts.length;
  }

  removeFile(rawPath: string): void {
    const path = canonicalizePath(rawPath);
    const before = this.chunks.length;
    this.chunks = this.chunks.filter((c) => c.path !== path);
    if (this.chunks.length !== before) this.dirty = true;
  }

  recall(query: string, opts: { limit?: number; source?: string } = {}): KnowledgeHit[] {
    const limit = opts.limit ?? 5;
    const qset = new Set(tokenize(query));
    if (qset.size === 0) return [];
    const pool = opts.source ? this.chunks.filter((c) => c.source === opts.source) : this.chunks;
    const hits: KnowledgeHit[] = [];
    for (const c of pool) {
      const toks = this._tokens(c);
      let overlap = 0;
      for (const t of toks) if (qset.has(t)) overlap++;
      if (overlap > 0) hits.push({ chunk: c, score: overlap });
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }

  async recallSemantic(query: string, opts: { limit?: number; source?: string } = {}): Promise<KnowledgeHit[]> {
    if (!this.asyncEmbedder) return this.recall(query, opts);
    const limit = opts.limit ?? 5;
    let pool = opts.source ? this.chunks.filter((c) => c.source === opts.source) : this.chunks;
    if (pool.length === 0) return [];
    if (pool.length > 512) pool = pool.slice(pool.length - 512);
    await Promise.all(pool.filter((c) => !this.vecCache.has(c)).map((c) => this._embed(c)));
    let q: number[];
    try { q = await this.asyncEmbedder.embed(memNormalize(query)); } catch { return this.recall(query, opts); }
    const qn = norm(q);
    const hits: KnowledgeHit[] = [];
    for (const c of pool) {
      const v = this.vecCache.get(c);
      if (!v) continue;
      const sim = dot(q, v) / (qn * norm(v));
      if (sim >= 0.2) hits.push({ chunk: c, score: sim });
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }

  buildContext(hits: KnowledgeHit[]): string {
    return hits.map((h) => `[${h.chunk.path}] ${h.chunk.text}`).join("\n---\n");
  }

  save(): void {
    if (!this.dirty) return;
    try {
      this.fs.ensureDir(this.path);
      const lines: string[] = [];
      for (const [path, hash] of this.fileHash) lines.push(JSON.stringify({ kind: "file", path, hash }));
      for (const c of this.chunks) lines.push(JSON.stringify({ kind: "chunk", ...c }));
      this.fs.writeText(this.path, lines.join("\n") + "\n");
      this.dirty = false;
    } catch { /* persistencia best-effort */ }
  }

  get size(): number { return this.chunks.length; }
  get fileCount(): number { return this.fileHash.size; }
  get semantic(): boolean { return this.asyncEmbedder !== null; }

  private _tokens(c: KnowledgeChunk): string[] {
    let t = this.tokCache.get(c);
    if (!t) { t = tokenize(c.text); this.tokCache.set(c, t); }
    return t;
  }
  private async _embed(c: KnowledgeChunk): Promise<void> {
    if (!this.asyncEmbedder || this.vecCache.has(c)) return;
    try { this.vecCache.set(c, await this.asyncEmbedder.embed(memNormalize(c.text))); } catch { /* skip */ }
  }
}

/** Mapea referencias @winxos/* → @winxos/* dentro del texto indexado (migración). */
function canonicalizeText(text: string): string {
  return text.replace(/@winx\/(ui|desktop|aki|sidecar|web-bridge|notifications|icons|registry|applet-kit|speech|embed|interwinxos)\b/g, "@winxos/$1");
}

function nodeFs(): KnowledgeFs {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    writeText(p, text) { fs.writeFileSync(p, text); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}
function defaultPath(): string {
  const env = process.env["JARWINX_KNOWLEDGE_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/knowledge.jsonl`;
}
