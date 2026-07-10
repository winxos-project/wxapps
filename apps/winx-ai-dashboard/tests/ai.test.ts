// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/ai.ts";
import type { Model } from "../src/sidecar.ts";

const m = (loaded: boolean): Model => ({ id: "x", name: "x", size: "1G", loaded });

describe("winx-ai-dashboard summarize", () => {
  it("counts loaded + backend state", () => {
    expect(summarize([m(true), m(false)], true)).toBe("2 modelo(s) · 1 cargado(s) · backend conectado");
    expect(summarize([m(true)], false)).toBe("1 modelo(s) · 1 cargado(s) · modo demo");
  });
  it("no models", () => { expect(summarize([], false)).toBe("Sin modelos · modo demo"); });
});
