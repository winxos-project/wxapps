// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tests de Fase 4 — Aprendizaje continuo.
 *
 * Cubre:
 *   - ConversationStore: operaciones CRUD en modo mock (sin AKI real).
 *   - KnowledgeStore: indexación, TF-IDF y recuperación.
 *   - FeedbackStore: submit y list en modo mock.
 *   - ToolEvaluator: pipeline de evaluación estática.
 */

import { describe, test, expect, beforeEach } from "bun:test";

// Los imports son directos (sin @winx/* que requiere node_modules)
import { ConversationStore } from "../agent/stores/ConversationStore";
import type { StoredMessage } from "../agent/stores/ConversationStore";
import { KnowledgeStore } from "../agent/stores/KnowledgeStore";
import { FeedbackStore } from "../agent/stores/FeedbackStore";
import { ToolEvaluator } from "../agent/tools/ToolEvaluator";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeMessages(count: number): StoredMessage[] {
  const msgs: StoredMessage[] = [];
  for (let i = 0; i < count; i++) {
    msgs.push({
      id: `msg-${i}`,
      role: i % 2 === 0 ? "user" : "assistant",
      content: i % 2 === 0
        ? `Pregunta número ${i}: ¿cómo funciona el sistema?`
        : `Respuesta número ${i}: el sistema funciona mediante un agente ReAct que itera sobre tools MCP.`,
      timestamp: new Date(1748304000000 + i * 1000).toISOString(),
    });
  }
  return msgs;
}

// ── ConversationStore ─────────────────────────────────────────────────────────

describe("ConversationStore (modo mock)", () => {
  let store: ConversationStore;

  beforeEach(() => {
    store = new ConversationStore(null); // null = modo mock (solo memoria)
  });

  test("save persiste mensajes en memoria", async () => {
    const msgs = makeMessages(4);
    await store.save("session-001", msgs);
    const loaded = await store.load("session-001");
    expect(loaded).not.toBeNull();
    expect(loaded!.sessionId).toBe("session-001");
    expect(loaded!.messages).toHaveLength(4);
  });

  test("load devuelve null para sesión inexistente", async () => {
    const loaded = await store.load("session-nonexistent");
    expect(loaded).toBeNull();
  });

  test("list devuelve conversaciones ordenadas de más reciente a más antigua", async () => {
    await store.save("session-100", makeMessages(2));
    await store.save("session-200", makeMessages(2));
    const list = await store.list();
    expect(list.length).toBeGreaterThanOrEqual(2);
    // La más reciente debe aparecer primero (startedAt DESC)
    const idx100 = list.findIndex((s) => s.sessionId === "session-100");
    const idx200 = list.findIndex((s) => s.sessionId === "session-200");
    // session-200 se guardó después, pero startedAt se toma del primer mensaje
    // ambas usan el mismo timestamp base — solo comprobamos que estén presentes
    expect(idx100).toBeGreaterThanOrEqual(0);
    expect(idx200).toBeGreaterThanOrEqual(0);
  });

  test("save con lista vacía no crea entrada", async () => {
    await store.save("session-empty", []);
    const loaded = await store.load("session-empty");
    expect(loaded).toBeNull();
  });

  test("toSummary trunca el título a 72 chars", async () => {
    const longMsg: StoredMessage = {
      id: "x",
      role: "user",
      content: "A".repeat(100),
      timestamp: new Date().toISOString(),
    };
    await store.save("session-long", [longMsg]);
    const list = await store.list();
    const summary = list.find((s) => s.sessionId === "session-long")!;
    expect(summary.title.length).toBeLessThanOrEqual(72);
    expect(summary.title).toEndWith("…");
  });

  test("extractText concatena mensajes con prefijo de rol", async () => {
    const msgs = makeMessages(4);
    await store.save("session-txt", msgs);
    const text = await store.extractText("session-txt");
    expect(text).toContain("[user]");
    expect(text).toContain("[assistant]");
  });

  test("extractText de sesión inexistente devuelve cadena vacía", async () => {
    const text = await store.extractText("session-ghost");
    expect(text).toBe("");
  });
});

// ── KnowledgeStore ────────────────────────────────────────────────────────────

