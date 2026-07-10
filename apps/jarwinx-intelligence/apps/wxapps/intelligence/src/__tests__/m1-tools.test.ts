// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test, beforeEach } from "bun:test";
import { createAkiBridge } from "@winx/aki";
import type { AkiBridge } from "@winx/aki";

import {
  AGENT_MODES,
  isToolAvailableInMode,
  needsConfirmation,
  type ToolDefinition,
} from "../agent/tools/Tool";
import { ToolRegistry, DuplicateToolError } from "../agent/tools/ToolRegistry";
import {
  akiControlLevel,
  confirmationForControl,
  modesForControl,
  populateAkiTools,
  toolFromAkiMeta,
} from "../agent/tools/aki/AkiToolRegistry";
import { AgentEventBus } from "../agent/runtime/EventBus";
import {
  Runtime,
  ToolNotAvailableError,
  type ConfirmationHandler,
} from "../agent/runtime/Runtime";

// Helper para crear definiciones de herramienta en tests.
function makeTool(over: Partial<ToolDefinition> & { id: string }): ToolDefinition {
  return {
    description: over.description ?? `tool ${over.id}`,
    trust: over.trust ?? "L1",
    cLevel: over.cLevel ?? "C0",
    requiresConfirmation: over.requiresConfirmation ?? false,
    modes: over.modes ?? ["agent"],
    schema: over.schema ?? { type: "object", properties: {} },
    run: over.run ?? (async () => ({ ok: true })),
    id: over.id,
  };
}

describe("Tool — predicados puros", () => {
  test("AGENT_MODES contiene los 5 modos", () => {
    expect(AGENT_MODES).toHaveLength(5);
    expect(AGENT_MODES).toContain("no_tools");
    expect(AGENT_MODES).toContain("task_agent");
  });

  test("isToolAvailableInMode respeta modes declarados", () => {
    const t = makeTool({ id: "x", modes: ["explore"] });
    expect(isToolAvailableInMode(t, "explore")).toBe(true);
    expect(isToolAvailableInMode(t, "agent")).toBe(false);
  });

  test("needsConfirmation: false nunca confirma", () => {
    const t = makeTool({ id: "x", requiresConfirmation: false });
    expect(needsConfirmation(t, false)).toBe(false);
  });

  test("needsConfirmation: always siempre confirma", () => {
    const t = makeTool({ id: "x", requiresConfirmation: "always" });
    expect(needsConfirmation(t, true)).toBe(true);
  });

  test("needsConfirmation: first_time solo la primera vez", () => {
    const t = makeTool({ id: "x", requiresConfirmation: "first_time" });
    expect(needsConfirmation(t, false)).toBe(true);
    expect(needsConfirmation(t, true)).toBe(false);
  });
});

describe("ToolRegistry", () => {
  let reg: ToolRegistry;
  beforeEach(() => {
    reg = new ToolRegistry();
  });

  test("register / get / has / size", () => {
    reg.register(makeTool({ id: "a" }));
    expect(reg.size).toBe(1);
    expect(reg.has("a")).toBe(true);
    expect(reg.get("a")?.id).toBe("a");
  });

  test("register duplicado lanza DuplicateToolError", () => {
    reg.register(makeTool({ id: "a" }));
    expect(() => reg.register(makeTool({ id: "a" }))).toThrow(DuplicateToolError);
  });

  test("upsert reemplaza sin lanzar", () => {
    reg.upsert(makeTool({ id: "a", description: "v1" }));
    reg.upsert(makeTool({ id: "a", description: "v2" }));
    expect(reg.size).toBe(1);
    expect(reg.get("a")?.description).toBe("v2");
  });

  test("forMode filtra por modo", () => {
    reg.upsert(makeTool({ id: "read", modes: ["no_tools", "explore", "agent"] }));
    reg.upsert(makeTool({ id: "write", modes: ["agent"] }));
    expect(reg.forMode("explore").map((t) => t.id)).toEqual(["read"]);
    expect(reg.forMode("agent").map((t) => t.id)).toEqual(["read", "write"]);
  });

  test("byTrust y clearTrust", () => {
    reg.upsert(makeTool({ id: "l1", trust: "L1" }));
    reg.upsert(makeTool({ id: "l3", trust: "L3" }));
    expect(reg.byTrust("L3").map((t) => t.id)).toEqual(["l3"]);
    expect(reg.clearTrust("L3")).toBe(1);
    expect(reg.has("l3")).toBe(false);
    expect(reg.has("l1")).toBe(true);
  });
});

