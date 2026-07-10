// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Algoritmo de matching de patrones AIML con comodín `*` (una o más palabras).
 * Separado para poder testearlo de forma aislada.
 */

/**
 * Intenta casar `patternTokens` (puede contener `*`) contra `inputTokens`.
 * Devuelve el array de capturas de los comodines, o `null` si no casa.
 * Backtracking simple: un `*` captura el mínimo necesario y crece si hace falta.
 */
export function matchPattern(patternTokens: string[], inputTokens: string[]): string[] | null {
  const stars: string[] = [];

  function rec(pi: number, ii: number): boolean {
    if (pi === patternTokens.length) return ii === inputTokens.length;
    const tok = patternTokens[pi];
    if (tok === "*") {
      // El comodín consume al menos una palabra; probar de menor a mayor.
      for (let take = 1; ii + take <= inputTokens.length; take++) {
        const captured = inputTokens.slice(ii, ii + take).join(" ");
        stars.push(captured);
        if (rec(pi + 1, ii + take)) return true;
        stars.pop();
      }
      return false;
    }
    if (ii < inputTokens.length && inputTokens[ii] === tok) {
      return rec(pi + 1, ii + 1);
    }
    return false;
  }

  return rec(0, 0) ? stars : null;
}

/**
 * Score de la coincidencia (0–1), pensado como confianza para decidir si la capa
 * AIML resuelve o se delega al LLM:
 *   - Patrón sin comodines que casa exactamente → 1.0
 *   - Patrón con ≥1 token literal (ancla) + comodines → alto (≥0.7), mayor cuanto
 *     más específico (más literales respecto al total).
 *   - Patrón puramente comodín (catch-all, sin literales) → bajo (0.3) → se delega.
 */
export function scoreMatch(
  patternTokens: string[],
  _inputTokens: string[],
  stars: string[],
): number {
  const literals = patternTokens.filter((t) => t !== "*").length;
  const total = patternTokens.length || 1;
  if (literals === 0) return 0.3; // catch-all → preferir el LLM
  if (stars.length === 0) return 1; // coincidencia exacta literal
  return Math.min(1, 0.7 + 0.3 * (literals / total));
}
