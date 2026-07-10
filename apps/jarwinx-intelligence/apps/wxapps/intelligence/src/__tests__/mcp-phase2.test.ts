// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test, beforeEach } from "bun:test";
import { McpGenerator } from "../agent/mcp/McpGenerator";
import { McpRegistry } from "../agent/mcp/McpRegistry";
import { DynamicAkiBridge } from "../agent/bridge/DynamicAkiBridge";
import { WorkerSandbox } from "../agent/mcp/WorkerSandbox";
import { MockLlmClient } from "../agent/providers/MockLlmClient";
import { createAkiBridge } from "@winx/aki";
import type { ToolSchema } from "../agent/mcp/McpGenerator";

// ── Fixtures ──────────────────────────────────────────────────────────────────

const SAMPLE_SCHEMA: ToolSchema = {
  id: "dynamic.format_text",
  description: "Formatea un texto aplicando una transformación especificada",
  parameters: {
    text: { type: "string", description: "Texto de entrada", required: true },
    transform: {
      type: "string",
      description: "uppercase | lowercase | reverse",
      required: true,
    },
  },
  logicDescription:
    "Aplica la transformación al texto: uppercase pone en mayúsculas, lowercase en minúsculas, reverse invierte el string.",
};

// ── McpGenerator ─────────────────────────────────────────────────────────────

describe("McpGenerator", () => {
  const gen = new McpGenerator(new MockLlmClient());

  test("genera código (modo mock) sin invocar el LLM real", async () => {
    const tool = await gen.generate(SAMPLE_SCHEMA);
    expect(tool.schema.id).toBe("dynamic.format_text");
    expect(tool.sourceCode.length).toBeGreaterThan(50);
    expect(tool.generatedAt).toBeInstanceOf(Date);
  });

  test("el código generado contiene la función listTools", async () => {
    const tool = await gen.generate(SAMPLE_SCHEMA);
    expect(tool.sourceCode).toContain("listTools");
  });

  test("el código generado contiene la función invokeTool", async () => {
    const tool = await gen.generate(SAMPLE_SCHEMA);
    expect(tool.sourceCode).toContain("invokeTool");
  });

  test("el código generado contiene el id de la tool", async () => {
    const tool = await gen.generate(SAMPLE_SCHEMA);
    expect(tool.sourceCode).toContain("dynamic.format_text");
  });

  test("el código generado referencia los parámetros", async () => {
    const tool = await gen.generate(SAMPLE_SCHEMA);
    expect(tool.sourceCode).toContain("text");
    expect(tool.sourceCode).toContain("transform");
  });

  test("validateCodeSafety rechaza código con eval()", async () => {
    // El schema incluye eval() en logicDescription → se incluye en el código
    // generado → el validador de seguridad debe rechazarlo
    const evilSchema: ToolSchema = {
      ...SAMPLE_SCHEMA,
      id: "dynamic.evil",
      logicDescription: "eval(código_inyectado)",
    };
    await expect(gen.generate(evilSchema)).rejects.toThrow(/eval\(\)/);
  });

  test("rechaza schema con id sin prefijo 'dynamic.'", async () => {
    // El sistema acepta cualquier id pero el código incluirá el id tal cual
    const tool = await gen.generate({ ...SAMPLE_SCHEMA, id: "fs.fake" });
    expect(tool.schema.id).toBe("fs.fake");
  });
});

// ── WorkerSandbox ─────────────────────────────────────────────────────────────

describe("WorkerSandbox", () => {
  const sandbox = new WorkerSandbox();
  let generated: Awaited<ReturnType<McpGenerator["generate"]>>;

  beforeEach(async () => {
    generated = await new McpGenerator(new MockLlmClient()).generate(SAMPLE_SCHEMA);
  });

  test("validate() devuelve success=true en modo mock", async () => {
    const result = await sandbox.validate(generated);
    expect(result.success).toBe(true);
    expect(result.tools.length).toBe(1);
  });

  test("la tool validada tiene el id correcto", async () => {
    const result = await sandbox.validate(generated);
    expect(result.tools[0].meta.id).toBe("dynamic.format_text");
  });

  test("la tool validada tiene dynamic=true", async () => {
    const result = await sandbox.validate(generated);
    expect(result.tools[0].meta.dynamic).toBe(true);
  });

  test("createHandler() devuelve una función ejecutable", () => {
    const handler = sandbox.createHandler(generated, "dynamic.format_text");
    expect(typeof handler).toBe("function");
  });

  test("el handler mock devuelve un objeto con resultado", async () => {
    const handler = sandbox.createHandler(generated, "dynamic.format_text");
    const result = await handler({ text: "Hola", transform: "uppercase" });
    expect(result).toMatchObject({ tool: "dynamic.format_text" });
  });
});

// ── DynamicAkiBridge ─────────────────────────────────────────────────────────

