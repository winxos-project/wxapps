// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, test } from "bun:test";
import { publishEvent, requestCapabilities, subscribeEvent, type BusEvent } from "../src/app.ts";

type Call = { method: string; params?: unknown };

function installBridge(handler: (c: Call) => unknown): Call[] {
  const calls: Call[] = [];
  globalThis.__winxBridge = {
    call: async (method: string, params?: unknown) => {
      calls.push({ method, params });
      return handler({ method, params });
    },
  };
  return calls;
}

afterEach(() => {
  globalThis.__winxBridge = undefined;
});

describe("app bus client", () => {
  test("publishEvent forwards topic+payload", async () => {
    const calls = installBridge(() => ({ delivered: 2 }));
    const r = await publishEvent("clipboard.copy", { text: "hi" });
    expect(r.delivered).toBe(2);
    expect(calls[0]).toEqual({ method: "app.publishEvent", params: { topic: "clipboard.copy", payload: { text: "hi" } } });
  });

  test("requestCapabilities passes caps", async () => {
    installBridge(() => ({ granted: ["pub:x"], denied: [] }));
    const r = await requestCapabilities(["pub:x"]);
    expect(r.granted).toEqual(["pub:x"]);
  });

  test("subscribeEvent polls and delivers, close unsubscribes", async () => {
    const queue: BusEvent[] = [
      { topic: "doc.x", payload: 1, from: "p", ts: 0, seq: 1 },
    ];
    let tickCb: (() => void) | null = null;
    const calls = installBridge((c) => {
      if (c.method === "app.subscribeEvent") return { subId: "s1" };
      if (c.method === "app.pollEvents") return { events: queue.splice(0, queue.length) };
      if (c.method === "app.unsubscribe") return { ok: true };
      return {};
    });

    const seen: unknown[] = [];
    const sub = await subscribeEvent("doc.*", (e) => seen.push(e.payload), {
      setIntervalFn: (cb) => { tickCb = cb; return 1; },
      clearIntervalFn: () => { tickCb = null; },
    });
    expect(sub.subId).toBe("s1");

    tickCb!();                      // trigger one poll
    await new Promise((r) => setTimeout(r, 0));
    expect(seen).toEqual([1]);

    sub.close();
    expect(tickCb).toBe(null);
    expect(calls.some((c) => c.method === "app.unsubscribe")).toBe(true);
  });
});
