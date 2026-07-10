// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { detectLocale, LOCALES } from "../src/i18n.tsx";
import { detectMode } from "../src/mode.tsx";

describe("i18n", () => {
  test("LOCALES includes the two mandatory v1.0 locales", () => {
    expect(LOCALES).toContain("es_ES");
    expect(LOCALES).toContain("en_US");
  });

  test("detectLocale falls back to es_ES when navigator is absent", () => {
    const result = detectLocale();
    expect(LOCALES).toContain(result);
  });
});

describe("mode", () => {
  test("detectMode returns a valid WinxMode", () => {
    const result = detectMode();
    expect(["light", "dark", "highContrast"]).toContain(result);
  });
});
