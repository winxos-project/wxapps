// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Tests de compleción M1 — cubre los nuevos módulos añadidos en la sesión
 * 2026-06-12:
 *   - Phi4EsProvider: parser <|tool_call|> y reescritura ReAct
 *   - ProviderRegistry: selección por rol, override, fallback
 *   - L1 wrappers (fs, aki): contratos de tipos y comportamiento
 *   - Runtime + AuditLog: wiring M1.8
 *   - ReActLoop: pre-LLM AIML check M1/AIML
 *   - AkiToolRegistry: jarwinx.aiml_match en control map
 */

import { describe, expect, test, mock, beforeEach } from "bun:test";
import type { AkiBridge } from "@winx/aki";

// ── Phi4EsProvider ────────────────────────────────────────────────────────────

import {
  parsePhi4ToolCall,
  rewritePhi4ToReAct,
  Phi4EsProvider,
} from "../agent/providers/Phi4EsProvider";

describe("parsePhi4ToolCall", () => {
  test("extrae bloque nativo completo", () => {
    const text =
      'Thought: necesito leer el archivo\n<|tool_call|>{"name":"fs.read","arguments":{"path":"~/x.txt"}}<|/tool_call|>';
    const result = parsePhi4ToolCall(text);
    expect(result).not.toBeNull();
    expect(result?.name).toBe("fs.read");
    expect(result?.arguments).toEqual({ path: "~/x.txt" });
  });

  test("acepta key alternativa 'tool' en lugar de 'name'", () => {
    const text = '<|tool_call|>{"tool":"fs.list","args":{"path":"/tmp"}}<|/tool_call|>';
    const result = parsePhi4ToolCall(text);
    expect(result?.name).toBe("fs.list");
    expect(result?.arguments).toEqual({ path: "/tmp" });
  });

  test("devuelve null cuando no hay bloque", () => {
    expect(parsePhi4ToolCall("Hola, ¿cómo estás?")).toBeNull();
  });

  test("devuelve null cuando el JSON está malformado", () => {
    expect(parsePhi4ToolCall("<|tool_call|>NOT JSON<|/tool_call|>")).toBeNull();
  });
});

describe("rewritePhi4ToReAct", () => {
  test("convierte bloque nativo a formato Action/Action Input", () => {
    const input = 'Thought: voy a listar\n<|tool_call|>{"name":"fs.list","arguments":{"path":"/home"}}<|/tool_call|>';
    const output = rewritePhi4ToReAct(input);
    expect(output).toContain("Action: fs.list");
    expect(output).toContain('"path":"/home"');
    expect(output).not.toContain("<|tool_call|>");
  });

  test("pasa texto sin bloque sin modificar", () => {
    const text = "Final Answer: todo bien";
    expect(rewritePhi4ToReAct(text)).toBe(text);
  });
});

describe("Phi4EsProvider.CAPABILITIES", () => {
  test("declara function_calling=native y spanish=true", () => {
    expect(Phi4EsProvider.CAPABILITIES.functionCalling).toBe("native");
    expect(Phi4EsProvider.CAPABILITIES.spanish).toBe(true);
    expect(Phi4EsProvider.CAPABILITIES.contextWindow).toBe(131_072);
  });
});

// ── ProviderRegistry ──────────────────────────────────────────────────────────

import { ProviderRegistry } from "../agent/providers/ProviderRegistry";
import { MockLlmClient } from "../agent/providers/MockLlmClient";

