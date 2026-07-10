// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests M5 PRODUCTO — SubagentRunner, TaskStore, CheckpointStore, GovernanceLoop
// Ejecutar: bun test __tests__/m5-completion.test.ts

import { describe, test, expect, beforeEach } from "bun:test";

import {
  SubagentRunner,
  MockSubagentExecutor,
  ROLE_PRESETS,
} from "../agent/runtime/SubagentRunner";
import type { SubagentConfig } from "../agent/runtime/SubagentRunner";

import { TaskStore } from "../agent/stores/TaskStore";
import type { Task } from "../agent/stores/TaskStore";

import { CheckpointStore } from "../agent/stores/CheckpointStore";

import {
  GovernanceLoop,
  MemoryPolicyStorage,
} from "../agent/runtime/GovernanceLoop";
import type { FeedbackEntry } from "../agent/stores/FeedbackStore";
import type { TrajectoryRecord } from "../agent/types";

// ── Helpers ────────────────────────────────────────────────────────────────────

function makeTraj(
  id: string,
  threadId: string,
  tools: string[],
  status: "completed" | "failed" = "completed"
): TrajectoryRecord {
  return {
    id,
    threadId,
    userMessage: `Test message ${id}`,
    steps: tools.map((tool) => ({
      type: "action" as const,
      content: `Calling ${tool}`,
      tool,
      args: {},
      timestamp: Date.now(),
    })),
    finalAnswer: status === "completed" ? "Done" : undefined,
    durationMs: 100,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function makeFeedback(
  id: string,
  messageId: string,
  rating: "up" | "down"
): FeedbackEntry {
  return {
    id,
    messageId,
    rating,
    contentSnippet: "Test response snippet",
    createdAt: new Date().toISOString(),
  };
}

// ── SubagentRunner ─────────────────────────────────────────────────────────────

describe("SubagentRunner", () => {
  let executor: MockSubagentExecutor;
  let runner: SubagentRunner;

  beforeEach(() => {
    executor = new MockSubagentExecutor();
    runner = new SubagentRunner(executor);
  });

  test("spawn() genera subagentId si no se proporciona", async () => {
    const config: SubagentConfig = {
      role: "DataAnalyst",
      mode: "agent",
      prompt: "Analiza facturas",
      tools_allowed: ["business.query"],
    };
    const result = await runner.spawn(config);
    expect(result.subagentId).toMatch(/^subagent-\d+/);
  });

  test("spawn() usa subagentId proporcionado", async () => {
    const config: SubagentConfig = {
      subagentId: "mi-agente-42",
      role: "DataAnalyst",
      mode: "agent",
      prompt: "Test",
      tools_allowed: [],
    };
    const result = await runner.spawn(config);
    expect(result.subagentId).toBe("mi-agente-42");
  });

  test("spawnParallel() lanza todos los configs y devuelve resultados", async () => {
    const configs: SubagentConfig[] = [
      { role: "DataAnalyst", mode: "agent", prompt: "A", tools_allowed: [] },
      { role: "DocumentProcessor", mode: "task_agent", prompt: "B", tools_allowed: [] },
    ];
    const results = await runner.spawnParallel(configs);
    expect(results).toHaveLength(2);
    expect(executor.calls).toHaveLength(2);
  });

  test("spawnParallel() asigna ids únicos a cada subagente", async () => {
    const configs: SubagentConfig[] = [
      { role: "DataAnalyst", mode: "agent", prompt: "A", tools_allowed: [] },
      { role: "DataAnalyst", mode: "agent", prompt: "B", tools_allowed: [] },
    ];
    const results = await runner.spawnParallel(configs);
    expect(results[0]!.subagentId).not.toBe(results[1]!.subagentId);
  });

  test("spawnParallel() captura errores del executor sin romper los demás", async () => {
    executor.setForRole("DocumentProcessor", {});
    const failingExecutor: MockSubagentExecutor = new MockSubagentExecutor();
    failingExecutor.setForRole("DataAnalyst", {});
    // Hacer que DataAnalyst falle
    const errorRunner = new SubagentRunner({
      run: async (c) => {
        if (c.role === "DataAnalyst") throw new Error("Fallo de prueba");
        return {
          subagentId: c.subagentId ?? "ok",
          role: c.role,
          mode: c.mode,
          completed: true,
          toolCallsCount: 1,
          durationMs: 5,
        };
      },
    });
    const results = await errorRunner.spawnParallel([
      { role: "DataAnalyst", mode: "agent", prompt: "A", tools_allowed: [] },
      { role: "DocumentProcessor", mode: "task_agent", prompt: "B", tools_allowed: [] },
    ]);
    expect(results[0]!.completed).toBe(false);
    expect(results[0]!.error).toContain("Fallo de prueba");
    expect(results[1]!.completed).toBe(true);
  });

  test("fromRole() DataAnalyst preset incluye business.query", () => {
    const config = SubagentRunner.fromRole("DataAnalyst", "Analiza");
    expect(config.tools_allowed).toContain("business.query");
    expect(config.role).toBe("DataAnalyst");
  });

  test("fromRole() DocumentProcessor preset incluye document.extract", () => {
    const config = SubagentRunner.fromRole("DocumentProcessor", "Procesa PDFs");
    expect(config.tools_allowed).toContain("document.extract");
    expect(config.tools_allowed).toContain("business.write");
  });

  test("fromRole() permite añadir tools extra via overrides", () => {
    const config = SubagentRunner.fromRole("TaskPlanner", "Planifica", {
      tools_allowed: ["extra.tool"],
    });
    expect(config.tools_allowed).toContain("task.create");
    expect(config.tools_allowed).toContain("extra.tool");
  });
});

// ── TaskStore ──────────────────────────────────────────────────────────────────

describe("TaskStore", () => {
  let store: TaskStore;

  beforeEach(() => {
    store = new TaskStore();
  });

  test("create() genera id y timestamps automáticamente", async () => {
    const task = await store.create({
      type: "generic",
      title: "Tarea de prueba",
      state: "planning",
      assignee: "agent",
    });
    expect(task.id).toMatch(/^task-\d+/);
    expect(task.createdAt).toBeTruthy();
    expect(task.updatedAt).toBeTruthy();
  });

  test("create() preserva los campos proporcionados", async () => {
    const task = await store.create({
      type: "InvoiceReview",
      title: "Revisar factura enero",
      state: "planning",
      assignee: "agent",
      dueAt: "2026-07-01T00:00:00Z",
      relatedRecordId: "inv-001",
      relatedCollection: "invoices",
    });
    expect(task.type).toBe("InvoiceReview");
    expect(task.dueAt).toBe("2026-07-01T00:00:00Z");
    expect(task.relatedRecordId).toBe("inv-001");
  });

  test("move() a 'active' actualiza el estado", async () => {
    const created = await store.create({
      type: "generic",
      title: "T1",
      state: "planning",
      assignee: "user",
    });
    const moved = await store.move(created.id, "active");
    expect(moved.state).toBe("active");
    expect(moved.completedAt).toBeUndefined();
  });

  test("move() a 'completed' registra completedAt", async () => {
    const created = await store.create({
      type: "ReportGeneration",
      title: "Informe Q2",
      state: "active",
      assignee: "agent",
    });
    const completed = await store.move(created.id, "completed");
    expect(completed.state).toBe("completed");
    expect(completed.completedAt).toBeTruthy();
  });

  test("list() devuelve todas cuando no hay filtro", async () => {
    await store.create({ type: "generic", title: "A", state: "planning", assignee: "agent" });
    await store.create({ type: "generic", title: "B", state: "active", assignee: "user" });
    const all = await store.list();
    expect(all).toHaveLength(2);
  });

  test("list() filtra por estado", async () => {
    await store.create({ type: "generic", title: "A", state: "planning", assignee: "agent" });
    await store.create({ type: "generic", title: "B", state: "active", assignee: "agent" });
    await store.create({ type: "generic", title: "C", state: "active", assignee: "user" });
    const active = await store.list({ state: "active" });
    expect(active).toHaveLength(2);
    expect(active.every((t) => t.state === "active")).toBe(true);
  });

  test("list() filtra por tipo empresarial", async () => {
    await store.create({ type: "InvoiceReview", title: "Factura 1", state: "planning", assignee: "agent" });
    await store.create({ type: "ContractRenewal", title: "Contrato X", state: "planning", assignee: "agent" });
    await store.create({ type: "InvoiceReview", title: "Factura 2", state: "active", assignee: "agent" });
    const invoices = await store.list({ type: "InvoiceReview" });
    expect(invoices).toHaveLength(2);
  });

  test("update() parchea campos sin cambiar id ni createdAt", async () => {
    const task = await store.create({
      type: "generic",
      title: "Original",
      state: "planning",
      assignee: "user",
    });
    const patched = await store.update(task.id, { title: "Actualizada" });
    expect(patched.id).toBe(task.id);
    expect(patched.createdAt).toBe(task.createdAt);
    expect(patched.title).toBe("Actualizada");
  });
});

// ── CheckpointStore ────────────────────────────────────────────────────────────

describe("CheckpointStore", () => {
  let store: CheckpointStore;

  beforeEach(() => {
    store = new CheckpointStore();
  });

  test("create() almacena el snapshot y devuelve checkpoint con id", async () => {
    const files = { "/workspace/report.md": "# Informe\nContenido inicial" };
    const cp = await store.create("Antes de envío", files);
    expect(cp.id).toMatch(/^cp-\d+/);
    expect(cp.label).toBe("Antes de envío");
    expect(cp.snapshotFiles["/workspace/report.md"]).toContain("Contenido inicial");
  });

  test("list() devuelve todos los checkpoints ordenados", async () => {
    await store.create("cp1", { "a.txt": "v1" });
    await store.create("cp2", { "b.txt": "v2" });
    const list = await store.list();
    expect(list).toHaveLength(2);
  });

  test("create() registra triggerTool cuando se proporciona", async () => {
    const cp = await store.create("Auto", { "f.txt": "x" }, "email.send");
    expect(cp.triggerTool).toBe("email.send");
  });

  test("diff() detecta archivos añadidos al workspace actual", async () => {
    const cp = await store.create("base", { "a.txt": "contenido a" });
    const current = { "a.txt": "contenido a", "b.txt": "nuevo" };
    const diff = store.diff(cp.id, current);
    expect(diff.added).toContain("b.txt");
    expect(diff.modified).toHaveLength(0);
    expect(diff.removed).toHaveLength(0);
  });

  test("diff() detecta archivos modificados", async () => {
    const cp = await store.create("base", { "doc.md": "versión 1" });
    const current = { "doc.md": "versión 2" };
    const diff = store.diff(cp.id, current);
    expect(diff.modified).toContain("doc.md");
    expect(diff.added).toHaveLength(0);
  });

  test("diff() detecta archivos eliminados del workspace actual", async () => {
    const cp = await store.create("base", { "a.txt": "x", "b.txt": "y" });
    const current = { "a.txt": "x" };
    const diff = store.diff(cp.id, current);
    expect(diff.removed).toContain("b.txt");
    expect(diff.modified).toHaveLength(0);
  });
});

// ── GovernanceLoop ─────────────────────────────────────────────────────────────

describe("GovernanceLoop", () => {
  function makeLoop(
    trajectories: TrajectoryRecord[] = [],
    feedback: FeedbackEntry[] = []
  ): GovernanceLoop {
    return new GovernanceLoop({
      getFeedback: async () => feedback,
      getTrajectories: async () => trajectories,
      minTrajectoryCount: 2,
      promotionThreshold: 0.7,
      penaltyThreshold: 0.3,
    });
  }

  test("runCycle() sin datos devuelve array vacío", async () => {
    const loop = makeLoop();
    const rules = await loop.runCycle();
    expect(rules).toHaveLength(0);
  });

  test("runCycle() ignora tools con menos de minTrajectoryCount usos", async () => {
    // Solo 1 trayectoria, threshold = 2 → sin reglas
    const loop = makeLoop([
      makeTraj("t1", "th1", ["business.query"], "completed"),
    ]);
    const rules = await loop.runCycle();
    expect(rules).toHaveLength(0);
  });

  test("runCycle() genera tool_rerank para tool con alto ratio de éxito", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["business.query"], "completed"),
      makeTraj("t2", "th2", ["business.query"], "completed"),
      makeTraj("t3", "th3", ["business.query"], "completed"),
    ];
    const loop = makeLoop(trajs);
    const rules = await loop.runCycle();
    const rerank = rules.find((r) => r.toolId === "business.query" && r.type === "tool_rerank");
    expect(rerank).toBeDefined();
    expect(rerank!.scoreAdjustment).toBeGreaterThan(0);
  });

  test("runCycle() genera tool_penalty para tool con alto ratio de fallo", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["email.send"], "failed"),
      makeTraj("t2", "th2", ["email.send"], "failed"),
      makeTraj("t3", "th3", ["email.send"], "failed"),
    ];
    const loop = makeLoop(trajs);
    const rules = await loop.runCycle();
    const penalty = rules.find((r) => r.toolId === "email.send" && r.type === "tool_penalty");
    expect(penalty).toBeDefined();
    expect(penalty!.scoreAdjustment).toBeLessThan(0);
  });

  test("runCycle() pondera feedback positivo hacia promotion", async () => {
    // 2 completed + feedback up → debe generar rerank
    const trajs = [
      makeTraj("t1", "th1", ["crm.get"], "completed"),
      makeTraj("t2", "th2", ["crm.get"], "completed"),
    ];
    const fbs = [
      makeFeedback("fb1", "th1", "up"),
      makeFeedback("fb2", "th2", "up"),
    ];
    const loop = makeLoop(trajs, fbs);
    const rules = await loop.runCycle();
    const rerank = rules.find((r) => r.toolId === "crm.get");
    expect(rerank?.type).toBe("tool_rerank");
    expect(rerank?.evidence.feedbackCount).toBe(2);
  });

  test("runCycle() no duplica reglas en ciclos sucesivos", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["report.generate"], "completed"),
      makeTraj("t2", "th2", ["report.generate"], "completed"),
      makeTraj("t3", "th3", ["report.generate"], "completed"),
    ];
    const loop = makeLoop(trajs);
    await loop.runCycle();
    const second = await loop.runCycle();
    // No debe haber nuevas reglas en el segundo ciclo para la misma tool
    expect(second.filter((r) => r.toolId === "report.generate")).toHaveLength(0);
  });

  test("getRules() devuelve las reglas pendientes tras el ciclo", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["vec.search"], "completed"),
      makeTraj("t2", "th2", ["vec.search"], "completed"),
      makeTraj("t3", "th3", ["vec.search"], "completed"),
    ];
    const loop = makeLoop(trajs);
    await loop.runCycle();
    const rules = await loop.getRules();
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.some((r) => r.status === "pending")).toBe(true);
  });

  test("acceptRule() cambia el estado de la regla a 'accepted'", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["document.extract"], "completed"),
      makeTraj("t2", "th2", ["document.extract"], "completed"),
      makeTraj("t3", "th3", ["document.extract"], "completed"),
    ];
    const loop = makeLoop(trajs);
    const [rule] = await loop.runCycle();
    expect(rule).toBeDefined();
    const accepted = await loop.acceptRule(rule!.id);
    expect(accepted.status).toBe("accepted");
  });

  test("discardRule() cambia el estado de la regla a 'discarded'", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["path.validator"], "completed"),
      makeTraj("t2", "th2", ["path.validator"], "completed"),
      makeTraj("t3", "th3", ["path.validator"], "completed"),
    ];
    const loop = makeLoop(trajs);
    const [rule] = await loop.runCycle();
    expect(rule).toBeDefined();
    const discarded = await loop.discardRule(rule!.id);
    expect(discarded.status).toBe("discarded");
  });

  test("getRankedTools() sube score de tool con regla aceptada", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["business.query"], "completed"),
      makeTraj("t2", "th2", ["business.query"], "completed"),
      makeTraj("t3", "th3", ["business.query"], "completed"),
    ];
    const loop = makeLoop(trajs);
    const [rule] = await loop.runCycle();
    await loop.acceptRule(rule!.id);

    const ranked = await loop.getRankedTools(["business.query", "email.send", "crm.get"]);
    const bqRank = ranked.findIndex((r) => r.toolId === "business.query");
    const others = ranked.filter((r) => r.toolId !== "business.query");
    const bqScore = ranked[bqRank]!.score;
    expect(bqScore).toBeGreaterThan(0);
    expect(others.every((r) => r.score <= bqScore)).toBe(true);
  });

  test("getPolicySummary() cuenta correctamente por estado", async () => {
    const trajs = [
      makeTraj("t1", "th1", ["business.query"], "completed"),
      makeTraj("t2", "th2", ["business.query"], "completed"),
      makeTraj("t3", "th3", ["business.query"], "completed"),
    ];
    const loop = makeLoop(trajs);
    const [rule] = await loop.runCycle();
    await loop.acceptRule(rule!.id);
    const summary = loop.getPolicySummary();
    expect(summary.accepted).toBe(1);
    expect(summary.pending).toBe(0);
  });

  test("policyStorage persiste reglas entre ciclos", async () => {
    const storage = new MemoryPolicyStorage();
    const trajs = [
      makeTraj("t1", "th1", ["fs.readText"], "completed"),
      makeTraj("t2", "th2", ["fs.readText"], "completed"),
      makeTraj("t3", "th3", ["fs.readText"], "completed"),
    ];
    const loop = new GovernanceLoop({
      getFeedback: async () => [],
      getTrajectories: async () => trajs,
      policyStorage: storage,
      minTrajectoryCount: 2,
    });
    await loop.runCycle();
    const stored = await storage.read();
    expect(stored.length).toBeGreaterThan(0);
  });
});