describe("AkiToolRegistry — mapeo de seguridad", () => {
  test("akiControlLevel mapea operaciones conocidas", () => {
    expect(akiControlLevel("fs.read")).toBe("C0");
    expect(akiControlLevel("fs.write")).toBe("C1");
    expect(akiControlLevel("settings.write")).toBe("C2");
    expect(akiControlLevel("fs.delete_file")).toBe("C3");
  });

  test("akiControlLevel heurística por verbo de lectura", () => {
    expect(akiControlLevel("dynamic.list_widgets")).toBe("C0");
    expect(akiControlLevel("dynamic.mutate_thing")).toBe("C2");
  });

  test("confirmationForControl deriva política", () => {
    expect(confirmationForControl("C0")).toBe(false);
    expect(confirmationForControl("C1")).toBe(false);
    expect(confirmationForControl("C2")).toBe("first_time");
    expect(confirmationForControl("C3")).toBe("always");
  });

  test("modesForControl: C0 en todos los modos, C1+ solo en ejecutores", () => {
    expect(modesForControl("C0")).toHaveLength(5);
    expect(modesForControl("C1")).toEqual(["agent", "task_agent"]);
  });

  test("toolFromAkiMeta produce ToolDefinition coherente", async () => {
    const aki = await createAkiBridge();
    const def = toolFromAkiMeta(
      { id: "fs.read", description: "lee", schema: { type: "object", properties: {} }, dynamic: false },
      aki
    );
    expect(def.trust).toBe("L1");
    expect(def.cLevel).toBe("C0");
    expect(def.requiresConfirmation).toBe(false);
    const res = (await def.run({ path: "~/x.txt" })) as Record<string, unknown>;
    expect(typeof res["content"]).toBe("string");
  });

  test("populateAkiTools registra todas las tools del bridge", async () => {
    const aki: AkiBridge = await createAkiBridge();
    const reg = new ToolRegistry();
    const count = await populateAkiTools(reg, aki);
    expect(count).toBeGreaterThanOrEqual(4);
    expect(reg.size).toBe(count);
    expect(reg.has("fs.read")).toBe(true);
  });
});

describe("AgentEventBus", () => {
  test("publish asigna seq monótono y timestamp", () => {
    let t = 100;
    const bus = new AgentEventBus({ now: () => t++ });
    const e1 = bus.publish({ kind: "stream_delta", payload: { text: "a" } });
    const e2 = bus.publish({ kind: "stream_delta", payload: { text: "b" } });
    expect(e1.seq).toBe(1);
    expect(e2.seq).toBe(2);
    expect(e1.timestamp).toBe(100);
    expect(bus.lastSeq).toBe(2);
  });

  test("subscribe recibe eventos y unsubscribe los detiene", () => {
    const bus = new AgentEventBus();
    const seen: number[] = [];
    const off = bus.subscribe((e) => seen.push(e.seq));
    bus.publish({ kind: "error", payload: { message: "x" } });
    off();
    bus.publish({ kind: "error", payload: { message: "y" } });
    expect(seen).toEqual([1]);
  });

  test("snapshot devuelve eventos posteriores a afterSeq", () => {
    const bus = new AgentEventBus();
    bus.publish({ kind: "stream_delta", payload: { text: "a" } });
    bus.publish({ kind: "stream_delta", payload: { text: "b" } });
    expect(bus.snapshot(0)).toHaveLength(2);
    expect(bus.snapshot(1)).toHaveLength(1);
    expect(bus.snapshot(2)).toHaveLength(0);
  });

  test("buffer circular respeta bufferSize", () => {
    const bus = new AgentEventBus({ bufferSize: 2 });
    for (let i = 0; i < 5; i++) bus.publish({ kind: "stream_delta", payload: { text: `${i}` } });
    const snap = bus.snapshot(0);
    expect(snap).toHaveLength(2);
    expect(snap[0]?.seq).toBe(4);
  });

  test("un suscriptor que lanza no rompe la entrega", () => {
    const bus = new AgentEventBus();
    const seen: number[] = [];
    bus.subscribe(() => {
      throw new Error("boom");
    });
    bus.subscribe((e) => seen.push(e.seq));
    bus.publish({ kind: "error", payload: { message: "x" } });
    expect(seen).toEqual([1]);
  });
});

