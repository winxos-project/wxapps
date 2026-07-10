// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tests de aceptación M3 — Tools empresariales L1/L2/L3 + path-traversal.
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  createBusinessQueryTool,
  createCrmGetTool,
  createReportGenerateTool,
  createBusinessWriteTool,
  createEmailDraftTool,
  createEmailSendTool,
  createRecordDeleteTool,
  createAllBusinessTools,
} from "../agent/tools/business/index";
import { BusinessStore } from "../agent/stores/BusinessStore";
import {
  validatePath,
  validateToolArgs,
  normalizePath,
} from "../agent/tools/security/pathValidator";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeStore() {
  return new BusinessStore();
}

async function populateStore(store: BusinessStore) {
  await store.upsertInvoice({
    id: "inv-test-1",
    number: "2026-001",
    issuerNif: "B12345678",
    issuerName: "Empresa",
    recipientNif: "12345678Z",
    recipientName: "Cliente",
    issuedAt: "2026-01-01",
    totalCents: 12100,
    currency: "EUR",
    status: "overdue",
    lines: [],
    tags: [],
  });
  await store.upsertClient({
    id: "cli-test-1",
    name: "Test S.L.",
    nif: "B98765432",
    type: "client",
    tags: [],
  });
}

// ── business.query ────────────────────────────────────────────────────────────

describe("business.query L1 tool", () => {
  let store: BusinessStore;

  beforeEach(async () => {
    store = makeStore();
    await populateStore(store);
  });

  it("queries invoices without filter", async () => {
    const tool = createBusinessQueryTool({ businessStore: store });
    const result = await tool.run({ collection: "invoices" });
    expect(Array.isArray(result)).toBe(true);
    expect((result as unknown[]).length).toBeGreaterThan(0);
  });

  it("queries invoices with status filter", async () => {
    const tool = createBusinessQueryTool({ businessStore: store });
    const result = (await tool.run({
      collection: "invoices",
      filter: { status: "overdue" },
    })) as unknown[];
    expect(result.length).toBe(1);
  });

  it("queries clients collection", async () => {
    const tool = createBusinessQueryTool({ businessStore: store });
    const result = (await tool.run({ collection: "clients" })) as unknown[];
    expect(result.length).toBe(1);
  });

  it("throws for unknown collection", async () => {
    const tool = createBusinessQueryTool({ businessStore: store });
    await expect(tool.run({ collection: "unicorns" })).rejects.toThrow(
      "Colección desconocida"
    );
  });

  it("has trust L1 and cLevel C0", () => {
    const tool = createBusinessQueryTool({ businessStore: store });
    expect(tool.trust).toBe("L1");
    expect(tool.cLevel).toBe("C0");
    expect(tool.requiresConfirmation).toBe(false);
  });
});

// ── crm.get ───────────────────────────────────────────────────────────────────

describe("crm.get L1 tool", () => {
  it("finds client by NIF", async () => {
    const store = makeStore();
    await populateStore(store);
    const tool = createCrmGetTool({ businessStore: store });
    const result = await tool.run({ nif: "B98765432" });
    expect(result).not.toBeNull();
    expect((result as Record<string, unknown>)["name"]).toBe("Test S.L.");
  });

  it("returns null for unknown NIF", async () => {
    const tool = createCrmGetTool({ businessStore: makeStore() });
    const result = await tool.run({ nif: "X00000000" });
    expect(result).toBeNull();
  });

  it("throws without id or nif", async () => {
    const tool = createCrmGetTool({ businessStore: makeStore() });
    await expect(tool.run({})).rejects.toThrow("Se requiere");
  });
});

// ── report.generate ───────────────────────────────────────────────────────────

describe("report.generate L1 tool", () => {
  it("generates dashboard report", async () => {
    const store = makeStore();
    await populateStore(store);
    const tool = createReportGenerateTool({ businessStore: store });
    const result = (await tool.run({ type: "dashboard" })) as Record<string, unknown>;
    expect(result["kpis"]).toBeDefined();
  });

  it("generates invoices summary", async () => {
    const store = makeStore();
    await populateStore(store);
    const tool = createReportGenerateTool({ businessStore: store });
    const result = (await tool.run({ type: "invoices" })) as Record<string, unknown>;
    expect(result["total"]).toBe(1);
    expect(result["overdue"]).toBe(1);
  });
});

// ── business.write L2 ─────────────────────────────────────────────────────────

describe("business.write L2 tool", () => {
  it("creates an invoice", async () => {
    const store = makeStore();
    const tool = createBusinessWriteTool({ businessStore: store });
    const record = {
      id: "inv-new",
      number: "2026-NEW",
      issuerNif: "B00000001",
      issuerName: "Nuevo",
      recipientNif: "00000001Z",
      recipientName: "Dest",
      issuedAt: "2026-06-01",
      totalCents: 5000,
      currency: "EUR",
      status: "draft",
      lines: [],
      tags: [],
    };
    const result = await tool.run({ collection: "invoices", record });
    expect((result as Record<string, unknown>)["id"]).toBe("inv-new");
  });

  it("has trust L2 and requiresConfirmation first_time", () => {
    const tool = createBusinessWriteTool({ businessStore: makeStore() });
    expect(tool.trust).toBe("L2");
    expect(tool.requiresConfirmation).toBe("first_time");
  });

  it("throws if record has no id", async () => {
    const tool = createBusinessWriteTool({ businessStore: makeStore() });
    await expect(
      tool.run({ collection: "invoices", record: { number: "no-id" } })
    ).rejects.toThrow("'id'");
  });
});

