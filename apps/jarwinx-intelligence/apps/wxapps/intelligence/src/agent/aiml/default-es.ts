// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Base de conocimiento AIML por defecto en español (M1/AIML).
 *
 * Cubre la conversación trivial frecuente para resolverla sin LLM: saludos,
 * despedidas, cortesía, identidad/capacidades del agente, ayuda y fecha/hora.
 * Las consultas de negocio reales caen a las capas siguientes (shell AIML / LLM).
 */

import type { AimlCategory, AimlDynamicFns } from "./AimlEngine";

/** Funciones dinámicas para plantillas `{fn:...}` (reloj inyectable en tests). */
export function defaultDynamicFns(now: () => Date = () => new Date()): AimlDynamicFns {
  return {
    hora: () =>
      `Son las ${now().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}.`,
    fecha: () =>
      `Hoy es ${now().toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })}.`,
  };
}

export const DEFAULT_ES_AIML: AimlCategory[] = [
  // ── Saludos (con redirecciones srai) ──────────────────────────────────────────
  { pattern: "hola", template: "¡Hola! Soy Intelligence, tu agente de WinX OS. ¿En qué puedo ayudarte?" },
  { pattern: "hola *", template: "<srai>HOLA</srai>" },
  { pattern: "buenos dias", template: "<srai>HOLA</srai>" },
  { pattern: "buenas tardes", template: "<srai>HOLA</srai>" },
  { pattern: "buenas noches", template: "<srai>HOLA</srai>" },
  { pattern: "buenas", template: "<srai>HOLA</srai>" },
  { pattern: "que tal", template: "¡Muy bien! Listo para ayudarte. ¿Qué necesitas?" },
  { pattern: "como estas", template: "Estoy operativo y listo para ayudarte. ¿En qué trabajamos?" },

  // ── Cortesía ──────────────────────────────────────────────────────────────────
  { pattern: "gracias", template: "¡De nada! Aquí estoy para lo que necesites." },
  { pattern: "muchas gracias", template: "<srai>GRACIAS</srai>" },
  { pattern: "gracias *", template: "<srai>GRACIAS</srai>" },
  { pattern: "vale", template: "Perfecto. ¿Hay algo más en lo que pueda ayudarte?" },
  { pattern: "ok", template: "<srai>VALE</srai>" },
  { pattern: "perfecto", template: "<srai>VALE</srai>" },

  // ── Despedidas ────────────────────────────────────────────────────────────────
  { pattern: "adios", template: "¡Hasta pronto! Seguiré atento en segundo plano." },
  { pattern: "hasta luego", template: "<srai>ADIOS</srai>" },
  { pattern: "hasta pronto", template: "<srai>ADIOS</srai>" },
  { pattern: "nos vemos", template: "<srai>ADIOS</srai>" },
  { pattern: "chao", template: "<srai>ADIOS</srai>" },

  // ── Identidad y capacidades ───────────────────────────────────────────────────
  {
    pattern: "quien eres",
    template:
      "Soy Intelligence, el agente de IA local de WinX OS. Razono con un modelo en " +
      "tu equipo (sin nube), gestiono tareas de negocio y puedo actuar en el sistema " +
      "con tu confirmación.",
  },
  { pattern: "como te llamas", template: "<srai>QUIEN ERES</srai>" },
  { pattern: "que eres", template: "<srai>QUIEN ERES</srai>" },
  {
    pattern: "que puedes hacer",
    template:
      "Puedo responder preguntas, leer y extraer datos de documentos (facturas, " +
      "contratos), gestionar tareas en un Kanban, transcribir reuniones, y operar " +
      "herramientas del sistema con control graduado. Escribe '/ayuda' para ejemplos.",
  },
  { pattern: "ayuda", template: "<srai>QUE PUEDES HACER</srai>" },
  { pattern: "que sabes hacer", template: "<srai>QUE PUEDES HACER</srai>" },

  // ── Fecha / hora (plantillas dinámicas) ───────────────────────────────────────
  { pattern: "que hora es", template: "{fn:hora}" },
  { pattern: "dime la hora", template: "{fn:hora}" },
  { pattern: "que dia es hoy", template: "{fn:fecha}" },
  { pattern: "que fecha es", template: "{fn:fecha}" },
  { pattern: "dime la fecha", template: "{fn:fecha}" },

  // ── Afirmación / negación simples ─────────────────────────────────────────────
  { pattern: "si", template: "Entendido." },
  { pattern: "no", template: "De acuerdo, no hago nada." },
];

/** Crea la lista de categorías por defecto con sus funciones dinámicas. */
export function buildDefaultEsAiml(now?: () => Date): {
  categories: AimlCategory[];
  dynamicFns: AimlDynamicFns;
} {
  return { categories: DEFAULT_ES_AIML, dynamicFns: defaultDynamicFns(now) };
}
