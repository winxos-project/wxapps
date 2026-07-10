// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del RAG del sistema (src/knowledge.ts + src/indexer.ts, ADR-0092).

import { describe, expect, test } from "bun:test";
import { KnowledgeStore, canonicalizePath, chunkText, type KnowledgeFs } from "../src/knowledge.ts";
import { SystemIndexer, type IndexSource } from "../src/indexer.ts";

function memFs(): KnowledgeFs & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return { store, readText: (p) => store.get(p) ?? null, writeText: (p, t) => store.set(p, t), ensureDir: () => {} };
}

describe("KnowledgeStore", () => {
  test("indexa, canonicaliza @winxos y recupera", () => {
    const ks = new KnowledgeStore({ fs: memFs(), path: "/k.jsonl", chunkChars: 300 });
    ks.upsertFile("sdk", "apps/SDK/packages/@winxos/ui/src/index.ts", "UI", "WinxApp del SDK con tema e i18n.");
    expect(ks.size).toBeGreaterThan(0);
    expect(ks.recall("WinxApp tema")[0]!.chunk.path).toContain("@winxos/ui");
    expect(canonicalizePath("a/@winxos/desktop/b")).toBe("a/@winxos/desktop/b");
  });

  test("incremental: sin cambios no reindexa", () => {
    const ks = new KnowledgeStore({ fs: memFs(), path: "/k.jsonl" });
    const t = "contenido estable";
    expect(ks.upsertFile("sdk", "a.ts", "A", t)).toBeGreaterThan(0);
    expect(ks.upsertFile("sdk", "a.ts", "A", t)).toBe(0);
  });

  test("persiste y recarga chunks + hashes", () => {
    const fs = memFs();
    const a = new KnowledgeStore({ fs, path: "/p.jsonl" });
    a.upsertFile("docs", "d.md", "D", "Nginx servidor web."); a.save();
    const b = new KnowledgeStore({ fs, path: "/p.jsonl" });
    expect(b.size).toBe(a.size);
    expect(b.recall("servidor web", { source: "docs" }).length).toBeGreaterThan(0);
  });

  test("chunkText trocea por párrafos", () => {
    const parts = chunkText("a".repeat(500) + "\n\n" + "b".repeat(500), 300);
    expect(parts.length).toBeGreaterThanOrEqual(2);
  });
});

describe("SystemIndexer", () => {
  test("indexa por lotes, incremental y reindexa lo cambiado", () => {
    const files: Record<string, string> = { "a.md": "# A\nsobre AKI", "b.ts": "x // RAG", "c.md": "# C\nWayland" };
    const src: IndexSource = { list: () => Object.keys(files), read: (p) => files[p] ?? null };
    const ks = new KnowledgeStore({ fs: memFs(), path: "/i.jsonl" });
    const idx = new SystemIndexer(ks, src);
    expect(idx.indexBatch(2).updated).toBe(2);
    expect(idx.indexBatch(2).done).toBe(true);
    expect(idx.indexBatch(2).updated).toBe(0); // sin cambios
    files["b.ts"] = "y // RAG actualizado";
    let upd = 0; for (let i = 0; i < 3; i++) upd += idx.indexBatch(2).updated;
    expect(upd).toBe(1);
    expect(ks.recall("wayland").length).toBeGreaterThan(0);
  });
});
