// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test, beforeEach } from "bun:test";
import { createAkiBridge } from "@winx/aki";
import type { AkiBridge } from "@winx/aki";

describe("@winx/aki — mock bridge", () => {
  let bridge: AkiBridge;

  beforeEach(async () => {
    bridge = await createAkiBridge();
  });

  test("listTools devuelve al menos 4 tools", async () => {
    const tools = await bridge.listTools();
    expect(tools.length).toBeGreaterThanOrEqual(4);
  });

  test("fs.list devuelve entries", async () => {
    const result = await bridge.invoke("fs.list", { path: "~/Documents" });
    expect(Array.isArray(result["entries"])).toBe(true);
  });

  test("fs.read devuelve content", async () => {
    const result = await bridge.invoke("fs.read", { path: "~/test.txt" });
    expect(typeof result["content"]).toBe("string");
  });

  test("fs.write devuelve success", async () => {
    const result = await bridge.invoke("fs.write", {
      path: "~/Documents/intelligence/test.txt",
      content: "hola",
    });
    expect(result["success"]).toBe(true);
  });

  test("notifications.send devuelve un id", async () => {
    const result = await bridge.invoke("notifications.send", {
      title: "Test",
      body: "Smoke test",
    });
    expect(typeof result["id"]).toBe("string");
  });

  test("tool desconocida lanza error", async () => {
    await expect(
      bridge.invoke("unknown.tool" as never, {})
    ).rejects.toThrow();
  });
});
