// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/cloud.ts";
import type { Remote } from "../src/sidecar.ts";

const r = (type: string): Remote => ({ id: type, name: type, type });

describe("winx-cloud-sync summarize", () => {
  it("counts remotes + distinct types", () => {
    expect(summarize([r("Drive"), r("S3"), r("Drive")])).toBe("3 remoto(s) · 2 tipo(s) de backend");
  });
  it("handles empty", () => { expect(summarize([])).toBe("Sin remotos configurados"); });
});
