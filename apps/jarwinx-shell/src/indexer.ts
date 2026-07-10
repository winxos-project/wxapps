// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * indexer.ts — Indexa el WINXOS SDK y las docs del repo en el KnowledgeStore.
 *
 * Recorre fuentes (apps/SDK con scope canónico @winxos/*, sus docs y ejemplos,
 * y la documentación del repositorio) y las trocea en el RAG de conocimiento del
 * sistema (ADR-0092). Es incremental (sólo reindexa lo cambiado, por hash) y
 * trabaja en LOTES para que el aprendizaje en reposo no acapare recursos.
 *
 * La fuente de ficheros se inyecta (IndexSource) → testeable sin disco; en
 * producción se usa `nodeSource(roots)` que camina el árbol real.
 */

import { KnowledgeStore, contentHash } from "./knowledge.ts";

/** Fuente de ficheros a indexar (inyectable). */
export interface IndexSource {
  /** Lista de rutas lógicas a indexar (estable entre llamadas). */
  list(): string[];
  /** Lee el contenido de una ruta, o null si no se puede. */
  read(path: string): string | null;
}

export interface IndexResult {
  scanned: number;   // ficheros mirados en esta pasada
  updated: number;   // ficheros (re)indexados
  chunks: number;    // chunks añadidos
  skipped: number;   // sin cambios
  done: boolean;     // true si se recorrió la lista entera
}

export interface SystemIndexerOptions {
  /** Etiqueta de origen para los chunks (default "sdk"). */
  sourceTag?: string;
  /** Deriva el título de un fichero (default: 1er encabezado md o basename). */
  titleOf?: (path: string, text: string) => string;
}

export class SystemIndexer {
  private readonly store: KnowledgeStore;
  private readonly source: IndexSource;
  private readonly sourceTag: string;
  private readonly titleOf: (path: string, text: string) => string;
  private cursor = 0;

  constructor(store: KnowledgeStore, source: IndexSource, opts: SystemIndexerOptions = {}) {
    this.store = store;
    this.source = source;
    this.sourceTag = opts.sourceTag ?? "sdk";
    this.titleOf = opts.titleOf ?? defaultTitle;
  }

  /**
   * indexBatch — Procesa hasta `limit` ficheros desde el cursor actual.
   * Devuelve `done=true` cuando recorre la lista entera (y reinicia el cursor
   * para la próxima ronda, recogiendo cambios). Pensado para el idle learner.
   */
  indexBatch(limit = 25): IndexResult {
    const files = this.source.list();
    const res: IndexResult = { scanned: 0, updated: 0, chunks: 0, skipped: 0, done: false };
    if (files.length === 0) { res.done = true; this.cursor = 0; return res; }
    if (this.cursor >= files.length) this.cursor = 0;

    const end = Math.min(this.cursor + limit, files.length);
    for (let i = this.cursor; i < end; i++) {
      const path = files[i]!;
      res.scanned++;
      const text = this.source.read(path);
      if (text == null) { res.skipped++; continue; }
      if (this.store.isUpToDate(path, contentHash(text))) { res.skipped++; continue; }
      const n = this.store.upsertFile(this.sourceTag, path, this.titleOf(path, text), text);
      res.updated++;
      res.chunks += n;
    }
    this.cursor = end;
    if (this.cursor >= files.length) { res.done = true; this.cursor = 0; }
    if (res.updated > 0) this.store.save();
    return res;
  }

  /** Indexa TODO de una vez (arranque inicial). */
  indexAll(): IndexResult {
    const acc: IndexResult = { scanned: 0, updated: 0, chunks: 0, skipped: 0, done: false };
    let guard = 0;
    do {
      const r = this.indexBatch(200);
      acc.scanned += r.scanned; acc.updated += r.updated; acc.chunks += r.chunks; acc.skipped += r.skipped;
      if (r.done) { acc.done = true; break; }
    } while (++guard < 10000);
    this.store.save();
    return acc;
  }
}

function defaultTitle(path: string, text: string): string {
  const m = text.match(/^\s*#\s+(.+)$/m);
  if (m) return m[1]!.trim();
  const base = path.split("/").pop() ?? path;
  return base;
}

// ---------------------------------------------------------------------------
// Fuente real (node): camina apps/SDK + docs del repo
// ---------------------------------------------------------------------------

export interface NodeSourceOptions {
  /** Extensiones a indexar (default: md, ts, tsx). */
  exts?: string[];
  /** Directorios a excluir (default: node_modules, dist, .git, build, .turbo). */
  excludeDirs?: string[];
  /** Tamaño máximo de fichero en bytes (default 200 KB). */
  maxBytes?: number;
}

/**
 * nodeSource — Fuente que camina una o varias raíces del repo. Las rutas que
 * devuelve son RELATIVAS a `repoRoot` (rutas lógicas), p. ej.
 * "apps/SDK/packages/@winxos/ui/src/index.ts".
 */
export function nodeSource(
  repoRoot: string,
  roots: string[],
  opts: NodeSourceOptions = {},
): IndexSource {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  const exts = new Set(opts.exts ?? [".md", ".ts", ".tsx"]);
  const excl = new Set(opts.excludeDirs ?? ["node_modules", "dist", ".git", "build", ".turbo", "coverage"]);
  const maxBytes = opts.maxBytes ?? 200 * 1024;

  function walk(absDir: string, acc: string[]): void {
    let entries: import("node:fs").Dirent[];
    try { entries = fs.readdirSync(absDir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith(".") && e.name !== ".") { if (excl.has(e.name)) continue; }
      const abs = path.join(absDir, e.name);
      if (e.isDirectory()) {
        if (excl.has(e.name)) continue;
        walk(abs, acc);
      } else if (e.isFile()) {
        if (!exts.has(path.extname(e.name))) continue;
        try { if (fs.statSync(abs).size > maxBytes) continue; } catch { continue; }
        acc.push(path.relative(repoRoot, abs).split(path.sep).join("/"));
      }
    }
  }

  return {
    list(): string[] {
      const acc: string[] = [];
      for (const r of roots) walk(path.join(repoRoot, r), acc);
      return acc.sort();
    },
    read(rel: string): string | null {
      try { return fs.readFileSync(path.join(repoRoot, rel), "utf8"); } catch { return null; }
    },
  };
}
