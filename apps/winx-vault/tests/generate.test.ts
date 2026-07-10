// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { charset, DEFAULT_OPTS, generatePassword, passwordStrength } from "../src/generate.ts";

describe("winx-vault generate", () => {
  it("respects length and charset", () => {
    const opts = { length: 24, upper: true, digits: true, symbols: false };
    const pw = generatePassword(opts);
    expect(pw.length).toBe(24);
    const cs = charset(opts);
    for (const ch of pw) expect(cs).toContain(ch);
    expect(/[!@#$]/.test(pw)).toBe(false); // symbols disabled
  });
  it("lower-only charset when all extras off", () => {
    expect(charset({ length: 8, upper: false, digits: false, symbols: false })).toBe("abcdefghijklmnopqrstuvwxyz");
  });
  it("strength grows with length + variety", () => {
    expect(passwordStrength("abc").score).toBeLessThan(passwordStrength("Abcdef1!xyzWQ234").score);
    expect(passwordStrength(generatePassword(DEFAULT_OPTS)).score).toBeGreaterThanOrEqual(3);
  });
});
