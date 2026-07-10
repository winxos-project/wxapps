// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/backup.ts";

describe("winx-backup summarize", () => {
  it("counts snapshots + shows most recent", () => {
    expect(summarize([
      { id: "2", name: "b", date: "hoy" },
      { id: "1", name: "a", date: "ayer" },
    ])).toBe("2 snapshot(s) · último: hoy");
  });
  it("handles empty", () => {
    expect(summarize([])).toBe("Sin snapshots");
  });
});
