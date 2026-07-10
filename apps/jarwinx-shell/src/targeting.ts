// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * targeting.ts — Targeting de categorías AIML (ROADMAP jarwinx-aiml §5).
 *
 * Registra LOCALMENTE las frases que la capa AIML NO resuelve (caen al LLM) para
 * convertirlas luego en categorías AIML nuevas. Agrupa por forma normalizada y
 * lleva la frecuencia, de modo que los "huecos" más repetidos suben arriba como
 * candidatos a cubrir. Todo en el equipo (ADR-0003); nada sale fuera.
 *
 * Flujo de aprendizaje:
 *   usuario → AIML no resuelve → record() → candidates() (ranking por frecuencia)
 *           → se redactan categorías (manual o con ayuda) → aiml.learn() las añade.
 */

import { memNormalize } from "./memory.ts";

export interface TargetingFs {
  readText(path: string): string | null;
  appendLine(path: string, line: string): void;
  writeText(path: string, text: string): void;
  ensureDir(path: string): void;
}

export interface TargetingCandidate {
  norm: string;          // forma normalizada (clave del clúster)
  count: number;         // nº de veces visto
  samples: string[];     // ejemplos del texto original (acotado)
  lastTs: number;
}

export interface TargetingLike {
  record(text: string, meta?: { speaker?: string }): void;
  candidates(opts?: { limit?: number; minCount?: number }): TargetingCandidate[];
  clear(): void;
  readonly size: number;
}

interface TargetingRecord {
  ts: number;
  text: string;
  norm: string;
  speaker?: string;
}

interface Cluster {
  norm: string;
  count: number;
  samples: string[];
  lastTs: number;
}

export interface TargetingOptions {
  path?: string;
  fs?: TargetingFs;
  now?: () => number;
  /** Máximo de ejemplos originales por clúster. Default 5. */
  maxSamples?: number;
}

export class TargetingLog implements TargetingLike {
  private readonly path: string;
  private readonly fs: TargetingFs;
  private readonly now: () => number;
  private readonly maxSamples: number;
  private readonly clusters = new Map<string, Cluster>();

  constructor(opts: TargetingOptions = {}) {
    this.fs = opts.fs ?? nodeFs();
    this.path = opts.path ?? defaultPath();
    this.now = opts.now ?? (() => Date.now());
    this.maxSamples = opts.maxSamples ?? 5;
    this.load();
  }

  load(): void {
    this.clusters.clear();
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      try {
        const rec = JSON.parse(t) as TargetingRecord;
        this._index(rec);
      } catch {
        /* línea corrupta: se ignora */
      }
    }
  }

  record(text: string, meta: { speaker?: string } = {}): void {
    const norm = memNormalize(text);
    if (!norm) return;
    const rec: TargetingRecord = { ts: this.now(), text: text.trim(), norm };
    if (meta.speaker) rec.speaker = meta.speaker;
    this._index(rec);
    try {
      this.fs.ensureDir(this.path);
      this.fs.appendLine(this.path, JSON.stringify(rec));
    } catch {
      /* best-effort: el targeting nunca rompe el turno */
    }
  }

  candidates(opts: { limit?: number; minCount?: number } = {}): TargetingCandidate[] {
    const limit = opts.limit ?? 50;
    const minCount = opts.minCount ?? 1;
    return [...this.clusters.values()]
      .filter((c) => c.count >= minCount)
      .sort((a, b) => b.count - a.count || b.lastTs - a.lastTs)
      .slice(0, limit)
      .map((c) => ({ norm: c.norm, count: c.count, samples: c.samples.slice(), lastTs: c.lastTs }));
  }

  clear(): void {
    this.clusters.clear();
    try { this.fs.writeText(this.path, ""); } catch { /* best-effort */ }
  }

  get size(): number {
    let n = 0;
    for (const c of this.clusters.values()) n += c.count;
    return n;
  }

  private _index(rec: TargetingRecord): void {
    const norm = rec.norm || memNormalize(rec.text);
    if (!norm) return;
    let c = this.clusters.get(norm);
    if (!c) { c = { norm, count: 0, samples: [], lastTs: 0 }; this.clusters.set(norm, c); }
    c.count += 1;
    c.lastTs = Math.max(c.lastTs, rec.ts);
    if (rec.text && !c.samples.includes(rec.text) && c.samples.length < this.maxSamples) {
      c.samples.push(rec.text);
    }
  }
}

function nodeFs(): TargetingFs {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    appendLine(p, line) { fs.appendFileSync(p, line + "\n"); },
    writeText(p, text) { fs.writeFileSync(p, text); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}

function defaultPath(): string {
  const env = process.env["JARWINX_TARGETING_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/targeting.jsonl`;
}