describe("ProviderRegistry", () => {
  function makeMock(id: string) {
    return {
      id,
      roles: ["chat", "tools"] as const,
      priority: 50,
      factory: () => new MockLlmClient(),
    };
  }

  test("getForRole devuelve provider registrado", () => {
    const reg = new ProviderRegistry([makeMock("mock")]);
    const client = reg.getForRole("chat");
    expect(client).toBeInstanceOf(MockLlmClient);
  });

  test("setRoleOverride prioriza el override sobre prioridad", () => {
    const reg = new ProviderRegistry([
      { ...makeMock("a"), priority: 100 },
      { ...makeMock("b"), priority: 50 },
    ]);
    reg.setRoleOverride("chat", "b");
    // La instancia viene de "b" (siempre MockLlmClient en este test,
    // verificamos que no lanza y devuelve algo).
    expect(() => reg.getForRole("chat")).not.toThrow();
  });

  test("clearRoleOverride vuelve a selección por prioridad", () => {
    const reg = new ProviderRegistry([makeMock("mock")]);
    reg.setRoleOverride("chat", "mock");
    reg.clearRoleOverride("chat");
    expect(() => reg.getForRole("chat")).not.toThrow();
  });

  test("getForRole lanza si no hay provider para el rol", () => {
    const reg = new ProviderRegistry([]);
    expect(() => reg.getForRole("chat")).toThrow(/no hay provider/);
  });

  test("listIds y has funcionan correctamente", () => {
    const reg = new ProviderRegistry([makeMock("x"), makeMock("y")]);
    expect(reg.listIds()).toEqual(["x", "y"]);
    expect(reg.has("x")).toBe(true);
    expect(reg.has("z")).toBe(false);
  });
});

// ── L1 wrappers fs ────────────────────────────────────────────────────────────

import { readText, writeText, list, stat } from "../agent/tools/builtin/fs";

function makeAkiMock(responses: Record<string, unknown>): AkiBridge {
  return {
    invoke: async (toolId: string, _args: unknown) => {
      const key = String(toolId);
      if (key in responses) return responses[key];
      throw new Error(`AKI mock: tool "${key}" no configurada`);
    },
    listTools: async () => [],
  } as unknown as AkiBridge;
}

describe("L1 fs wrappers", () => {
  test("readText extrae campo content de la respuesta", async () => {
    const aki = makeAkiMock({ "fs.read": { content: "hola mundo" } });
    expect(await readText(aki, "~/a.txt")).toBe("hola mundo");
  });

  test("readText acepta string directo como respuesta", async () => {
    const aki = makeAkiMock({ "fs.read": "texto directo" });
    expect(await readText(aki, "~/b.txt")).toBe("texto directo");
  });

  test("writeText devuelve WriteResult con bytesWritten", async () => {
    const aki = makeAkiMock({ "fs.write": { path: "~/c.txt", bytesWritten: 5 } });
    const res = await writeText(aki, "~/c.txt", "hello");
    expect(res.bytesWritten).toBe(5);
    expect(res.path).toBe("~/c.txt");
  });

  test("writeText calcula bytesWritten desde content si AKI omite el campo", async () => {
    const aki = makeAkiMock({ "fs.write": {} });
    const res = await writeText(aki, "~/d.txt", "abc");
    expect(res.bytesWritten).toBe(3);
  });

  test("list devuelve DirEntry[] tipadas", async () => {
    const aki = makeAkiMock({
      "fs.list": [
        { name: "foo.txt", path: "/home/foo.txt", kind: "file", size: 100 },
        { name: "bar", path: "/home/bar", kind: "dir" },
      ],
    });
    const entries = await list(aki, "/home");
    expect(entries).toHaveLength(2);
    expect(entries[0]?.kind).toBe("file");
    expect(entries[1]?.kind).toBe("dir");
  });

  test("list tolera respuesta vacía del AKI", async () => {
    const aki = makeAkiMock({ "fs.list": [] });
    expect(await list(aki, "/empty")).toEqual([]);
  });

  test("stat devuelve FileStat con campos requeridos", async () => {
    const aki = makeAkiMock({
      "fs.stat": {
        path: "~/x.txt",
        kind: "file",
        size: 42,
        createdAt: "2026-01-01T00:00:00Z",
        modifiedAt: "2026-06-01T00:00:00Z",
        readonly: false,
      },
    });
    const s = await stat(aki, "~/x.txt");
    expect(s.size).toBe(42);
    expect(s.kind).toBe("file");
    expect(s.readonly).toBe(false);
  });
});

