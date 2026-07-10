// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { DEFAULT_A11Y, clampScale, cssVars, fromAppearance, glassEffects } from "../src/a11y.ts";

describe("clampScale", () => {
  test("bounds 1..2", () => {
    expect(clampScale(0.5)).toBe(1);
    expect(clampScale(3)).toBe(2);
    expect(clampScale(1.5)).toBe(1.5);
    expect(clampScale(Number.NaN)).toBe(1);
  });
});

describe("fromAppearance", () => {
  test("maps portal hints, leaves others untouched", () => {
    expect(fromAppearance({ contrast: 1, "reduce-motion": true })).toEqual({ highContrast: true, reduceMotion: true });
    expect(fromAppearance({})).toEqual({});
  });
});

describe("glassEffects", () => {
  test("reduce-motion disables animations and blur", () => {
    const fx = glassEffects({ ...DEFAULT_A11Y, reduceMotion: true });
    expect(fx.animations).toBe(false);
    expect(fx.blur).toBe(false);
  });
  test("high contrast disables transparency and blur", () => {
    const fx = glassEffects({ ...DEFAULT_A11Y, highContrast: true });
    expect(fx.transparency).toBe(false);
    expect(fx.blur).toBe(false);
  });
});

describe("cssVars", () => {
  test("emits scale and motion vars", () => {
    const v = cssVars({ ...DEFAULT_A11Y, fontScale: 1.5, largeCursor: true });
    expect(v["--winx-font-scale"]).toBe("1.5");
    expect(v["--winx-cursor-scale"]).toBe("1.6");
    expect(v["--winx-motion"]).toBe("1");
  });
});
