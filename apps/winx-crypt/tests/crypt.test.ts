// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/crypt.ts";
import type { CryptVol } from "../src/sidecar.ts";

const v = (open: boolean): CryptVol => ({ id: "x", name: "x", device: "/dev/x", open });

describe("winx-crypt summarize", () => {
  it("counts open vs closed", () => {
    expect(summarize([v(true), v(false), v(false)])).toBe("3 volumen(es) LUKS · 1 abierto(s) · 2 cerrado(s)");
  });
  it("handles empty", () => { expect(summarize([])).toBe("Sin volúmenes cifrados"); });
});
