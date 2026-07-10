// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { type Provider, summarize, usedPct } from "../src/storage.ts";

const p = (used: number, total: number, connected = true): Provider => ({ id: "x", name: "x", usedGb: used, totalGb: total, connected });

describe("winx-cloud storage", () => {
  it("usedPct", () => { expect(usedPct(p(12, 50))).toBe(24); expect(usedPct(p(1, 0))).toBe(0); });
  it("summarize aggregates connected", () => {
    expect(summarize([p(12, 50), p(180, 200), p(0, 15, false)])).toBe("2 proveedor(es) · 192/250 GB");
    expect(summarize([p(0, 1, false)])).toBe("Sin proveedores conectados");
  });
});
