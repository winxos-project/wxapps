// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests — cierre de gaps M2-M4: modes, prompts, Tokenizer, HistoryCompressor
// (token metrics), EmbeddingProvider, AstIndex, tools vec/ast, dashboard.
// Ejecutar: bun test __tests__/m1m5-gaps.test.ts

import { describe, test, expect } from "bun:test";

import {
  MODE_POLICIES,
  policyForMode,
  availableModes,
  cLevelAllowedInMode,
  isToolAllowedInMode,
  filterToolsByMode,
} from "../agent/modes";
import { getModePrompt, MODE_PROMPTS } from "../agent/prompts";
import { Tokenizer } from "../agent/runtime/Tokenizer";
import { HistoryCompressor } from "../agent/runtime/HistoryCompressor";
import {
  CachedEmbeddingProvider,
  OllamaEmbeddingProvider,
  TransformersEmbeddingProvider,
  fnv1aHex,
  shouldSkipPath,
  MockEmbeddingProvider,
} from "../agent/context/EmbeddingProvider";
import {
  AstIndex,
  RegexAstParser,
  MockAstParser,
  langForPath,
} from "../agent/context/AstIndex";
import { VecDB } from "../agent/context/VecDB";
import { createVecTools, chunkText } from "../agent/tools/builtin/vec";
import { createAstTools } from "../agent/tools/builtin/ast";
import { computeDashboard, formatKpi } from "../hooks/useDashboard";
import type { ToolDefinition } from "../agent/tools/Tool";
import type { LlmMessage } from "../agent/providers/LlmClient";

function tool(over: Partial<ToolDefinition>): ToolDefinition {
  return {
    id: "t", description: "", trust: "L1", cLevel: "C0",
    requiresConfirmation: false, modes: ["agent"],
    schema: { type: "object", properties: {} }, run: async () => ({}),
    ...over,
  };
}

// ── M3: modes ─────────────────────────────────────────────────────────────────────

describe("M3 — modos de agente", () => {
  test("hay 5 modos con política", () => {
    expect(availableModes().length).toBe(5);
    expect(policyForMode("agent").maxCLevel).toBe("C3");
    expect(policyForMode("explore").allowsWrite).toBe(false);
  });

  test("cLevelAllowedInMode respeta el techo", () => {
    expect(cLevelAllowedInMode("C0", "no_tools")).toBe(true);
    expect(cLevelAllowedInMode("C2", "explore")).toBe(false);
    expect(cLevelAllowedInMode("C3", "agent")).toBe(true);
  });

  test("lectura C0/L1 disponible en TODOS los modos (M3.3)", () => {
    const read = tool({ id: "fs.read", trust: "L1", cLevel: "C0", modes: ["agent"] });
    for (const m of availableModes()) {
      expect(isToolAllowedInMode(read, m.mode)).toBe(true);
    }
  });

  test("L2 escritura bloqueada en explore, permitida en agent", () => {
    const write = tool({ id: "business.write", trust: "L2", cLevel: "C1", modes: ["explore", "agent"] });
    expect(isToolAllowedInMode(write, "explore")).toBe(false);
    expect(isToolAllowedInMode(write, "agent")).toBe(true);
  });

  test("L3 irreversible solo en agent/task_agent", () => {
    const del = tool({ id: "record.delete", trust: "L3", cLevel: "C3", modes: ["agent", "task_agent"] });
    expect(isToolAllowedInMode(del, "task_planner")).toBe(false);
    expect(isToolAllowedInMode(del, "task_agent")).toBe(true);
  });

  test("filterToolsByMode filtra el conjunto", () => {
    const tools = [
      tool({ id: "fs.read", trust: "L1", cLevel: "C0" }),
      tool({ id: "email.send", trust: "L3", cLevel: "C3", modes: ["agent"] }),
    ];
    expect(filterToolsByMode(tools, "explore").map((t) => t.id)).toEqual(["fs.read"]);
  });
});