// ── email.draft L2 ───────────────────────────────────────────────────────────

describe("email.draft L2 tool", () => {
  it("creates a draft without sending", async () => {
    const tool = createEmailDraftTool({ businessStore: makeStore() });
    const result = (await tool.run({
      to: "cliente@empresa.es",
      subject: "Factura vencida",
      body: "Buenos días...",
    })) as Record<string, unknown>;
    expect(result["status"]).toBe("draft_created");
    expect(result["to"]).toBe("cliente@empresa.es");
  });
});

// ── email.send L3 ─────────────────────────────────────────────────────────────

describe("email.send L3 tool", () => {
  it("has trust L3, cLevel C3, always confirmation", () => {
    const tool = createEmailSendTool({ businessStore: makeStore() });
    expect(tool.trust).toBe("L3");
    expect(tool.cLevel).toBe("C3");
    expect(tool.requiresConfirmation).toBe("always");
  });

  it("throws if no sendEmail backend", async () => {
    const tool = createEmailSendTool({ businessStore: makeStore() });
    await expect(
      tool.run({ to: "a@b.com", subject: "Test", body: "..." })
    ).rejects.toThrow("backend de envío");
  });

  it("invokes sendEmail backend when provided", async () => {
    let sent: { to: string; subject: string; body: string } | null = null;
    const tool = createEmailSendTool({
      businessStore: makeStore(),
      sendEmail: async (opts) => { sent = opts; },
    });
    await tool.run({ to: "x@y.com", subject: "Hola", body: "Cuerpo" });
    expect(sent).not.toBeNull();
    expect(sent!.to).toBe("x@y.com");
  });
});

// ── record.delete L3 ─────────────────────────────────────────────────────────

describe("record.delete L3 tool", () => {
  it("deletes an invoice", async () => {
    const store = makeStore();
    await populateStore(store);
    const tool = createRecordDeleteTool({ businessStore: store });
    const result = (await tool.run({
      collection: "invoices",
      id: "inv-test-1",
    })) as Record<string, unknown>;
    expect(result["status"]).toBe("deleted");
    const all = await store.queryInvoices();
    expect(all).toHaveLength(0);
  });

  it("has trust L3 and always confirmation", () => {
    const tool = createRecordDeleteTool({ businessStore: makeStore() });
    expect(tool.trust).toBe("L3");
    expect(tool.requiresConfirmation).toBe("always");
  });
});

// ── createAllBusinessTools ───────────────────────────────────────────────────

describe("createAllBusinessTools", () => {
  it("returns 7 tools", () => {
    const tools = createAllBusinessTools({ businessStore: makeStore() });
    expect(tools).toHaveLength(7);
  });

  it("all tools have valid schema", () => {
    const tools = createAllBusinessTools({ businessStore: makeStore() });
    for (const t of tools) {
      expect(t.schema.type).toBe("object");
      expect(typeof t.id).toBe("string");
      expect(t.id.length).toBeGreaterThan(0);
    }
  });
});

// ── pathValidator ─────────────────────────────────────────────────────────────

describe("pathValidator", () => {
  const opts = {
    allowedRoots: ["~/Documents/intelligence", "~/Downloads"],
  };

  it("allows valid path under allowed root", () => {
    const result = validatePath("~/Documents/intelligence/invoices/inv.json", opts);
    expect(result.ok).toBe(true);
  });

  it("blocks path traversal with ..", () => {
    const result = validatePath("~/Documents/intelligence/../../../etc/passwd", opts);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/path traversal/i);
  });

  it("blocks path outside allowed roots", () => {
    const result = validatePath("~/secret/data.txt", opts);
    expect(result.ok).toBe(false);
  });

  it("blocks empty path", () => {
    const result = validatePath("", opts);
    expect(result.ok).toBe(false);
  });

  it("blocks known dangerous segments", () => {
    const result = validatePath("/etc/passwd", opts);
    expect(result.ok).toBe(false);
  });

  it("normalizes redundant separators", () => {
    const normalized = normalizePath("~/Documents//intelligence/./data");
    expect(normalized).not.toContain("//");
    expect(normalized).not.toContain("/.");
  });

  it("validateToolArgs checks path keys", () => {
    const result = validateToolArgs(
      { path: "~/Documents/intelligence/ok.pdf", other: "ignored" },
      ["path"],
      opts
    );
    expect(result.ok).toBe(true);
  });

  it("validateToolArgs fails for traversal in path key", () => {
    const result = validateToolArgs(
      { path: "~/Documents/intelligence/../../etc" },
      ["path"],
      opts
    );
    expect(result.ok).toBe(false);
  });

  it("validateToolArgs ignores non-string values", () => {
    const result = validateToolArgs(
      { count: 42, flag: true },
      ["count", "flag"],
      opts
    );
    expect(result.ok).toBe(true);
  });
});