// ── L1 wrappers aki (notify, clipboard) ──────────────────────────────────────

import { invoke, notify, clipboardReadText, clipboardWriteText } from "../agent/tools/builtin/aki";

describe("L1 aki wrappers", () => {
  test("invoke<T> castea el resultado al tipo esperado", async () => {
    const aki = makeAkiMock({ "sys.info": { version: "1.0" } });
    const res = await invoke<{ version: string }>(aki, "sys.info");
    expect(res.version).toBe("1.0");
  });

  test("notify construye los args correctos (urgency default normal)", async () => {
    const calls: Array<{ tool: string; args: unknown }> = [];
    const aki = {
      invoke: async (tool: string, args: unknown) => {
        calls.push({ tool, args });
        return {};
      },
      listTools: async () => [],
    } as unknown as AkiBridge;
    await notify(aki, { title: "Hola", body: "Mundo" });
    expect(calls[0]?.tool).toBe("notifications.send");
    const a = calls[0]?.args as Record<string, unknown>;
    expect(a["urgency"]).toBe("normal");
    expect(a["title"]).toBe("Hola");
  });

  test("clipboardReadText extrae campo text", async () => {
    const aki = makeAkiMock({ "clipboard.read": { text: "copiado" } });
    expect(await clipboardReadText(aki)).toBe("copiado");
  });

  test("clipboardWriteText llama clipboard.write con mime text/plain", async () => {
    const calls: Array<Record<string, unknown>> = [];
    const aki = {
      invoke: async (_t: string, a: unknown) => { calls.push(a as Record<string, unknown>); return {}; },
      listTools: async () => [],
    } as unknown as AkiBridge;
    await clipboardWriteText(aki, "texto");
    expect(calls[0]?.["content"]).toBe("texto");
    expect(calls[0]?.["mime"]).toBe("text/plain");
  });
});

// ── Runtime + AuditLog wiring M1.8 ───────────────────────────────────────────

import { Runtime } from "../agent/runtime/Runtime";
import { ToolRegistry } from "../agent/tools/ToolRegistry";
import { AuditLog } from "../agent/stores/AuditLog";
import type { ToolDefinition } from "../agent/tools/Tool";

function makeTool(over: Partial<ToolDefinition> & { id: string }): ToolDefinition {
  return {
    description: `tool ${over.id}`,
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["agent"],
    schema: { type: "object", properties: {} },
    run: async () => ({ ok: true }),
    ...over,
  };
}

describe("Runtime AuditLog wiring (M1.8)", () => {
  test("invocación L1 exitosa se registra en AuditLog", async () => {
    const reg = new ToolRegistry();
    reg.register(makeTool({ id: "fs.read", trust: "L1" }));
    const audit = new AuditLog();
    const rt = new Runtime(reg, { mode: "agent", auditLog: audit, chatId: "test-session" });

    await rt.invokeTool("fs.read", { path: "~/x.txt" });

    const entries = audit.getBuffer();
    expect(entries.length).toBe(1);
    expect(entries[0]?.tool).toBe("fs.read");
    expect(entries[0]?.trustLevel).toBe("L1");
    expect(entries[0]?.chatId).toBe("test-session");
  });

  test("invocación L3 NO se registra en AuditLog (solo L1)", async () => {
    const reg = new ToolRegistry();
    reg.register(makeTool({ id: "dynamic.custom", trust: "L3", modes: ["agent"] }));
    const audit = new AuditLog();
    const rt = new Runtime(reg, { mode: "agent", auditLog: audit });

    await rt.invokeTool("dynamic.custom", {});
    // Sin await en el void-fire; pequeña espera para que el append pudiera correr.
    await new Promise((r) => setTimeout(r, 10));
    expect(audit.getBuffer().length).toBe(0);
  });

  test("AuditLog genera cadena de hashes válida tras varias invocaciones", async () => {
    const reg = new ToolRegistry();
    reg.register(makeTool({ id: "fs.read" }));
    const audit = new AuditLog();
    const rt = new Runtime(reg, { mode: "agent", auditLog: audit });

    await rt.invokeTool("fs.read", { path: "a" });
    await rt.invokeTool("fs.read", { path: "b" });
    // Pequeña espera para que los void-append terminen.
    await new Promise((r) => setTimeout(r, 20));

    const { valid } = await audit.verify();
    expect(valid).toBe(true);
  });
});

