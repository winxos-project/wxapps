// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { resolveRuntimeMode, selectInjectedNamespaces } from "../src/runtime-mode.ts";

describe("resolveRuntimeMode", () => {
  test("defaults: ui, windowed, all bindings", () => {
    const m = resolveRuntimeMode([], {});
    expect(m).toEqual({ headless: false, fullscreen: false, bindings: "all" });
  });
  test("headless via flag or env", () => {
    expect(resolveRuntimeMode(["--no-ui"], {}).headless).toBe(true);
    expect(resolveRuntimeMode([], { WINX_JR_HEADLESS: "1" }).headless).toBe(true);
  });
  test("fullscreen via env", () => {
    expect(resolveRuntimeMode([], { WINX_JR_FULLSCREEN: "1" }).fullscreen).toBe(true);
  });
  test("bindings list filters unknown namespaces", () => {
    const m = resolveRuntimeMode(["--bindings", "fs,app,nope"], {});
    expect(m.bindings).toEqual(["fs", "app"]);
  });
  test("env bindings used when no flag", () => {
    const m = resolveRuntimeMode([], { WINX_JR_BINDINGS: "app,lifecycle" });
    expect(m.bindings).toEqual(["app", "lifecycle"]);
  });
});

describe("selectInjectedNamespaces", () => {
  test("all returns every namespace", () => {
    expect(selectInjectedNamespaces("all").length).toBeGreaterThan(10);
  });
  test("minimal returns only requested", () => {
    expect(selectInjectedNamespaces(["fs", "app"])).toEqual(["fs", "app"]);
  });
});