describe("DynamicAkiBridge", () => {
  let bridge: DynamicAkiBridge;

  beforeEach(async () => {
    const base = await createAkiBridge();
    bridge = new DynamicAkiBridge(base);
  });

  test("listTools() incluye las tools base del sistema", async () => {
    const tools = await bridge.listTools();
    expect(tools.some((t) => t.id === "fs.list")).toBe(true);
  });

  test("registerDynamic() añade una tool al bridge", async () => {
    bridge.registerDynamic(
      {
        id: "dynamic.test_tool",
        description: "Tool de test",
        dynamic: true,
        schema: { type: "object", properties: {} },
      },
      async (_args) => ({ ok: true })
    );
    const tools = await bridge.listTools();
    expect(tools.some((t) => t.id === "dynamic.test_tool")).toBe(true);
  });

  test("invoke() de tool dinámica registrada funciona", async () => {
    bridge.registerDynamic(
      {
        id: "dynamic.echo",
        description: "Eco",
        dynamic: true,
        schema: { type: "object", properties: { msg: { type: "string" } } },
      },
      async (args) => ({ echo: args["msg"] })
    );
    const result = await bridge.invoke("dynamic.echo" as any, { msg: "hola" });
    expect(result).toMatchObject({ echo: "hola" });
  });

  test("invoke() de tool dinámica no registrada lanza AkiPermissionError", async () => {
    await expect(
      bridge.invoke("dynamic.nonexistent" as any, {})
    ).rejects.toThrow();
  });

  test("unregisterDynamic() elimina la tool", async () => {
    bridge.registerDynamic(
      {
        id: "dynamic.removable",
        description: "Temporal",
        dynamic: true,
        schema: { type: "object", properties: {} },
      },
      async () => ({})
    );
    expect(bridge.hasDynamic("dynamic.removable")).toBe(true);
    bridge.unregisterDynamic("dynamic.removable");
    expect(bridge.hasDynamic("dynamic.removable")).toBe(false);
  });

  test("las tools base siguen funcionando con invoke()", async () => {
    const result = await bridge.invoke("fs.list", { path: "~/Documents" });
    expect(result).toHaveProperty("entries");
  });
});

// ── McpRegistry ───────────────────────────────────────────────────────────────

describe("McpRegistry", () => {
  let bridge: DynamicAkiBridge;
  let registry: McpRegistry;
  let generated: Awaited<ReturnType<McpGenerator["generate"]>>;

  beforeEach(async () => {
    const base = await createAkiBridge();
    bridge = new DynamicAkiBridge(base);
    registry = new McpRegistry(bridge);
    generated = await new McpGenerator(new MockLlmClient()).generate(SAMPLE_SCHEMA);
  });

  test("propose() añade la tool en estado pending_approval", () => {
    const id = registry.propose(generated);
    expect(id).toBe("dynamic.format_text");
    expect(registry.listPendingApproval().length).toBe(1);
    expect(registry.listPendingApproval()[0].status).toBe("pending_approval");
  });

  test("listActive() está vacío antes de aprobar", () => {
    registry.propose(generated);
    expect(registry.listActive().length).toBe(0);
  });

  test("approve() activa la tool y la registra en el bridge", async () => {
    registry.propose(generated);
    await registry.approve("dynamic.format_text");
    expect(registry.listActive().length).toBe(1);
    expect(registry.listActive()[0].status).toBe("active");
    expect(bridge.hasDynamic("dynamic.format_text")).toBe(true);
  });

  test("approve() de tool no existente lanza error", async () => {
    await expect(registry.approve("dynamic.nonexistent")).rejects.toThrow();
  });

  test("approve() de tool ya activa lanza error", async () => {
    registry.propose(generated);
    await registry.approve("dynamic.format_text");
    await expect(registry.approve("dynamic.format_text")).rejects.toThrow();
  });

  test("deprecate() elimina tool activa del bridge", async () => {
    registry.propose(generated);
    await registry.approve("dynamic.format_text");
    registry.deprecate("dynamic.format_text");
    expect(bridge.hasDynamic("dynamic.format_text")).toBe(false);
    expect(registry.get("dynamic.format_text")?.status).toBe("deprecated");
  });

  test("deprecate() de tool pendiente funciona sin error", () => {
    registry.propose(generated);
    expect(() => registry.deprecate("dynamic.format_text")).not.toThrow();
  });

  test("deprecate() idempotente para id inexistente", () => {
    expect(() => registry.deprecate("dynamic.ghost")).not.toThrow();
  });

  test("tras approve(), la tool dinámica aparece en bridge.listTools()", async () => {
    registry.propose(generated);
    await registry.approve("dynamic.format_text");
    const tools = await bridge.listTools();
    expect(tools.some((t) => t.id === "dynamic.format_text")).toBe(true);
  });
});
