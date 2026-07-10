// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests M8 PRODUCTO — Buddy mode (feature-flag): Scheduler, BuddyEventBus, Drafts,
// classify, ConversationLedger, workflows, observers, orquestador Buddy.
// Ejecutar: bun test __tests__/m8-completion.test.ts

import { describe, test, expect } from "bun:test";

import { Scheduler, computeNextRun } from "../agent/buddy/Scheduler";
import { BuddyEventBus } from "../agent/buddy/BuddyEventBus";
import { Drafts } from "../agent/buddy/Drafts";
import { classifyText } from "../agent/buddy/classify";
import { ConversationLedger } from "../agent/buddy/ConversationLedger";
import { invoiceMonitor, monthlyClose } from "../agent/buddy/workflows";
import { budgetAnomaly, contractExpiry, agentHealth, providerHealth } from "../agent/buddy/observers";
import { Buddy } from "../agent/buddy/Buddy";
import type { BuddyContext, BuddyEvent } from "../agent/buddy/types";

import { AuditLog } from "../agent/stores/AuditLog";
import { BusinessStore } from "../agent/stores/BusinessStore";
import { TaskStore } from "../agent/stores/TaskStore";
import { MetricsRegistry } from "../agent/observability/MetricsRegistry";

const T0 = Date.UTC(2026, 5, 1, 0, 0, 0); // 2026-06-01 00:00 UTC (lunes)
const DAY = 86_400_000;

// Helper: contexto de prueba que recoge eventos.
function testContext(nowMs: number): { ctx: BuddyContext; events: BuddyEvent[] } {
  const events: BuddyEvent[] = [];
  let i = 0;
  const ctx: BuddyContext = {
    now: () => nowMs,
    emit: (p) => {
      const e: BuddyEvent = { ...p, id: `e${i++}`, ts: new Date(nowMs).toISOString() };
      events.push(e);
      return e;
    },
  };
  return { ctx, events };
}

// ── Scheduler ────────────────────────────────────────────────────────────────────

describe("M8 — Scheduler", () => {
  test("computeNextRun: interval/hourly", () => {
    expect(computeNextRun({ kind: "interval", ms: 1000 }, T0)).toBe(T0 + 1000);
    expect(computeNextRun({ kind: "hourly" }, T0)).toBe(T0 + 3_600_000);
  });

  test("computeNextRun: daily a las 08:00 del mismo día si es futuro", () => {
    const next = computeNextRun({ kind: "daily", hour: 8 }, T0);
    expect(next).toBe(Date.UTC(2026, 5, 1, 8, 0, 0));
  });

  test("computeNextRun: daily salta al día siguiente si la hora ya pasó", () => {
    const at9 = Date.UTC(2026, 5, 1, 9, 0, 0);
    const next = computeNextRun({ kind: "daily", hour: 8 }, at9);
    expect(next).toBe(Date.UTC(2026, 5, 2, 8, 0, 0));
  });

  test("computeNextRun: monthly day 1 salta al mes siguiente", () => {
    const next = computeNextRun({ kind: "monthly", day: 1, hour: 8 }, Date.UTC(2026, 5, 1, 9, 0, 0));
    expect(next).toBe(Date.UTC(2026, 6, 1, 8, 0, 0));
  });

  test("tick dispara jobs vencidos y reprograma", async () => {
    const sch = new Scheduler();
    let runs = 0;
    sch.register({ id: "j", spec: { kind: "daily", hour: 8 }, run: async () => { runs++; } }, T0);
    await sch.tick(T0 + 3600_000); // 01:00 — aún no
    expect(runs).toBe(0);
    const fired = await sch.tick(Date.UTC(2026, 5, 1, 8, 30, 0)); // 08:30
    expect(fired).toEqual(["j"]);
    expect(runs).toBe(1);
    // reprogramado para el día siguiente
    expect(sch.nextRunOf("j")).toBe(Date.UTC(2026, 5, 2, 8, 0, 0));
  });
});

// ── BuddyEventBus ──────────────────────────────────────────────────────────────────

describe("M8 — BuddyEventBus", () => {
  test("publish incrementa seq y notifica suscriptores", () => {
    const bus = new BuddyEventBus();
    const got: BuddyEvent[] = [];
    bus.subscribe((e) => got.push(e));
    bus.publish({ id: "1", ts: "t", source: "x", classification: "Fact", title: "a" });
    expect(bus.seq).toBe(1);
    expect(got.length).toBe(1);
  });

  test("byClass filtra el buffer", () => {
    const bus = new BuddyEventBus();
    bus.publish({ id: "1", ts: "t", source: "x", classification: "Issue", title: "a" });
    bus.publish({ id: "2", ts: "t", source: "x", classification: "Fact", title: "b" });
    expect(bus.byClass("Issue").length).toBe(1);
  });
});

