// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { formatBytes, formatTraffic } from "../src/format.ts";

describe("formatBytes", () => {
  it("0 y negativos -> 0 B", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-5)).toBe("0 B");
  });
  it("escala a KB/MB/GB", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(4_512_000)).toBe("4.3 MB");
    expect(formatBytes(2 * 1024 ** 3)).toBe("2.0 GB");
  });
  it("formatTraffic combina rx/tx", () => {
    expect(formatTraffic(1024, 0)).toBe("↓ 1.0 KB · ↑ 0 B");
  });
});
