// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import {
  AliaProviderLayer,
  defaultSelect,
  type LoadResult,
  type ModelRunner,
} from "../alia-provider-layer.ts";

class MockRunner implements ModelRunner {
  loaded = new Set<string>();
  present: Set<string>;
  loadCalls: string[] = [];
  unloadCalls: string[] = [];
  pingMs: number | null = 5;

  constructor(present: string[]) {
    this.present = new Set(present);
  }
  async load(modelId: string): Promise<LoadResult> {
    this.loadCalls.push(modelId);
    if (this.pingMs === null) return { ok: false, reason: "backend-down" };
    if (!this.present.has(modelId)) return { ok: false, reason: "not-present" };
    this.loaded.add(modelId);
    return { ok: true };
  }
  async unload(modelId: string): Promise<void> {
    this.unloadCalls.push(modelId);
    this.loaded.delete(modelId);
  }
  async isLoaded(modelId: string): Promise<boolean> {
    return this.loaded.has(modelId);
  }
  async ping(): Promise<number | null> {
    return this.pingMs;
  }
}

const A = "alia-7b-instruct-q4_k_m";
const B = "alia-7b-instruct-q8_0";

describe("defaultSelect (tabla §6.4)", () => {
  test("maps hardware profiles", () => {
    expect(defaultSelect({ ramGB: 8, accelerator: "npu", vramGB: 0 })).toBe("alia-3b-instruct-q8_0");
    expect(defaultSelect({ ramGB: 8, accelerator: "gpu", vramGB: 8 })).toBe("alia-40b-instruct-q4_k_m");
    expect(defaultSelect({ ramGB: 32, accelerator: "none", vramGB: 0 })).toBe(B);
    expect(defaultSelect({ ramGB: 8, accelerator: "none", vramGB: 0 })).toBe(A);
  });
});

describe("AliaProviderLayer", () => {
  test("ensure loads a present model and is idempotent", async () => {
    const r = new MockRunner([A]);
    const apl = new AliaProviderLayer(r, { now: () => 1 });
    const s1 = await apl.ensure(A);
    expect(s1.state).toBe("ready");
    const s2 = await apl.ensure(A);
    expect(s2.state).toBe("ready");
    expect(r.loadCalls).toEqual([A]); // not reloaded
  });

  test("missing model → error with reason", async () => {
    const r = new MockRunner([]);
    const apl = new AliaProviderLayer(r);
    const s = await apl.ensure(A);
    expect(s.state).toBe("error");
    expect(s.error).toBe("not-present");
  });

  test("LRU eviction respects maxResident", async () => {
    let t = 0;
    const r = new MockRunner([A, B]);
    const apl = new AliaProviderLayer(r, { maxResident: 1, now: () => ++t });
    await apl.ensure(A);
    await apl.ensure(B); // must evict A
    expect(r.unloadCalls).toEqual([A]);
    expect(apl.residentCount()).toBe(1);
    expect(apl.status().find((s) => s.modelId === A)!.state).toBe("unloaded");
  });

  test("release unloads", async () => {
    const r = new MockRunner([A]);
    const apl = new AliaProviderLayer(r);
    await apl.ensure(A);
    await apl.release(A);
    expect(r.unloadCalls).toEqual([A]);
    expect(apl.residentCount()).toBe(0);
  });

  test("ensureForProfile uses injected selector", async () => {
    const r = new MockRunner([B]);
    const apl = new AliaProviderLayer(r, { maxResident: 2 });
    const s = await apl.ensureForProfile({ ramGB: 32, accelerator: "none", vramGB: 0 });
    expect(s.modelId).toBe(B);
    expect(s.state).toBe("ready");
  });

  test("health reports backend + residents", async () => {
    const r = new MockRunner([A]);
    const apl = new AliaProviderLayer(r);
    await apl.ensure(A);
    const h = await apl.health();
    expect(h.backendUp).toBe(true);
    expect(h.resident).toBe(1);
    expect(h.telemetryOff).toBe(true);
  });

  test("concurrent ensure de-duplicates in-flight load", async () => {
    const r = new MockRunner([A]);
    const apl = new AliaProviderLayer(r);
    const [s1, s2] = await Promise.all([apl.ensure(A), apl.ensure(A)]);
    expect(s1.state).toBe("ready");
    expect(s2.state).toBe("ready");
    expect(r.loadCalls).toEqual([A]); // single load
  });
});
