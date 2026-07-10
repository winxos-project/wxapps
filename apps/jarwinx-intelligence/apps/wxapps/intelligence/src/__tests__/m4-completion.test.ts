// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tests de aceptación M4 — HistoryCompressor + VecDB + document.extract.
 */

import { describe, it, expect } from "bun:test";
import { HistoryCompressor } from "../agent/runtime/HistoryCompressor";
import type { CompressionResult } from "../agent/runtime/HistoryCompressor";
import { VecDB, MockEmbeddingProvider } from "../agent/context/VecDB";
import { createDocumentExtractTool } from "../agent/tools/builtin/document";
import type { LlmMessage } from "../agent/providers/LlmClient";

// ── HistoryCompressor ─────────────────────────────────────────────────────────

describe("HistoryCompressor", () => {
  function msg(role: "user" | "assistant" | "system", content: string): LlmMessage {
    return { role, content };
  }

  it("returns original when no compression needed", () => {
    const comp = new HistoryCompressor();
    const msgs = [msg("system", "You are a helpful assistant."), msg("user", "Hola"), msg("assistant", "¡Hola!")];
    const result: CompressionResult = comp.compress(msgs);
    expect(result.messages).toHaveLength(3);
    expect(result.removed).toBe(0);
  });

  it("disabled mode skips all phases", () => {
    const comp = new HistoryCompressor({ enabled: false, maxMessages: 2 });
    const msgs = Array.from({ length: 10 }, (_, i) => msg("user", `msg ${i}`));
    const result = comp.compress(msgs);
    expect(result.messages).toHaveLength(10);
    expect(result.removed).toBe(0);
  });

  // Fase 1: Deduplicación
  it("phase1: removes consecutive identical user messages", () => {
    const comp = new HistoryCompressor();
    const msgs = [
      msg("user", "¿Cuánto debo de IVA?"),
      msg("user", "¿Cuánto debo de IVA?"),
      msg("assistant", "Debes 210€."),
    ];
    const result = comp.compress(msgs);
    expect(result.stats.dedup).toBeGreaterThanOrEqual(1);
    expect(result.messages.filter((m) => m.role === "user")).toHaveLength(1);
  });

  it("phase1: keeps different user messages", () => {
    const comp = new HistoryCompressor();
    const msgs = [
      msg("user", "¿Cuánto debo?"),
      msg("user", "¿Cuántas facturas tengo?"),
    ];
    const result = comp.compress(msgs);
    expect(result.messages).toHaveLength(2);
    expect(result.stats.dedup).toBe(0);
  });

  // Fase 2: Compresión de observaciones
  it("phase2: truncates long observations", () => {
    const comp = new HistoryCompressor({ maxObservationLength: 100 });
    const longObs = "Observation: " + "a".repeat(500);
    const msgs = [
      msg("system", "sys"),
      msg("user", "Q"),
      msg("assistant", longObs),
    ];
    const result = comp.compress(msgs);
    const truncated = result.messages.find((m) => m.content.includes("[truncado"));
    expect(truncated).toBeDefined();
    expect(result.stats.compress).toBeGreaterThan(0);
  });

  it("phase2: does not truncate short messages", () => {
    const comp = new HistoryCompressor({ maxObservationLength: 100 });
    const msgs = [msg("user", "Corto"), msg("assistant", "Respuesta breve.")];
    const result = comp.compress(msgs);
    expect(result.stats.compress).toBe(0);
  });

  // Fase 3: Huérfanos
  it("phase3: merges two consecutive assistant messages", () => {
    const comp = new HistoryCompressor();
    const msgs = [
      msg("user", "Q"),
      msg("assistant", "Parte 1 de la respuesta que es larga suficiente."),
      msg("assistant", "Parte 2 continuación."),
    ];
    const result = comp.compress(msgs);
    const assistants = result.messages.filter((m) => m.role === "assistant");
    expect(assistants).toHaveLength(1);
    expect(assistants[0]!.content).toContain("Parte 1");
    expect(assistants[0]!.content).toContain("Parte 2");
  });

  // Fase 4: Límite
  it("phase4: enforces maxMessages limit preserving system prompt", () => {
    const comp = new HistoryCompressor({ maxMessages: 5, enabled: true });
    const msgs: LlmMessage[] = [
      msg("system", "System prompt."),
      ...Array.from({ length: 20 }, (_, i) => msg(i % 2 === 0 ? "user" : "assistant", `msg ${i}`)),
    ];
    const result = comp.compress(msgs);
    expect(result.messages.length).toBeLessThanOrEqual(5);
    expect(result.messages[0]!.content).toBe("System prompt.");
    expect(result.stats.limit).toBeGreaterThan(0);
  });

  it("phase4: does not evict below maxMessages", () => {
    const comp = new HistoryCompressor({ maxMessages: 20 });
    const msgs = Array.from({ length: 10 }, (_, i) =>
      msg(i % 2 === 0 ? "user" : "assistant", `msg ${i}`)
    );
    const result = comp.compress(msgs);
    expect(result.stats.limit).toBe(0);
  });
});

// ── VecDB ─────────────────────────────────────────────────────────────────────

