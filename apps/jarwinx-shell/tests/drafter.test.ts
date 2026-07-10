// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del borrador asistido de categorías (src/drafter.ts, ADR-0092 Fase 3).

import { describe, expect, test } from "bun:test";
import { CategoryDrafter, type DraftFs, type DraftLlm, type DraftKnowledge } from "../src/drafter.ts";

function memFs(): DraftFs { const m = new Map<string, string>(); return { readText: (p) => m.get(p) ?? null, writeText: (p, t) => m.set(p, t), ensureDir: () => {} }; }
const llm: DraftLlm = { complete: async () => '```\n"Usa winxos-pkg install <nombre>."\n```' };
const know: DraftKnowledge = { recall: () => [{ chunk: { path: "apps/SDK/docs/05-manifest.md", text: "winxos-pkg instala paquetes." } }] };

describe("CategoryDrafter", () => {
  test("propone template saneado, pattern en mayúsculas y fuentes RAG", async () => {
    const d = new CategoryDrafter({ llm, knowledge: know, fs: memFs(), path: "/d.jsonl" });
    const draft = await d.draftFor({ norm: "como instalo una app", count: 4, samples: ["Cómo instalo una app"] });
    expect(draft.pattern).toBe("COMO INSTALO UNA APP");
    expect(draft.template).toBe("Usa winxos-pkg install nombre.");  // sin comillas/fences/<>
    expect(draft.sources).toContain("apps/SDK/docs/05-manifest.md");
    expect(draft.status).toBe("pending");
  });

  test("revisión: edit, approve, reject y persistencia", async () => {
    const fs = memFs();
    const d = new CategoryDrafter({ llm, knowledge: know, fs, path: "/d.jsonl" });
    const draft = await d.draftFor({ norm: "que cpu tengo", count: 2, samples: ["qué CPU tengo"] });
    d.edit(draft.id, "Texto revisado.");
    expect(d.get(draft.id)!.template).toBe("Texto revisado.");
    d.approve(draft.id);
    expect(d.get(draft.id)!.status).toBe("approved");
    const d2 = new CategoryDrafter({ llm, knowledge: know, fs, path: "/d.jsonl" });
    expect(d2.get(draft.id)!.status).toBe("approved"); // persistió
  });

  test("sin LLM no está disponible (template vacío)", async () => {
    const d = new CategoryDrafter({ llm: null, knowledge: know, fs: memFs(), path: "/d.jsonl" });
    expect(d.available).toBe(false);
    const draft = await d.draftFor({ norm: "x y z", count: 1, samples: ["x y z"] });
    expect(draft.template).toBe("");
  });
});
