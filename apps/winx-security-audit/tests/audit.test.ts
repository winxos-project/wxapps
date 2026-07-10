// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/audit.ts";
import type { Finding, Severity } from "../src/sidecar.ts";

const f = (severity: Severity): Finding => ({ id: "x", severity, title: "t" });

describe("winx-security-audit summarize", () => {
  it("counts by severity", () => {
    expect(summarize([f("alta"), f("media"), f("media"), f("baja")]))
      .toBe("4 hallazgo(s) · 1 alta · 2 media · 1 baja");
  });
  it("clean system", () => { expect(summarize([])).toBe("Sin hallazgos · sistema conforme"); });
});
