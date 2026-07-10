// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tests de aceptación M2 — Multi-proveedor + Stores empresariales + LiveCore loop.
 *
 * Valida:
 * - TrajectoryStore: CRUD, builder API, paginación por hilo
 * - BusinessStore: upsert/query para invoices/contracts/clients, KPIs, dashboard
 * - LiveCoreLoop: arranque/pausa/reanudación, kill-switch persisted, percepción
 * - Tipos M2: InvoiceRecord, ContractRecord, ClientRecord, BusinessKpi
 */

import { describe, it, expect, beforeEach } from "bun:test";

// ── TrajectoryStore ────────────────────────────────────────────────────────────
import { TrajectoryStore } from "../agent/stores/TrajectoryStore";
import type { TrajectoryRecord } from "../agent/stores/TrajectoryStore";

// ── BusinessStore ──────────────────────────────────────────────────────────────
import { BusinessStore } from "../agent/stores/BusinessStore";

// ── LiveCoreLoop ──────────────────────────────────────────────────────────────
import { LiveCoreLoop } from "../agent/runtime/LiveCoreLoop";
import type { LiveCoreStatus } from "../agent/runtime/LiveCore";

// ── Helpers ───────────────────────────────────────────────────────────────────

let _clock = 1_000_000;
function mockNow() {
  return _clock++;
}

function makeInvoice(id: string, status: "paid" | "overdue" | "draft" = "paid") {
  return {
    id,
    number: `INV-${id}`,
    issuerNif: "B12345678",
    issuerName: "Empresa S.L.",
    recipientNif: "12345678Z",
    recipientName: "Cliente",
    issuedAt: "2026-06-01T00:00:00Z",
    totalCents: 10000,
    currency: "EUR",
    status,
    lines: [],
    tags: [],
  };
}

// ── TrajectoryStore ───────────────────────────────────────────────────────────

describe("TrajectoryStore", () => {
  let store: TrajectoryStore;

  beforeEach(() => {
    _clock = 1_000_000;
    store = new TrajectoryStore({ now: mockNow });
  });

  it("saves and retrieves a trajectory by id", async () => {
    const builder = store.createBuilder({
      threadId: "thread-1",
      userMessage: "¿Cuánto debo de IVA?",
    });
    builder.addThought("El usuario pregunta por el IVA pendiente.");
    builder.addAction("business.query", { collection: "invoices" });
    builder.addObservation([{ id: "inv-1", total: 1000 }]);
    builder.addFinalAnswer("Debes 210€ de IVA.");
    const record = await builder.complete("completed");

    const fetched = await store.get(record.id);
    expect(fetched).not.toBeNull();
    expect(fetched!.status).toBe("completed");
    expect(fetched!.steps).toHaveLength(4);
    expect(fetched!.finalAnswer).toBe("Debes 210€ de IVA.");
  });

  it("groups trajectories by threadId", async () => {
    for (let i = 0; i < 3; i++) {
      const b = store.createBuilder({ threadId: "thread-A", userMessage: `msg ${i}` });
      b.addFinalAnswer(`resp ${i}`);
      await b.complete("completed");
    }
    for (let i = 0; i < 2; i++) {
      const b = store.createBuilder({ threadId: "thread-B", userMessage: `msg ${i}` });
      b.addFinalAnswer(`resp ${i}`);
      await b.complete("completed");
    }

    const threadA = await store.forThread("thread-A");
    const threadB = await store.forThread("thread-B");
    expect(threadA).toHaveLength(3);
    expect(threadB).toHaveLength(2);
  });

  it("enforces maxPerThread eviction", async () => {
    const maxStore = new TrajectoryStore({ maxPerThread: 3, now: mockNow });
    for (let i = 0; i < 5; i++) {
      const b = maxStore.createBuilder({ threadId: "thread-X", userMessage: `msg ${i}` });
      b.addFinalAnswer(`resp ${i}`);
      await b.complete("completed");
    }
    const all = await maxStore.forThread("thread-X");
    expect(all.length).toBeLessThanOrEqual(3);
  });

  it("builder.snapshot returns immutable copy", async () => {
    const builder = store.createBuilder({
      threadId: "t1",
      userMessage: "test",
    });
    builder.addThought("step 1");
    const snap1 = builder.snapshot();
    builder.addThought("step 2");
    const snap2 = builder.snapshot();
    expect(snap1.steps).toHaveLength(1);
    expect(snap2.steps).toHaveLength(2);
  });

  it("computes durationMs > 0", async () => {
    _clock = 5000;
    const builder = store.createBuilder({ threadId: "t", userMessage: "m" });
    // advance clock
    _clock = 8000;
    const record = await builder.complete("completed");
    // durationMs = complete_now - startMs, where startMs is captured in constructor
    expect(record.durationMs).toBeGreaterThan(0);
    expect(record.durationMs).toBeLessThanOrEqual(8000);
  });

  it("delete removes trajectory and cleans index", async () => {
    const builder = store.createBuilder({ threadId: "t-del", userMessage: "x" });
    const record = await builder.complete("completed");
    await store.delete(record.id);
    expect(await store.get(record.id)).toBeNull();
    const thread = await store.forThread("t-del");
    expect(thread).toHaveLength(0);
  });
});

// ── BusinessStore ─────────────────────────────────────────────────────────────

