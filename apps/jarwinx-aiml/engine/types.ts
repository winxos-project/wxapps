// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * types.ts — Tipos del motor JarWinX-AIML
 * Implementación nativa en TypeScript para winx-jr.
 */

/** Una categoría AIML: patrón (estímulo) + plantilla (respuesta). */
export interface AimlCategory {
  pattern: string;          // patrón normalizado, p.ej. "ABRE *"
  template: string;         // XML crudo de la plantilla
  that?: string;            // contexto: respuesta previa del bot
  topic?: string;           // contexto: tema activo
}

/**
 * tokenizeOriginal — Tokeniza preservando el texto original (con acentos
 * y minúsculas), alineado token a token con la versión normalizada.
 * Permite que las capturas de wildcard devuelvan el texto tal como se dijo.
 */
export function tokenizeOriginal(input: string): string[] {
  return input
    .trim()
    .replace(/[¿?¡!.,;:"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/** Resultado de una resolución del motor. */
export interface MatchResult {
  matched: boolean;
  text: string;             // texto de respuesta ya renderizado (sin <oob>)
  intents: ToolIntent[];    // intenciones de tool extraídas de los <oob>
  score: number;            // 1.0 exacto, <1.0 con wildcards
  raw?: string;             // plantilla renderizada completa (debug)
}

/** Intención de ejecutar una tool MCP del AKI. */
export interface ToolIntent {
  tool: string;             // p.ej. "apps.launch"
  args: Record<string, unknown>;
}

/** Configuración del motor. */
export interface EngineConfig {
  botPredicates: Record<string, string>;  // name, os, version, etc.
  defaultResponses: string[];              // respuestas cuando no hay match
}

export const DEFAULT_BOT_PREDICATES: Record<string, string> = {
  name: "JarWinX",
  os: "WinXOS",
  version: "1.0",
  language: "es",
};

/**
 * normalize — Normaliza el input del usuario al formato de matching AIML.
 * - Mayúsculas
 * - Quita acentos (los patrones se escriben sin acentos)
 * - Quita signos de puntuación
 * - Colapsa espacios
 */
export function normalize(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")   // elimina diacríticos
    .replace(/[¿?¡!.,;:"'()]/g, " ")    // puntuación a espacio
    .replace(/\s+/g, " ")               // colapsa espacios
    .trim();
}