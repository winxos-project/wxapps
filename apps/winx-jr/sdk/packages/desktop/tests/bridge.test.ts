// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { test, expect, beforeEach, afterEach } from "bun:test";
import { call, BridgeError, PermissionDeniedError } from "../src/_bridge.ts";

const originalBridge = globalThis.__winxBridge;

beforeEach(() => {
  globalThis.__winxBridge = {
    call: async (method, params) => {
      if (method === "test.echo") return params;
      if (method === "test.denied") throw new Error("EPERM denied");
      throw new Error("ENOENT");
    },
  };
});

afterEach(() => {
  globalThis.__winxBridge = originalBridge;
});

test("call returns bridge value", async () => {
  const result = await call<{ x: number }>("test.echo", { x: 42 });
  expect(result.x).toBe(42);
});

test("call throws PermissionDeniedError on EPERM", async () => {
  await expect(call("test.denied")).rejects.toBeInstanceOf(PermissionDeniedError);
});

test("call throws BridgeError when no bridge present", async () => {
  globalThis.__winxBridge = undefined;
  await expect(call("anything")).rejects.toBeInstanceOf(BridgeError);
});