describe("M3 — prompts por modo", () => {
  test("cada modo tiene prompt en español", () => {
    for (const m of Object.keys(MODE_POLICIES) as Array<keyof typeof MODE_POLICIES>) {
      const p = getModePrompt(m);
      expect(p.length).toBeGreaterThan(40);
      expect(p.toLowerCase()).toContain("español");
    }
  });
  test("MODE_PROMPTS y MODE_POLICIES cubren los mismos modos", () => {
    expect(Object.keys(MODE_PROMPTS).sort()).toEqual(Object.keys(MODE_POLICIES).sort());
  });
});

// ── M4.1: Tokenizer + HistoryCompressor metrics ────────────────────────────────────

describe("M4.1 — Tokenizer", () => {
  test("count heurístico y exacto inyectado", () => {
    const t = new Tokenizer();
    expect(t.count("hola mundo")).toBeGreaterThan(0);
    const exact = new Tokenizer({ exact: () => 42 });
    expect(exact.count("lo que sea")).toBe(42);
  });

  test("levelFor escala con el uso de contexto", () => {
    const t = new Tokenizer();
    expect(t.levelFor(0, 1000)).toBe("Absent");
    expect(t.levelFor(550, 1000)).toBe("Low");
    expect(t.levelFor(750, 1000)).toBe("Medium");
    expect(t.levelFor(950, 1000)).toBe("High");
  });

  test("HistoryCompressor emite tokensBefore/after con tokenizer (M4.3)", () => {
    const msgs: LlmMessage[] = [
      { role: "system", content: "sys" },
      { role: "user", content: "a".repeat(2000) },
      { role: "assistant", content: "Observation: " + "b".repeat(2000) },
    ];
    const hc = new HistoryCompressor({
      maxObservationLength: 100,
      tokenizer: new Tokenizer(),
      contextWindow: 1000,
    });
    const r = hc.compress(msgs);
    expect(r.tokensBefore).toBeGreaterThan(0);
    expect(r.tokensAfter).toBeLessThanOrEqual(r.tokensBefore!);
    expect(r.level).toBeDefined();
  });
});

// ── M4.3: EmbeddingProvider ─────────────────────────────────────────────────────────

describe("M4.3 — EmbeddingProvider", () => {
  test("fnv1aHex determinista y shouldSkipPath de privacidad", () => {
    expect(fnv1aHex("hola")).toBe(fnv1aHex("hola"));
    expect(fnv1aHex("hola")).not.toBe(fnv1aHex("adios"));
    expect(shouldSkipPath("config/.env")).toBe(true);
    expect(shouldSkipPath("secrets/clave.pem")).toBe(true);
    expect(shouldSkipPath("src/app.ts")).toBe(false);
  });

  test("CachedEmbeddingProvider cachea por contenido (M4.11)", async () => {
    const cached = new CachedEmbeddingProvider(new MockEmbeddingProvider(8));
    await cached.embed("texto");
    await cached.embed("texto");
    await cached.embed("otro");
    expect(cached.hits).toBe(1);
    expect(cached.misses).toBe(2);
    expect(cached.cacheSize).toBe(2);
  });

  test("OllamaEmbeddingProvider parsea la respuesta (fetch inyectado)", async () => {
    const provider = new OllamaEmbeddingProvider({
      fetchFn: async () => ({ ok: true, json: async () => ({ embedding: [0.1, 0.2, 0.3] }) }),
    });
    expect(await provider.embed("x")).toEqual([0.1, 0.2, 0.3]);
  });

  test("TransformersEmbeddingProvider delega en el pipeline inyectado", async () => {
    const p = new TransformersEmbeddingProvider(async () => [1, 0, 0], 3);
    expect(p.dims).toBe(3);
    expect(await p.embed("x")).toEqual([1, 0, 0]);
  });
});

// ── M4.2: AstIndex ──────────────────────────────────────────────────────────────────

