// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del targeting de categorías AIML (src/targeting.ts).

import { describe, expect, test } from "bun:test";
import { TargetingLog, type TargetingFs } from "../src/targeting.ts";

function memFs(): TargetingFs & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    readText: (p) => store.get(p) ?? null,
    appendLine: (p, l) => store.set(p, (store.get(p) ?? "") + l + "\n"),
    writeText: (p, t) => store.set(p, t),
    ensureDir: () => {},
  };
}

describe("TargetingLog", () => {
  test("agrupa por forma normalizada y cuenta frecuencia", () => {
    let t = 1;
    const log = new TargetingLog({ fs: memFs(), path: "/t.jsonl", now: () => t++ });
    log.record("Cómo configuro el RAID");
    log.record("como configuro el raid");   // misma forma normalizada
    log.record("otra pregunta distinta");
    const c = log.candidates();
    expect(c[0]!.count).toBe(2);
    expect(c[0]!.norm).toContain("raid");
    expect(c[0]!.samples.length).toBeGreaterThan(0);
  });

  test("minCount filtra los poco frecuentes", () => {
    const log = new TargetingLog({ fs: memFs(), path: "/t.jsonl" });
    log.record("a b c"); log.record("a b c");
    log.record("uno solo");
    expect(log.candidates({ minCount: 2 }).length).toBe(1);
  });

  test("persiste y recarga desde el JSONL", () => {
    const fs = memFs();
    const a = new TargetingLog({ fs, path: "/p.jsonl" });
    a.record("hola mundo"); a.record("hola mundo");
    const b = new TargetingLog({ fs, path: "/p.jsonl" });
    expect(b.candidates()[0]!.count).toBe(2);
  });

  test("clear vacía registro y disco", () => {
    const fs = memFs();
    const log = new TargetingLog({ fs, path: "/p.jsonl" });
    log.record("algo");
    log.clear();
    expect(log.candidates().length).toBe(0);
    expect(fs.store.get("/p.jsonl")).toBe("");
  });
});
