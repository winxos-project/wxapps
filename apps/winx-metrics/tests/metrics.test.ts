// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { barColor, level } from "../src/metrics.ts";

describe("winx-metrics thresholds", () => {
  it("level by usage", () => {
    expect(level(0)).toBe("ok");
    expect(level(69)).toBe("ok");
    expect(level(70)).toBe("warn");
    expect(level(89)).toBe("warn");
    expect(level(90)).toBe("crit");
    expect(level(100)).toBe("crit");
  });

  it("barColor maps levels to MUI colours", () => {
    expect(barColor(10)).toBe("success");
    expect(barColor(75)).toBe("warning");
    expect(barColor(95)).toBe("error");
  });
});
