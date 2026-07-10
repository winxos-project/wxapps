// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/** Barrel del subsistema AIML (primera capa conversacional). */

export { AimlEngine, normalizeAiml } from "./AimlEngine";
export type { AimlCategory, AimlMatch, AimlDynamicFns } from "./AimlEngine";
export { matchPattern, scoreMatch } from "./match";
export { DEFAULT_ES_AIML, buildDefaultEsAiml, defaultDynamicFns } from "./default-es";

import { AimlEngine } from "./AimlEngine";
import { buildDefaultEsAiml } from "./default-es";

/** Crea un `AimlEngine` precargado con la base de conocimiento ES por defecto. */
export function createDefaultAimlEngine(opts: { now?: () => Date; threshold?: number } = {}): AimlEngine {
  const { categories, dynamicFns } = buildDefaultEsAiml(opts.now);
  return new AimlEngine(categories, { dynamicFns, threshold: opts.threshold });
}
