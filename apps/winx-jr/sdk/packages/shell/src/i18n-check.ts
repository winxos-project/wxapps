// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Verificación de paridad de catálogos i18n (ADR-0067 §EXP-8.6). Pura y
// testeable; la usa el CLI `tools/i18n/check-i18n.mjs` (job CI `i18n-check`)
// para fallar si una clave existe en una locale pero falta en otra.

export type CatalogLike = Partial<Record<string, Record<string, string>>>;

export interface ParityReport {
  /** Por locale, claves presentes en alguna locale pero ausentes en esta. */
  missing: Record<string, string[]>;
  ok: boolean;
}

/** Calcula la unión de claves y, por locale, las que le faltan. */
export function findMissingKeys(catalog: CatalogLike, locales: readonly string[]): ParityReport {
  const union = new Set<string>();
  for (const loc of locales) {
    for (const k of Object.keys(catalog[loc] ?? {})) union.add(k);
  }
  const missing: Record<string, string[]> = {};
  let ok = true;
  for (const loc of locales) {
    const have = catalog[loc] ?? {};
    const gaps = [...union].filter((k) => !(k in have)).sort();
    missing[loc] = gaps;
    if (gaps.length > 0) ok = false;
  }
  return { missing, ok };
}
