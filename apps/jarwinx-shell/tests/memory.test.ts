// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests de la memoria conversacional local (src/memory.ts, ADR-0003).
// Persistencia JSONL, recall léxico (RAG), perfil por persona y forget.

import { describe, expect, test } from "bun:test";
import { ConversationMemory, type MemoryFs } from "../src/memory.ts";

/** fs en memoria para no tocar disco real. */
function memFs(): MemoryFs & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    readText: (p) => store.get(p) ?? null,
    appendLine: (p, l) => store.set(p, (store.get(p) ?? "") + l + "\n"),
    writeText: (p, t) => store.set(p, t),
    ensureDir: () => {},
  };
}

describe("ConversationMemory", () => {
  test("persiste turnos y los recarga desde el JSONL", () => {
    const fs = memFs();
    const a = new ConversationMemory({ fs, path: "/m.jsonl" });
    a.setSpeaker("Xavier");
    a.appendTurn("user", "quiero el modo oscuro");
    a.appendTurn("assistant", "activado");
    expect(a.size).toBe(2);

    const b = new ConversationMemory({ fs, path: "/m.jsonl" });
    expect(b.size).toBe(2);
    expect(b.recent(2)[0]!.speaker).toBe("Xavier");
  });

  test("recall léxico recupera el turno relevante", () => {
    const m = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    m.appendTurn("user", "mi servidor preferido es nginx");
    m.appendTurn("user", "el gato come pescado");
    const hits = m.recall("qué servidor uso", { limit: 1 });
    expect(hits.length).toBe(1);
    expect(hits[0]!.turn.text).toContain("nginx");
  });

  test("recuerda hechos por persona (perfil)", () => {
    const m = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    m.remember("Ana", "ciudad", "Vigo");
    m.remember("Ana", "proyecto", "WinXOS");
    expect(m.profile("Ana")).toEqual({ ciudad: "Vigo", proyecto: "WinXOS" });
    expect(m.profile("otro")).toEqual({});
  });

  test("recent filtra por interlocutor", () => {
    const m = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    m.appendTurn("user", "soy Ana", { speaker: "Ana" });
    m.appendTurn("user", "soy Bea", { speaker: "Bea" });
    expect(m.recent(10, "Ana").every((t) => t.speaker === "Ana")).toBe(true);
    expect(m.recent(10, "Ana").length).toBe(1);
  });

  test("forget vacía memoria y disco", () => {
    const fs = memFs();
    const m = new ConversationMemory({ fs, path: "/m.jsonl" });
    m.appendTurn("user", "algo");
    m.forget();
    expect(m.size).toBe(0);
    expect(fs.store.get("/m.jsonl")).toBe("");
  });

  test("buildContext devuelve fragmentos recordados en orden temporal", () => {
    const m = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    m.setSpeaker("Xavier");
    m.appendTurn("user", "uso rust para el kernel");
    m.appendTurn("assistant", "rust es buena elección");
    const ctx = m.buildContext("rust kernel");
    expect(ctx).toContain("rust");
    expect(ctx).toContain("Xavier");
  });
});