// ── Drafts ───────────────────────────────────────────────────────────────────────

describe("M8 — Drafts", () => {
  test("add/accept/dismiss y pending", () => {
    const d = new Drafts(() => T0);
    const a = d.add("wf", "sugerencia A");
    const b = d.add("wf", "sugerencia B");
    d.accept(a.id);
    d.dismiss(b.id);
    expect(d.pending().length).toBe(0);
    expect(d.all().length).toBe(2);
  });
});

// ── classify ───────────────────────────────────────────────────────────────────────

describe("M8 — classify", () => {
  test("clasifica Issue/Opportunity/Pulse/Fact", () => {
    expect(classifyText("La factura está vencida")).toBe("Issue");
    expect(classifyText("Hay una oportunidad de ahorro")).toBe("Opportunity");
    expect(classifyText("Estado del sistema nominal")).toBe("Pulse");
    expect(classifyText("Se firmó el documento")).toBe("Fact");
  });
});

// ── ConversationLedger (AuditLog BLAKE2s) ───────────────────────────────────────────

describe("M8 — ConversationLedger", () => {
  test("ancla eventos en la cadena y verifica integridad", async () => {
    const audit = new AuditLog();
    const ledger = new ConversationLedger(audit);
    await ledger.record({ id: "1", ts: "t", source: "wf", classification: "Fact", title: "a" });
    await ledger.record({ id: "2", ts: "t", source: "wf", classification: "Issue", title: "b" });
    expect(ledger.size()).toBe(2);
    const { valid } = await ledger.verify();
    expect(valid).toBe(true);
  });
});

// ── Workflows ──────────────────────────────────────────────────────────────────────

describe("M8 — workflows", () => {
  test("invoice_monitor crea InvoiceReview para facturas que vencen en ≤7 días", async () => {
    const businessStore = new BusinessStore();
    const taskStore = new TaskStore();
    await businessStore.upsertInvoice({
      id: "inv-1",
      number: "2026-0001",
      issuerNif: "B1",
      issuerName: "Yo",
      recipientNif: "B2",
      recipientName: "Cliente",
      issuedAt: new Date(T0).toISOString(),
      dueAt: new Date(T0 + 5 * DAY).toISOString(),
      totalCents: 12100,
      currency: "EUR",
      status: "issued",
      lines: [],
      tags: [],
    });
    const wf = invoiceMonitor({ businessStore, taskStore });
    const { ctx, events } = testContext(T0);
    await wf.run(ctx);
    expect(taskStore.size).toBe(1);
    const tasks = await taskStore.list({ type: "InvoiceReview" });
    expect(tasks.length).toBe(1);
    expect(events[0]?.classification).toBe("Opportunity");
  });

  test("invoice_monitor sin businessStore es no-op", async () => {
    const wf = invoiceMonitor({});
    const { ctx, events } = testContext(T0);
    await wf.run(ctx);
    expect(events.length).toBe(0);
  });

  test("monthly_close genera borrador de email y evento Fact", async () => {
    const businessStore = new BusinessStore();
    const drafted: string[] = [];
    const wf = monthlyClose({
      businessStore,
      draftEmail: async (o) => { drafted.push(o.subject); return "draft-1"; },
    });
    const { ctx, events } = testContext(T0);
    await wf.run(ctx);
    expect(drafted.length).toBe(1);
    expect(events[0]?.classification).toBe("Fact");
  });
});

// ── Observers ──────────────────────────────────────────────────────────────────────

