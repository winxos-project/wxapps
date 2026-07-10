// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { expect, test } from "bun:test";
import { catalog } from "../src/i18n.ts";

test("i18n catalog has both required locales", () => {
  expect(catalog.es_ES).toBeDefined();
  expect(catalog.en_US).toBeDefined();
});

test("i18n es_ES and en_US expose identical keys (no missing translations)", () => {
  const es = Object.keys(catalog.es_ES ?? {}).sort();
  const en = Object.keys(catalog.en_US ?? {}).sort();
  expect(es).toEqual(en);
});

test("i18n has no empty strings", () => {
  for (const locale of [catalog.es_ES, catalog.en_US]) {
    for (const [key, value] of Object.entries(locale ?? {})) {
      expect(value, `empty value for ${key}`).not.toBe("");
    }
  }
});