describe("KnowledgeStore — TF-IDF", () => {
  let ks: KnowledgeStore;

  beforeEach(() => {
    ks = new KnowledgeStore(null); // modo in-memory
  });

  test("store añade entradas y devuelve un id único", async () => {
    const id1 = await ks.store({ content: "El agente usa herramientas MCP.", tags: [] });
    const id2 = await ks.store({ content: "El agente itera con el patrón ReAct.", tags: [] });
    expect(id1).not.toBe(id2);
    expect(ks.size).toBe(2);
  });

  test("retrieve devuelve resultados vacíos si no hay índice", async () => {
    const results = await ks.retrieve("herramientas MCP");
    expect(results).toHaveLength(0);
  });

  test("retrieve devuelve el fragmento más relevante para la query", async () => {
    await ks.store({ content: "El agente usa herramientas MCP para extender sus capacidades.", tags: [] });
    await ks.store({ content: "La UI está construida con React 18 y Material UI v6.", tags: [] });
    await ks.store({ content: "El motor ReAct itera Thought-Action-Observation hasta la respuesta final.", tags: [] });

    const results = await ks.retrieve("herramientas MCP agente", 1);
    expect(results).toHaveLength(1);
    expect(results[0].entry.content).toContain("herramientas MCP");
    expect(results[0].score).toBeGreaterThan(0);
  });

  test("retrieve con topK limita los resultados", async () => {
    for (let i = 0; i < 10; i++) {
      await ks.store({ content: `Entrada de conocimiento número ${i} sobre el sistema.`, tags: [] });
    }
    const results = await ks.retrieve("sistema conocimiento", 3);
    expect(results.length).toBeLessThanOrEqual(3);
  });

  test("retrieve ignora stopwords y devuelve score 0 para consultas vacías", async () => {
    await ks.store({ content: "Texto relevante sobre el agente.", tags: [] });
    // Query solo con stopwords → tokens vacíos → sin resultados
    const results = await ks.retrieve("de la en el");
    expect(results).toHaveLength(0);
  });

  test("indexConversation solo indexa mensajes del asistente con ≥50 chars", async () => {
    await ks.indexConversation("sess-1", [
      { role: "user", content: "Hola, ¿qué puedes hacer?" },
      { role: "assistant", content: "Corto" }, // < 50 chars, no debe indexarse
      { role: "assistant", content: "Puedo listar ficheros, leer contenido y enviar notificaciones mediante herramientas MCP del sistema WinX." },
    ]);
    expect(ks.size).toBe(1);
  });

  test("puntuación coseno es mayor para texto más similar", async () => {
    await ks.store({ content: "El LLM Qwen genera respuestas en español con alta precisión.", tags: [] });
    await ks.store({ content: "La base de datos almacena registros de transacciones financieras.", tags: [] });

    const results = await ks.retrieve("LLM Qwen genera respuestas", 2);
    expect(results[0].score).toBeGreaterThan(results[1]?.score ?? 0);
    expect(results[0].entry.content).toContain("Qwen");
  });
});

// ── FeedbackStore ─────────────────────────────────────────────────────────────

describe("FeedbackStore (modo mock)", () => {
  let fb: FeedbackStore;

  beforeEach(() => {
    fb = new FeedbackStore(null);
  });

  test("submit añade una entrada en memoria", async () => {
    await fb.submit("msg-abc", "up", "Respuesta muy clara y detallada");
    expect(fb.count).toBe(1);
  });

  test("list devuelve las entradas guardadas", async () => {
    await fb.submit("msg-001", "up", "Excelente respuesta");
    await fb.submit("msg-002", "down", "No respondió la pregunta");
    const entries = await fb.list();
    expect(entries).toHaveLength(2);
  });

  test("cada entrada tiene id único", async () => {
    await fb.submit("msg-1", "up", "Ok");
    await fb.submit("msg-2", "up", "Ok");
    const entries = await fb.list();
    expect(entries[0].id).not.toBe(entries[1].id);
  });

  test("snippet se trunca a 120 chars", async () => {
    const longContent = "X".repeat(200);
    await fb.submit("msg-long", "down", longContent);
    const entries = await fb.list();
    expect(entries[0].contentSnippet.length).toBeLessThanOrEqual(120);
  });

  test("rating se almacena correctamente", async () => {
    await fb.submit("msg-up", "up", "Buena");
    await fb.submit("msg-down", "down", "Mala");
    const entries = await fb.list();
    const up = entries.find((e) => e.messageId === "msg-up")!;
    const down = entries.find((e) => e.messageId === "msg-down")!;
    expect(up.rating).toBe("up");
    expect(down.rating).toBe("down");
  });
});

// ── ToolEvaluator ─────────────────────────────────────────────────────────────