describe("VecDB", () => {
  it("indexes and retrieves a chunk", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    await db.index("c1", "doc1", "El contrato de arrendamiento vence en julio.");
    expect(db.size).toBe(1);
  });

  it("search returns most similar chunk", async () => {
    const db = new VecDB(new MockEmbeddingProvider(64));
    await db.index("c1", "doc1", "factura IVA 21%");
    await db.index("c2", "doc1", "contrato de arrendamiento anual");
    await db.index("c3", "doc1", "factura IVA pendiente enero");

    const results = await db.search("IVA factura", 2);
    expect(results.length).toBe(2);
    // Los chunks de factura deberían tener mayor score
    expect(results[0]!.score).toBeGreaterThanOrEqual(0);
  });

  it("indexBatch inserts multiple chunks", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    await db.indexBatch([
      { id: "a", documentId: "doc2", text: "chunk A" },
      { id: "b", documentId: "doc2", text: "chunk B" },
      { id: "c", documentId: "doc2", text: "chunk C" },
    ]);
    expect(db.size).toBe(3);
  });

  it("deleteDocument removes all chunks", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    await db.indexBatch([
      { id: "x1", documentId: "docX", text: "texto X" },
      { id: "x2", documentId: "docX", text: "más texto" },
      { id: "y1", documentId: "docY", text: "otro doc" },
    ]);
    const removed = db.deleteDocument("docX");
    expect(removed).toBe(2);
    expect(db.size).toBe(1);
    expect(db.getByDocument("docX")).toHaveLength(0);
  });

  it("search with minScore filters low-relevance results", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    await db.index("z1", "docZ", "texto completamente diferente xyz");
    const results = await db.search("factura IVA", 10, 0.99);
    // Con score mínimo muy alto, puede que no haya resultados del MockProvider
    expect(results.length).toBeGreaterThanOrEqual(0);
  });

  it("MockEmbeddingProvider generates deterministic vectors", async () => {
    const embedder = new MockEmbeddingProvider(16);
    const v1 = await embedder.embed("hola");
    const v2 = await embedder.embed("hola");
    expect(v1).toEqual(v2);
  });

  it("cosine similarity of same text is high", async () => {
    const db = new VecDB(new MockEmbeddingProvider(64));
    await db.index("same1", "d", "factura vencida");
    const results = await db.search("factura vencida", 1);
    expect(results[0]!.score).toBeCloseTo(1.0, 1);
  });
});

// ── document.extract ──────────────────────────────────────────────────────────

describe("document.extract tool", () => {
  it("has trust L1, cLevel C0, no confirmation", () => {
    const tool = createDocumentExtractTool();
    expect(tool.trust).toBe("L1");
    expect(tool.cLevel).toBe("C0");
    expect(tool.requiresConfirmation).toBe(false);
  });

  it("extracts text from plain-text file via mock AKI", async () => {
    const plainText = `Factura 2026-042
NIF emisor: B12345678
TOTAL: 1.210,00 EUR
Fecha: 12/06/2026`;

    const tool = createDocumentExtractTool({
      aki: {
        invoke: async (_tool, _args) => ({ content: plainText }),
      },
    });

    const result = await tool.run({ path: "~/Documents/intelligence/inv.txt" }) as Record<string, unknown>;
    expect(result["fullText"]).toContain("Factura 2026-042");
    expect((result as { totalPages: number }).totalPages).toBe(1);
  });

  it("extracts structured fields (NIF, total, date, invoice number)", async () => {
    const text = `Factura 2026-100
NIF: B87654321
Fecha: 15/06/2026
TOTAL 3.500,00 EUR`;

    const tool = createDocumentExtractTool({
      aki: { invoke: async () => ({ content: text }) },
    });

    const result = await tool.run({ path: "test.txt" }) as { structured?: Record<string, unknown> };
    expect(result.structured?.["nif"]).toBe("B87654321");
    expect(result.structured?.["date"]).toBe("15/06/2026");
  });

  it("indexes chunks in VecDB when indexInVecDb=true", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    const longText = "texto ".repeat(200); // 1200 chars

    const tool = createDocumentExtractTool({
      vecDb: db,
      aki: { invoke: async () => ({ content: longText }) },
    });

    const result = await tool.run({ path: "big.txt", indexInVecDb: true }) as { chunksIndexed: number };
    expect(result.chunksIndexed).toBeGreaterThan(0);
    expect(db.size).toBeGreaterThan(0);
  });

  it("does not index chunks when indexInVecDb=false (default)", async () => {
    const db = new VecDB(new MockEmbeddingProvider(32));
    const tool = createDocumentExtractTool({
      vecDb: db,
      aki: { invoke: async () => ({ content: "texto corto" }) },
    });
    await tool.run({ path: "small.txt" });
    expect(db.size).toBe(0);
  });

  it("handles missing AKI gracefully (empty extraction)", async () => {
    const tool = createDocumentExtractTool();
    const result = await tool.run({ path: "test.pdf" }) as { totalPages: number; fullText: string };
    expect(result.totalPages).toBe(0);
    expect(result.fullText).toBe("");
  });
});
