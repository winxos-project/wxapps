// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del aprendizaje en reposo (src/idle_learner.ts, ADR-0092 §2.7).

import { describe, expect, test } from "bun:test";
import { IdleLearner, type IdleIndexer } from "../src/idle_learner.ts";

function stubIndexer(seq: Array<{ scanned: number; updated: number; chunks: number; done: boolean }>): IdleIndexer {
  let i = 0;
  return { indexBatch: () => seq[Math.min(i++, seq.length - 1)]! };
}

describe("IdleLearner", () => {
  test("sólo trabaja en reposo; markActivity lo pausa", () => {
    let t = 0; const now = () => t;
    const il = new IdleLearner(
      { indexer: stubIndexer([{ scanned: 2, updated: 2, chunks: 4, done: false }]), now },
      { idleAfterMs: 100 },
    );
    expect(il.tick().reason).toBe("not-idle");
    t = 200;
    expect(il.tick().reason).toBe("indexed");
    il.markActivity();
    expect(il.tick().reason).toBe("not-idle");
  });

  test("cede ante sistema ocupado (isBusy)", () => {
    let t = 1000; const now = () => t;
    const il = new IdleLearner(
      { indexer: stubIndexer([{ scanned: 1, updated: 1, chunks: 1, done: true }]), now, isBusy: () => true },
      { idleAfterMs: 100 },
    );
    expect(il.tick().reason).toBe("busy");
  });

  test("idle-complete cuando no hay nada que indexar", () => {
    let t = 1000; const now = () => t;
    const il = new IdleLearner(
      { indexer: stubIndexer([{ scanned: 0, updated: 0, chunks: 0, done: true }]), now },
      { idleAfterMs: 100 },
    );
    // El reposo requiere que transcurra idleAfterMs desde la última actividad
    // (registrada en construcción); sin avanzar el reloj el estado es not-idle.
    t = 1200;
    expect(il.tick().reason).toBe("idle-complete");
  });
});