describe("M8 — observers", () => {
  test("budget_anomaly emite Opportunity al superar el umbral", async () => {
    const businessStore = new BusinessStore();
    await businessStore.upsertInvoice({
      id: "inv-1", number: "1", issuerNif: "B1", issuerName: "Yo",
      recipientNif: "B2", recipientName: "C", issuedAt: new Date(T0).toISOString(),
      totalCents: 2_000_000, currency: "EUR", status: "issued", lines: [], tags: [],
    });
    const obs = budgetAnomaly({ businessStore, budgetThresholdCents: 1_000_000 });
    const { ctx, events } = testContext(T0 + DAY);
    await obs.check(ctx);
    expect(events.length).toBe(1);
    expect(events[0]?.classification).toBe("Opportunity");
  });

  test("contract_expiry crea ContractRenewal para contratos a <30 días", async () => {
    const businessStore = new BusinessStore();
    const taskStore = new TaskStore();
    await businessStore.upsertContract({
      id: "c-1", title: "Hosting", parties: ["B1", "B2"],
      startsAt: new Date(T0 - 300 * DAY).toISOString(),
      expiresAt: new Date(T0 + 15 * DAY).toISOString(),
      status: "active", totalValueCents: 50000,
    } as Parameters<BusinessStore["upsertContract"]>[0]);
    const obs = contractExpiry({ businessStore, taskStore });
    const { ctx, events } = testContext(T0);
    await obs.check(ctx);
    expect((await taskStore.list({ type: "ContractRenewal" })).length).toBe(1);
    expect(events[0]?.classification).toBe("Issue");
  });

  test("agent_health alerta si completion rate < umbral", async () => {
    const metrics = new MetricsRegistry();
    metrics.recordBusinessGoal("completed");
    metrics.recordBusinessGoal("aborted");
    metrics.recordBusinessGoal("aborted"); // rate = 1/3
    const obs = agentHealth({ metrics, goalCompletionThreshold: 0.8 });
    const { ctx, events } = testContext(T0);
    await obs.check(ctx);
    expect(events.length).toBe(1);
    expect(events[0]?.classification).toBe("Issue");
  });

  test("provider_health alerta si p95 supera el umbral", async () => {
    const metrics = new MetricsRegistry();
    for (let i = 0; i < 10; i++) metrics.recordPhi4Latency(8000);
    const obs = providerHealth({ metrics, latencyThresholdMs: 5000 });
    const { ctx, events } = testContext(T0);
    await obs.check(ctx);
    expect(events.length).toBe(1);
  });

  test("agent_health no alerta sin datos", async () => {
    const obs = agentHealth({ metrics: new MetricsRegistry() });
    const { ctx, events } = testContext(T0);
    await obs.check(ctx);
    expect(events.length).toBe(0);
  });
});

// ── Buddy orchestrator (feature-flag) ───────────────────────────────────────────────

describe("M8 — Buddy orchestrator", () => {
  test("OFF por defecto: 0 workflows, 0 observers, tick no-op", async () => {
    const buddy = new Buddy({}, { deps: {} });
    buddy.start();
    expect(buddy.isEnabled).toBe(false);
    expect(buddy.isStarted).toBe(false);
    expect(buddy.workflowCount).toBe(0);
    expect(buddy.observerCount).toBe(0);
    expect(await buddy.tick(T0 + 365 * DAY)).toEqual([]);
  });

  test("ON: registra 5 workflows + 5 observers", () => {
    const buddy = new Buddy({ enabled: true, now: () => T0 }, { deps: {} });
    buddy.start();
    expect(buddy.isStarted).toBe(true);
    expect(buddy.workflowCount).toBe(5);
    expect(buddy.observerCount).toBe(5);
  });

  test("ON: invoice_monitor dispara y crea tarea + evento al pasar las 08:00", async () => {
    const businessStore = new BusinessStore();
    const taskStore = new TaskStore();
    await businessStore.upsertInvoice({
      id: "inv-1", number: "2026-0007", issuerNif: "B1", issuerName: "Yo",
      recipientNif: "B2", recipientName: "C", issuedAt: new Date(T0).toISOString(),
      dueAt: new Date(T0 + 3 * DAY).toISOString(), totalCents: 9900, currency: "EUR",
      status: "issued", lines: [], tags: [],
    });
    const audit = new AuditLog();
    const ledger = new ConversationLedger(audit);
    const buddy = new Buddy(
      { enabled: true, now: () => T0 },
      { deps: { businessStore, taskStore }, ledger },
    );
    buddy.start();
    // 08:30 del primer día → invoice_monitor (daily 08:00) dispara.
    const events = await buddy.tick(Date.UTC(2026, 5, 1, 8, 30, 0));
    const invEvents = events.filter((e) => e.source === "invoice_monitor");
    expect(invEvents.length).toBe(1);
    expect((await taskStore.list({ type: "InvoiceReview" })).length).toBe(1);
    // El ledger ancló el evento y la cadena BLAKE2s es válida.
    const { valid } = await ledger.verify();
    expect(valid).toBe(true);
  });

  test("ON: suggestion entra en Drafts pendientes", async () => {
    const buddy = new Buddy({ enabled: true, now: () => T0 }, { deps: {} });
    buddy.start();
    // security_whisperer (weekly lunes 08:00) emite suggestion; T0 es lunes.
    await buddy.tick(Date.UTC(2026, 5, 1, 8, 30, 0));
    expect(buddy.drafts.pending().length).toBeGreaterThan(0);
  });

  test("stop desregistra los workflows", () => {
    const buddy = new Buddy({ enabled: true, now: () => T0 }, { deps: {} });
    buddy.start();
    buddy.stop();
    expect(buddy.workflowCount).toBe(0);
    expect(buddy.isStarted).toBe(false);
  });
});
