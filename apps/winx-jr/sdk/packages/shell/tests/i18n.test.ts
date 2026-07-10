// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { FALLBACK_LOCALE, localeFromLang, localeTag, translate, type Messages, type Locale } from "../src/i18n.tsx";
import { findMissingKeys } from "../src/i18n-check.ts";
import { formatNumber } from "../src/format.ts";

describe("localeFromLang", () => {
  test("maps language tags, defaults to es_ES (R0)", () => {
    expect(localeFromLang("fr-FR")).toBe("fr_FR");
    expect(localeFromLang("en-GB")).toBe("en_US");
    expect(localeFromLang("es-MX")).toBe("es_ES");
    expect(localeFromLang("de-DE")).toBe(FALLBACK_LOCALE);
    expect(localeFromLang(undefined)).toBe("es_ES");
  });
});

describe("translate fallback to es_ES", () => {
  const merged = {
    es_ES: { greet: "Hola", only_es: "Sólo ES" },
    en_US: { greet: "Hello" },
    fr_FR: { greet: "Bonjour" },
  } as unknown as Record<Locale, Messages>;
  test("uses active locale, falls back to ES, then key", () => {
    expect(translate(merged, "fr_FR", "greet")).toBe("Bonjour");
    expect(translate(merged, "en_US", "only_es")).toBe("Sólo ES"); // fallback ES
    expect(translate(merged, "en_US", "missing")).toBe("missing");
  });
  test("interpolates vars", () => {
    const m = { es_ES: { hi: "Hola {name}" } } as unknown as Record<Locale, Messages>;
    expect(translate(m, "es_ES", "hi", { name: "Ada" })).toBe("Hola Ada");
  });
});

describe("findMissingKeys", () => {
  test("detects gaps", () => {
    const r = findMissingKeys({ es_ES: { a: "1", b: "2" }, en_US: { a: "1" }, fr_FR: {} }, ["es_ES", "en_US", "fr_FR"]);
    expect(r.ok).toBe(false);
    expect(r.missing.en_US).toEqual(["b"]);
    expect(r.missing.fr_FR).toEqual(["a", "b"]);
  });
  test("ok when all locales share keys", () => {
    const r = findMissingKeys({ es_ES: { a: "1" }, en_US: { a: "1" }, fr_FR: { a: "1" } }, ["es_ES", "en_US", "fr_FR"]);
    expect(r.ok).toBe(true);
  });
});

describe("format", () => {
  test("localeTag + number formatting by locale", () => {
    expect(localeTag("es_ES")).toBe("es-ES");
    expect(formatNumber(1234.5, "fr_FR")).toContain("234"); // separadores localizados
  });
});