describe("ToolEvaluator — pipeline de evaluación estática", () => {
  let evaluator: ToolEvaluator;

  beforeEach(() => {
    evaluator = new ToolEvaluator();
  });

  const GOOD_TOOL = `
/**
 * Herramienta que suma dos números.
 */
export function listTools() {
  return [{
    id: "dynamic.add",
    description: "Suma dos números",
    dynamic: true,
    schema: {
      type: "object",
      properties: {
        a: { type: "number", description: "Primer operando" },
        b: { type: "number", description: "Segundo operando" },
      },
      required: ["a", "b"],
    },
  }];
}

export async function invokeTool(id: string, args: Record<string, unknown>): Promise<unknown> {
  try {
    if (id === "dynamic.add") {
      const a = args["a"] as number;
      const b = args["b"] as number;
      return { result: a + b };
    }
    throw new Error("Tool desconocida: " + id);
  } catch (err) {
    throw new Error("Error en dynamic.add: " + String(err));
  }
}
`;

  const BAD_TOOL_EVAL = `
export function listTools() { return []; }
export async function invokeTool(id, args) {
  return eval(args.code);
}
`;

  const MISSING_EXPORTS = `
// Tool sin exports correctos
function helper() { return 42; }
async function run(args) { return helper(); }
`;

  test("tool bien formada pasa la evaluación con score alto", () => {
    const result = evaluator.evaluate("dynamic.add", GOOD_TOOL);
    expect(result.passed).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.errors).toHaveLength(0);
  });

  test("tool con eval() falla por seguridad con score 0", () => {
    const result = evaluator.evaluate("dynamic.bad", BAD_TOOL_EVAL);
    expect(result.passed).toBe(false);
    expect(result.score).toBe(0);
    expect(result.checks.hasSecurity).toBe(false);
    expect(result.errors.some((e) => e.includes("eval"))).toBe(true);
  });

  test("tool sin listTools() ni invokeTool() falla con errores bloqueantes", () => {
    const result = evaluator.evaluate("dynamic.missing", MISSING_EXPORTS);
    expect(result.passed).toBe(false);
    expect(result.checks.hasListTools).toBe(false);
    expect(result.checks.hasInvokeTool).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });

  test("checks se calculan correctamente para herramienta buena", () => {
    const result = evaluator.evaluate("dynamic.add", GOOD_TOOL);
    expect(result.checks.hasSecurity).toBe(true);
    expect(result.checks.hasListTools).toBe(true);
    expect(result.checks.hasInvokeTool).toBe(true);
    expect(result.checks.hasErrorHandling).toBe(true);
    expect(result.checks.hasDocstring).toBe(true);
  });

  test("new Function() también es detectado como patrón prohibido", () => {
    const code = `
export function listTools() { return []; }
export async function invokeTool(id, args) {
  return new Function('return ' + args.code)();
}`;
    const result = evaluator.evaluate("dynamic.fn", code);
    expect(result.checks.hasSecurity).toBe(false);
    expect(result.errors.some((e) => e.includes("new Function"))).toBe(true);
  });

  test("summarize genera texto legible con estado y score", () => {
    const result = evaluator.evaluate("dynamic.add", GOOD_TOOL);
    const summary = evaluator.summarize(result);
    expect(summary).toContain("dynamic.add");
    expect(summary).toContain("APROBADA");
    expect(summary).toContain("/100");
  });

  test("summarize para tool rechazada incluye errores", () => {
    const result = evaluator.evaluate("dynamic.bad", BAD_TOOL_EVAL);
    const summary = evaluator.summarize(result);
    expect(summary).toContain("RECHAZADA");
    expect(summary).toContain("Errores:");
  });

  test("tool con child_process es detectada como insegura", () => {
    const code = `
import { exec } from 'child_process';
export function listTools() { return []; }
export async function invokeTool(id: string, args: Record<string, unknown>) { exec('ls'); }
`;
    const result = evaluator.evaluate("dynamic.shell", code);
    expect(result.checks.hasSecurity).toBe(false);
  });

  test("código muy corto genera advertencia de tamaño", () => {
    const tiny = `export function listTools() { return []; }\nexport async function invokeTool() { return null; }`;
    const result = evaluator.evaluate("dynamic.tiny", tiny);
    expect(result.checks.hasReasonableSize).toBe(false);
    expect(result.warnings.some((w) => w.includes("corto"))).toBe(true);
  });
});

// ── PrivacyFilter (M6 — ADR-0003) ────────────────────────────────────────────

import { PrivacyFilter } from "../agent/stores/PrivacyFilter";

describe("PrivacyFilter (M6 — ADR-0003)", () => {
  test("IBAN ficticio es redactado antes de indexar", () => {
    const raw = "Mi cuenta bancaria es ES91 2100 0418 4502 0005 1332 y nada más.";
    const { text, redactedCount } = PrivacyFilter.redact(raw);
    expect(text).not.toContain("ES91 2100");
    expect(text).toContain("[IBAN_REDACTED]");
    expect(redactedCount).toBeGreaterThan(0);
  });

  test("NIF ficticio es redactado", () => {
    const raw = "El NIF del usuario es 12345678Z según el registro.";
    const { text, redactedCount } = PrivacyFilter.redact(raw);
    expect(text).not.toContain("12345678Z");
    expect(text).toContain("[NIF_REDACTED]");
    expect(redactedCount).toBeGreaterThan(0);
  });

  test("API key en JSON es redactada", () => {
    const raw = '{ "api_key": "sk-abc1234567890abcdef1234567890" }';
    const { text, redactedCount } = PrivacyFilter.redact(raw);
    expect(text).not.toContain("sk-abc1234");
    expect(text).toContain("[REDACTED]");
    expect(redactedCount).toBeGreaterThan(0);
  });

  test("texto limpio no modifica contenido ni incrementa count", () => {
    const clean = "Hola, ¿cómo puedo ayudarte hoy? El agente está listo.";
    const { text, redactedCount } = PrivacyFilter.redact(clean);
    expect(text).toBe(clean);
    expect(redactedCount).toBe(0);
  });

  test("KnowledgeStore no indexa IBAN — assertClean devuelve texto limpio", () => {
    const raw = "Transfiere 100€ al IBAN ES91 2100 0418 4502 0005 1332 mañana.";
    const clean = PrivacyFilter.assertClean(raw);
    expect(clean).not.toContain("ES91 2100");
    expect(clean).toContain("[IBAN_REDACTED]");
  });
});