// ── AkiToolRegistry — jarwinx.aiml_match en control map ──────────────────────

import { akiControlLevel, confirmationForControl } from "../agent/tools/aki/AkiToolRegistry";

describe("AkiToolRegistry — jarwinx.aiml_match", () => {
  test("está registrada como C0 (solo lectura, sin confirmación)", () => {
    expect(akiControlLevel("jarwinx.aiml_match")).toBe("C0");
    expect(confirmationForControl("C0")).toBe(false);
  });
});

// ── ReActLoop — AIML check cortocircuita el LLM ──────────────────────────────

import { ReActLoop, AIML_CONFIDENCE_THRESHOLD } from "../agent/runtime/ReActLoop";
import { createAkiBridge } from "@winx/aki";

describe("ReActLoop pre-LLM AIML check", () => {
  test("AIML_CONFIDENCE_THRESHOLD está definido y es 0.6", () => {
    expect(AIML_CONFIDENCE_THRESHOLD).toBe(0.6);
  });

  test("si shellClient.aimlMatch devuelve texto, emite final_answer sin LLM", async () => {
    const aki = await createAkiBridge();
    const mockLlm = new MockLlmClient();
    const completeSpy = mock(async () => "LLM response");
    mockLlm.complete = completeSpy;

    const shellClientMock = {
      aimlMatch: async (_text: string) => ({
        text: "Soy JarWinX, tu asistente.",
        intents: [],
        score: 0.9,
      }),
    };

    const loop = new ReActLoop(
      mockLlm,
      aki,
      undefined,
      undefined,
      undefined,
      shellClientMock as never
    );

    const events: string[] = [];
    for await (const evt of loop.run("¿Quién eres?")) {
      events.push(evt.type);
      if (evt.type === "final_answer") {
        // @ts-expect-error: narrowing
        expect(evt.text).toBe("Soy JarWinX, tu asistente.");
      }
    }

    expect(events).toContain("final_answer");
    expect(completeSpy).not.toHaveBeenCalled();
  });

  test("si shellClient.aimlMatch devuelve null, el flujo LLM continúa", async () => {
    const aki = await createAkiBridge();
    const mockLlm = new MockLlmClient();

    const shellClientMock = {
      aimlMatch: async () => null,
    };

    const loop = new ReActLoop(
      mockLlm,
      aki,
      undefined,
      undefined,
      undefined,
      shellClientMock as never
    );

    const events: string[] = [];
    for await (const evt of loop.run("Hola")) {
      events.push(evt.type);
    }
    // MockLlmClient devuelve una respuesta sin Action, así que llegamos a final_answer.
    expect(events).toContain("final_answer");
  });

  test("si shellClient.aimlMatch lanza, el flujo LLM continúa (degradación silenciosa)", async () => {
    const aki = await createAkiBridge();
    const mockLlm = new MockLlmClient();

    const shellClientMock = {
      aimlMatch: async () => { throw new Error("AIML no disponible"); },
    };

    const loop = new ReActLoop(
      mockLlm,
      aki,
      undefined,
      undefined,
      undefined,
      shellClientMock as never
    );

    const events: string[] = [];
    for await (const evt of loop.run("Hola")) {
      events.push(evt.type);
    }
    expect(events).toContain("final_answer");
  });
});