describe("BusinessStore", () => {
  let store: BusinessStore;

  beforeEach(() => {
    _clock = 1_000_000;
    store = new BusinessStore({ now: mockNow });
  });

  it("upserts and queries invoices by status", async () => {
    await store.upsertInvoice(makeInvoice("inv-1", "paid"));
    await store.upsertInvoice(makeInvoice("inv-2", "overdue"));
    await store.upsertInvoice(makeInvoice("inv-3", "paid"));

    const paid = await store.queryInvoices({ status: "paid" });
    const overdue = await store.queryInvoices({ status: "overdue" });
    expect(paid).toHaveLength(2);
    expect(overdue).toHaveLength(1);
  });

  it("upsert preserves createdAt on update", async () => {
    const inv = await store.upsertInvoice(makeInvoice("inv-upd", "draft"));
    const createdAt = inv.createdAt;
    _clock += 1000;
    const updated = await store.upsertInvoice({ ...makeInvoice("inv-upd", "paid") });
    expect(updated.createdAt).toBe(createdAt);
    expect(updated.status).toBe("paid");
  });

  it("upserts and finds clients by NIF", async () => {
    await store.upsertClient({
      id: "cli-1",
      name: "Empresa S.L.",
      nif: "B12345678",
      type: "client",
      tags: [],
    });
    const found = await store.findClientByNif("B12345678");
    expect(found).not.toBeNull();
    expect(found!.name).toBe("Empresa S.L.");
    expect(await store.findClientByNif("X99999999")).toBeNull();
  });

  it("queryContracts with function filter", async () => {
    await store.upsertContract({
      id: "con-1",
      title: "Contrato de mantenimiento",
      parties: ["A", "B"],
      startsAt: "2026-01-01",
      status: "active",
      valueCents: 50000,
      currency: "EUR",
      tags: [],
    });
    await store.upsertContract({
      id: "con-2",
      title: "Contrato de consultoría",
      parties: ["A", "C"],
      startsAt: "2026-03-01",
      status: "expired",
      valueCents: 10000,
      currency: "EUR",
      tags: [],
    });

    const bigContracts = await store.queryContracts({
      valueCents: (v) => v >= 50000,
    });
    expect(bigContracts).toHaveLength(1);
    expect(bigContracts[0]!.id).toBe("con-1");
  });

  it("computeKpis returns dashboard with 4 KPIs", async () => {
    await store.upsertInvoice(makeInvoice("inv-a", "paid"));
    await store.upsertInvoice(makeInvoice("inv-b", "overdue"));
    const dashboard = await store.computeKpis();
    expect(dashboard.kpis).toHaveLength(4);
    const ids = dashboard.kpis.map((k) => k.id);
    expect(ids).toContain("revenue_monthly");
    expect(ids).toContain("invoices_overdue");
    expect(ids).toContain("active_contracts");
    expect(ids).toContain("total_clients");
  });

  it("getDashboard reflects persisted KPIs", async () => {
    await store.upsertInvoice(makeInvoice("inv-c", "paid"));
    await store.computeKpis();
    const dash = await store.getDashboard();
    expect(dash.kpis.length).toBeGreaterThan(0);
  });
});

// ── LiveCoreLoop ──────────────────────────────────────────────────────────────

describe("LiveCoreLoop", () => {
  it("starts in idle state after start()", async () => {
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow });
    await loop.start();
    expect(loop.state).toBe("idle");
    loop.dispose();
  });

  it("is idempotent when start() called twice", async () => {
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow });
    await loop.start();
    await loop.start(); // no-op
    expect(loop.state).toBe("idle");
    loop.dispose();
  });

  it("pause() transitions to paused", async () => {
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow });
    await loop.start();
    await loop.pause();
    expect(loop.state).toBe("paused");
    loop.dispose();
  });

  it("resume() from paused returns to idle", async () => {
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow });
    await loop.start();
    await loop.pause();
    await loop.resume();
    expect(loop.state).toBe("idle");
    loop.dispose();
  });

  it("starts in paused if kill-switch says paused", async () => {
    const killSwitchFs = {
      read: async () => ({ paused: true, pausedAt: "2026-06-12T00:00:00Z", pausedBy: "user" as const }),
      write: async () => {},
    };
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow, killSwitchFs });
    await loop.start();
    expect(loop.state).toBe("paused");
    loop.dispose();
  });

  it("persists kill-switch on pause()", async () => {
    let persisted: { paused: boolean } | null = null;
    const killSwitchFs = {
      read: async () => null,
      write: async (data: { paused: boolean }) => { persisted = data; },
    };
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow, killSwitchFs });
    await loop.start();
    await loop.pause();
    expect(persisted).not.toBeNull();
    expect(persisted!.paused).toBe(true);
    loop.dispose();
  });

  it("notifies state listeners on transitions", async () => {
    const events: string[] = [];
    const loop = new LiveCoreLoop({ tickIntervalMs: 100_000, now: mockNow });
    const unsub = loop.onStateChange((s: LiveCoreStatus) => events.push(s.state));
    await loop.start();
    await loop.pause();
    await loop.resume();
    unsub();
    // starting, idle, paused, idle
    expect(events).toContain("starting");
    expect(events).toContain("idle");
    expect(events).toContain("paused");
    loop.dispose();
  });

  it("runs perception tick via onTick hook", async () => {
    let ticked = false;
    const loop = new LiveCoreLoop({
      tickIntervalMs: 1,
      now: mockNow,
      onTick: async () => { ticked = true; },
    });
    await loop.start();
    // Wait for tick (tickIntervalMs = 1ms)
    await new Promise((r) => setTimeout(r, 50));
    expect(loop.state).toBe("idle");
    expect(ticked).toBe(true);
    expect(loop.tickCount).toBeGreaterThan(0);
    loop.dispose();
  });
});
