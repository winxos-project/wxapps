// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/usb.ts";

describe("winx-usb-writer summarize", () => {
  it("counts devices", () => {
    expect(summarize([{ id: "sdb", name: "sdb", size: "32G", model: "x" }])).toContain("1 unidad");
  });
  it("prompts when none", () => { expect(summarize([])).toBe("Conecta una unidad USB"); });
});
