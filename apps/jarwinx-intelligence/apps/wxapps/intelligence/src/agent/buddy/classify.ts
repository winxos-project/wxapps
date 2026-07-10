// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Clasificación semántica de eventos del Buddy (M8.4): Fact / Opportunity /
 * Issue / Pulse. Heurística por palabras clave en español; en producción se puede
 * sustituir por una llamada al LLM. Pura y testeable.
 */

import type { BuddyClass } from "./types";

const ISSUE = /\b(error|fallo|caíd|vencid|alerta|riesgo|supera|excede|crític)/i;
const OPPORTUNITY = /\b(oportunidad|ahorro|optimiz|mejora|renovación|descuento|propuesta)/i;
const PULSE = /\b(latido|salud|estado|ping|heartbeat|ok\b|nominal)/i;

/** Clasifica un texto en una de las cuatro categorías. */
export function classifyText(text: string): BuddyClass {
  if (ISSUE.test(text)) return "Issue";
  if (OPPORTUNITY.test(text)) return "Opportunity";
  if (PULSE.test(text)) return "Pulse";
  return "Fact";
}