describe("Runtime — gobernador", () => {
  function setup(over: { confirm?: ConfirmationHandler } = {}) {
    const reg = new ToolRegistry();
    const bus = new AgentEventBus();
    reg.upsert(makeTool({ id: "read", cLevel: "C0", modes: ["explore", "agent"], requiresConfirmation: false }));
    reg.upsert(makeTool({ id: "danger", cLevel: "C3", modes: ["agent"], requiresConfirmation: "always" }));
    const runtime = new Runtime(reg, { mode: "agent", eventBus: bus, confirm: over.confirm });
    return { reg, bus, runtime };
  }

  test("availableTools respeta el modo activo", () => {
    const { runtime } = setup();
    expect(runtime.availableTools().map((t) => t.id).sort()).toEqual(["danger", "read"]);
    runtime.setMode("explore");
    expect(runtime.availableTools().map((t) => t.id)).toEqual(["read"]);
  });

  test("invokeTool ejecuta una tool C0 sin confirmación", async () => {
    const { runtime } = setup();
    const res = await runtime.invokeTool("read", {});
    expect(res.ok).toBe(true);
  });

  test("invokeTool rechaza tool no disponible en el modo", async () => {
    const { runtime } = setup();
    runtime.setMode("explore");
    const res = await runtime.invokeTool("danger", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain(new ToolNotAvailableError("danger", "explore").message);
  });

  test("invokeTool sin handler de confirmación rechaza tools que la requieren", async () => {
    const { runtime } = setup();
    const res = await runtime.invokeTool("danger", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.rejected).toBe(true);
  });

  test("invokeTool aprueba con handler que devuelve approved", async () => {
    const { runtime } = setup({ confirm: () => "approved" });
    const res = await runtime.invokeTool("danger", {});
    expect(res.ok).toBe(true);
  });

  test("kill-switch: pausado rechaza toda invocación", async () => {
    const { runtime } = setup();
    runtime.pause();
    expect(runtime.isPaused).toBe(true);
    const res = await runtime.invokeTool("read", {});
    expect(res.ok).toBe(false);
    runtime.resume();
    expect(runtime.isPaused).toBe(false);
    expect((await runtime.invokeTool("read", {})).ok).toBe(true);
  });

  test("emite eventos tool_call_started/finished en el bus", async () => {
    const { runtime, bus } = setup();
    const kinds: string[] = [];
    bus.subscribe((e) => kinds.push(e.kind));
    await runtime.invokeTool("read", {});
    expect(kinds).toContain("tool_call_started");
    expect(kinds).toContain("tool_call_finished");
  });

  test("captura errores de la tool sin lanzar", async () => {
    const reg = new ToolRegistry();
    reg.upsert(
      makeTool({
        id: "boom",
        modes: ["agent"],
        run: async () => {
          throw new Error("fallo interno");
        },
      })
    );
    const runtime = new Runtime(reg, { mode: "agent" });
    const res = await runtime.invokeTool("boom", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe("fallo interno");
  });
});
