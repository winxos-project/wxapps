// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { LlmClient, LlmCompletionOptions } from "./LlmClient";

/**
 * Respuestas ReAct predefinidas para distintos tipos de intención.
 * El mock detecta palabras clave en el último mensaje del usuario
 * y genera una secuencia de pasos Thought/Action/Observation realista.
 */

interface ReActScript {
  thought: string;
  action?: string;
  actionInput?: Record<string, unknown>;
  finalAnswer: string;
}

function detectIntent(userText: string): ReActScript {
  const lower = userText.toLowerCase();

  if (lower.includes("fichero") || lower.includes("archivo") || lower.includes("lista") || lower.includes("directori")) {
    return {
      thought:
        "El usuario quiere ver el contenido de un directorio. Usaré fs.list para obtener la lista de ficheros.",
      action: "fs.list",
      actionInput: { path: "~/Documents/intelligence" },
      finalAnswer:
        "He listado el directorio ~/Documents/intelligence. Encontré los siguientes elementos: conversaciones/ (carpeta), tools-generadas/ (carpeta), knowledge.json (fichero, 2 KB). ¿Quieres que abra alguno?",
    };
  }

  if (lower.includes("lee") || lower.includes("leer") || lower.includes("contenido")) {
    return {
      thought:
        "El usuario quiere leer el contenido de un fichero. Invocaré fs.read con la ruta más probable.",
      action: "fs.read",
      actionInput: { path: "~/Documents/intelligence/knowledge.json" },
      finalAnswer:
        "He leído el fichero knowledge.json. El contenido es una base de conocimiento vacía lista para ser poblada por el agente en la Fase 4 (KnowledgeStore).",
    };
  }

  if (lower.includes("notificaci") || lower.includes("avisa") || lower.includes("alerta")) {
    return {
      thought:
        "El usuario quiere enviar una notificación del sistema. Usaré notifications.send.",
      action: "notifications.send",
      actionInput: { title: "Intelligence", body: "Acción completada con éxito." },
      finalAnswer:
        "Notificación enviada al sistema. Aparecerá en el centro de notificaciones de WinX.",
    };
  }

  if (lower.includes("portapapeles") || lower.includes("clipboard") || lower.includes("copia")) {
    return {
      thought:
        "El usuario quiere interactuar con el portapapeles. Leeré su contenido actual.",
      action: "clipboard.read",
      actionInput: {},
      finalAnswer:
        "He leído el portapapeles. El contenido actual es: '[MOCK] Contenido del portapapeles'. ¿Quieres que lo modifique?",
    };
  }

  if (lower.includes("herramienta") || lower.includes("tool") || lower.includes("mcp") || lower.includes("capacidad")) {
    return {
      thought:
        "El usuario pregunta sobre las herramientas disponibles. Puedo responder directamente sin invocar ninguna tool.",
      finalAnswer:
        "Tengo acceso a las siguientes herramientas MCP a través del AKI Bridge: fs.read, fs.write, fs.list, notifications.send, clipboard.read, clipboard.write. En la Fase 2 podré generar nuevas herramientas dinámicamente según tus necesidades.",
    };
  }

  if (lower.includes("hola") || lower.includes("buenos") || lower.includes("hey")) {
    return {
      thought:
        "Es un saludo. No necesito invocar ninguna herramienta; puedo responder directamente.",
      finalAnswer:
        "¡Hola! Soy Intelligence, tu agente IA autónomo con capacidad de auto-extensión vía MCP. Puedo ayudarte a gestionar ficheros, enviar notificaciones y, en versiones futuras, crear nuevas herramientas según lo que necesites. ¿En qué puedo ayudarte hoy?",
    };
  }

  // Respuesta genérica para cualquier otro input
  return {
    thought:
      "El usuario ha enviado un mensaje general. Analizaré si necesito usar alguna herramienta o puedo responder directamente. En este caso puedo responder con el conocimiento disponible.",
    finalAnswer: `He procesado tu consulta: "${userText}". Soy un agente en Fase 1 — el LLM local (Qwen2.5-7b-q4) se integrará completamente cuando el runtime jarwinx-models esté disponible. Por ahora opero con respuestas guiadas y acceso real al AKI Bridge mock.`,
  };
}

/**
 * Formatea la respuesta del mock respetando la semántica ReAct: una respuesta
 * del modelo contiene **o** una acción (Thought + Action + Action Input, y se
 * detiene a esperar la Observation del sistema) **o** una respuesta final
 * (Thought + Final Answer), nunca ambas en el mismo turno.
 */
function formatActionStep(script: ReActScript): string {
  return [
    `Thought: ${script.thought}`,
    `Action: ${script.action}`,
    `Action Input: ${JSON.stringify(script.actionInput ?? {})}`,
  ].join("\n");
}

function formatFinalStep(thought: string, finalAnswer: string): string {
  return [`Thought: ${thought}`, `Final Answer: ${finalAnswer}`].join("\n");
}

/**
 * Delay por palabra del streaming simulado. En tests (`NODE_ENV==="test"`) es 0
 * para que el ReAct loop sea determinista y rápido (los sleeps artificiales
 * acumulados en un turno con acción + respuesta superaban el timeout por defecto
 * de bun test); en dev/prod conserva el efecto visual de escritura progresiva.
 */
const STREAM_DELAY_MS = process.env["NODE_ENV"] === "test" ? 0 : 10;

/** Emite el texto carácter a carácter con delay para simular streaming. */
async function* emitStream(text: string, delayMs = STREAM_DELAY_MS): AsyncIterable<string> {
  // Emitir por palabras para mayor fluidez visual
  const words = text.split(/(\s+)/);
  for (const word of words) {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs + Math.random() * 6));
    yield word;
  }
}

/**
 * Cliente LLM de mock para desarrollo offline.
 * Simula respuestas en formato ReAct basándose en el último mensaje del usuario.
 */
export class MockLlmClient implements LlmClient {
  readonly modelId = "mock-react-v1";

  async complete(options: LlmCompletionOptions): Promise<string> {
    const messages = options.messages;
    const lastMsg = messages[messages.length - 1];
    // Tras una Observation sintética, el sistema ya ejecutó la tool: el modelo
    // debe razonar sobre el resultado y emitir la respuesta final.
    const isAfterObservation =
      lastMsg?.role === "user" && lastMsg.content.startsWith("Observation:");

    // Último mensaje de usuario "real" (ignorando las Observations sintéticas).
    const lastUser = [...messages]
      .reverse()
      .find((m) => m.role === "user" && !m.content.startsWith("Observation:"));
    const script = detectIntent(lastUser?.content ?? "");

    if (isAfterObservation) {
      return formatFinalStep(
        "He obtenido la observación del sistema y ya tengo suficiente información para responder al usuario.",
        script.finalAnswer
      );
    }

    if (script.action) {
      return formatActionStep(script);
    }

    return formatFinalStep(script.thought, script.finalAnswer);
  }

  async *stream(options: LlmCompletionOptions): AsyncIterable<string> {
    const text = await this.complete(options);
    yield* emitStream(text);
  }
}