describe("M4.2 — AstIndex", () => {
  test("langForPath detecta por extensión", () => {
    expect(langForPath("a.ts")).toBe("typescript");
    expect(langForPath("a.py")).toBe("python");
    expect(langForPath("a.rs")).toBe("rust");
  });

  test("RegexAstParser extrae funciones, clases, interfaces (TS)", () => {
    const code = [
      "export function saludar() {}",
      "export class Agente {}",
      "interface Config {}",
      "type Id = string;",
    ].join("\n");
    const idx = new AstIndex(new RegexAstParser());
    const defs = idx.index("a.ts", code);
    const names = defs.map((d) => d.name).sort();
    expect(names).toEqual(["Agente", "Config", "Id", "saludar"]);
  });

  test("outline ordenado por línea y references entre ficheros", () => {
    const idx = new AstIndex(new RegexAstParser());
    idx.index("a.ts", "function foo() {}\nfunction bar() {}");
    idx.index("b.ts", "import { foo } from './a';\nfoo();");
    expect(idx.outline("a.ts").map((s) => s.name)).toEqual(["foo", "bar"]);
    const refs = idx.references("foo");
    expect(refs.length).toBeGreaterThanOrEqual(3); // def en a.ts + 2 usos en b.ts
    expect(refs.some((r) => r.path === "b.ts")).toBe(true);
  });

  test("parser AST inyectable (MockAstParser)", () => {
    const idx = new AstIndex(new MockAstParser([{ name: "X", kind: "class", line: 1 }]));
    expect(idx.index("z.ts", "irrelevante")[0]?.name).toBe("X");
  });
});

// ── M4.7/M4.12: tools ast/vec ───────────────────────────────────────────────────────

describe("M4 — tools vec/ast", () => {
  test("chunkText trocea por tamaño", () => {
    const chunks = chunkText("línea1\n".repeat(200), 100);
    expect(chunks.length).toBeGreaterThan(1);
  });

  test("vec.index respeta filtros de privacidad y vec.search devuelve resultados", async () => {
    const vecdb = new VecDB();
    const [search, index] = createVecTools({ vecdb });
    const skipped = (await index.run({ documentId: "d", text: "x", path: "secrets/.env" })) as {
      skipped: boolean;
    };
    expect(skipped.skipped).toBe(true);
    await index.run({ documentId: "doc1", text: "la factura vence el lunes\notra línea" });
    const results = (await search.run({ query: "factura", k: 3 })) as unknown[];
    expect(results.length).toBeGreaterThan(0);
  });

  test("ast.outline indexa al vuelo con readFile inyectado", async () => {
    const astIndex = new AstIndex(new RegexAstParser());
    const tools = createAstTools({
      astIndex,
      readFile: async () => "function uno() {}\nclass Dos {}",
    });
    const outline = tools.find((t) => t.id === "ast.outline")!;
    const result = (await outline.run({ path: "v.ts" })) as Array<{ name: string }>;
    expect(result.map((s) => s.name)).toEqual(["uno", "Dos"]);
  });

  test("ast tools son L1/C0 (lectura, disponibles en explore)", () => {
    const tools = createAstTools({ astIndex: new AstIndex() });
    for (const t of tools) {
      expect(t.trust).toBe("L1");
      expect(t.cLevel).toBe("C0");
      expect(t.modes).toContain("explore");
    }
  });
});

// ── M2.16: dashboard ────────────────────────────────────────────────────────────────

describe("M2.16 — dashboard", () => {
  test("computeDashboard une KPIs de negocio y métricas (≥5)", () => {
    const data = computeDashboard(
      {
        kpis: [
          { id: "revenue_monthly", label: "Facturación", value: 123400, unit: "EUR_cents", trend: "stable", changePercent: 0, periodStart: "", periodEnd: "", computedAt: "" },
        ],
        lastComputedAt: "2026-06-14T00:00:00Z",
      },
      {
        documents_processed_total: 5,
        automation_ratio: 0.75,
        avg_extraction_confidence: 0.9,
        email_approval_rate: 0.5,
        business_goal_completion_rate: 0.8,
      },
    );
    expect(data.kpis.length).toBeGreaterThanOrEqual(5);
  });

  test("formatKpi formatea moneda, porcentaje y ms", () => {
    expect(formatKpi({ id: "a", label: "", value: 12345, format: "currency_cents" })).toContain("€");
    expect(formatKpi({ id: "b", label: "", value: 0.75, format: "percent" })).toBe("75%");
    expect(formatKpi({ id: "c", label: "", value: 1234.6, format: "ms" })).toBe("1235 ms");
    expect(formatKpi({ id: "d", label: "", value: 7, format: "count" })).toBe("7");
  });
});
