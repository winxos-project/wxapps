// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `BusinessStore` — colecciones de datos empresariales (M2.14).
 *
 * Proporciona un acceso tipado a las colecciones de negocio que el agente
 * gestiona: facturas, contratos, clientes y borradores de documentos.
 *
 * Arquitectura:
 * - Cada colección es un `Store<T>` independiente para que puedan persistir
 *   en rutas distintas y con backends diferentes.
 * - El `BusinessStore` agrupa las colecciones y expone helpers de alto nivel
 *   (`queryInvoices`, `upsertClient`, etc.) que el business-tool usa
 *   directamente.
 * - La escritura en FS se hace via `atomicWriteJson`: escribe a `.tmp` y renombra
 *   para evitar corrupción en interrupciones de corriente.
 *
 * Módulo puro: sin imports de valor de `@winx/*`.
 */

import { MemoryStore, FsStore } from "./Store";
import type { Store, FsStoreOptions } from "./Store";
import type {
  InvoiceRecord,
  ContractRecord,
  ClientRecord,
  BusinessKpi,
  BusinessDashboard,
} from "../types";

export type {
  InvoiceRecord,
  ContractRecord,
  ClientRecord,
  BusinessKpi,
  BusinessDashboard,
};

// ── Opciones ─────────────────────────────────────────────────────────────────

export interface BusinessStoreOptions {
  /** Backend de persistencia ("memory" | "fs"). Default: "memory". */
  backend?: "memory" | "fs";
  /**
   * Opciones del FsStore (requeridas si `backend === "fs"`).
   * `basePath` será el directorio base; cada colección añade un subdirectorio.
   */
  fs?: Omit<FsStoreOptions, "extension">;
  /** Reloj inyectable. */
  now?: () => number;
}

// ── Filtro de consulta genérico ───────────────────────────────────────────────

/** Predicado genérico para filtrar elementos de una colección. */
export type QueryFilter<T> = Partial<{
  [K in keyof T]: T[K] | ((v: T[K]) => boolean);
}>;

function matchesFilter<T extends object>(
  record: T,
  filter: QueryFilter<T>
): boolean {
  for (const key of Object.keys(filter) as Array<keyof T>) {
    const criterion = filter[key];
    if (criterion === undefined) continue;
    const value = record[key];
    if (typeof criterion === "function") {
      if (!(criterion as (v: T[typeof key]) => boolean)(value)) return false;
    } else {
      if (value !== criterion) return false;
    }
  }
  return true;
}

// ── BusinessStore ─────────────────────────────────────────────────────────────

export class BusinessStore {
  readonly invoices: Store<InvoiceRecord>;
  readonly contracts: Store<ContractRecord>;
  readonly clients: Store<ClientRecord>;
  readonly kpis: Store<BusinessKpi>;

  private readonly now: () => number;

  constructor(opts: BusinessStoreOptions = {}) {
    this.now = opts.now ?? (() => Date.now());

    if (opts.backend === "fs" && opts.fs) {
      const base = opts.fs.basePath.replace(/\/+$/, "");
      this.invoices = new FsStore<InvoiceRecord>({
        ...opts.fs,
        basePath: `${base}/invoices`,
        extension: ".json",
      });
      this.contracts = new FsStore<ContractRecord>({
        ...opts.fs,
        basePath: `${base}/contracts`,
        extension: ".json",
      });
      this.clients = new FsStore<ClientRecord>({
        ...opts.fs,
        basePath: `${base}/clients`,
        extension: ".json",
      });
      this.kpis = new FsStore<BusinessKpi>({
        ...opts.fs,
        basePath: `${base}/kpis`,
        extension: ".json",
      });
    } else {
      this.invoices = new MemoryStore<InvoiceRecord>();
      this.contracts = new MemoryStore<ContractRecord>();
      this.clients = new MemoryStore<ClientRecord>();
      this.kpis = new MemoryStore<BusinessKpi>();
    }
  }

  // ── Facturas ─────────────────────────────────────────────────────────────────

  /** Inserta o actualiza una factura. Actualiza `updatedAt` automáticamente. */
  async upsertInvoice(
    record: Omit<InvoiceRecord, "createdAt" | "updatedAt"> &
      Partial<Pick<InvoiceRecord, "createdAt" | "updatedAt">>
  ): Promise<InvoiceRecord> {
    const now = new Date(this.now()).toISOString();
    const existing = await this.invoices.get(record.id);
    const full: InvoiceRecord = {
      ...record,
      createdAt: existing?.createdAt ?? record.createdAt ?? now,
      updatedAt: now,
    };
    await this.invoices.set(full.id, full);
    return full;
  }

  /** Consulta facturas con filtro opcional. */
  async queryInvoices(
    filter?: QueryFilter<InvoiceRecord>
  ): Promise<InvoiceRecord[]> {
    const all = await this.invoices.list();
    if (!filter) return all;
    return all.filter((r) => matchesFilter(r, filter));
  }

  // ── Contratos ────────────────────────────────────────────────────────────────

  /** Inserta o actualiza un contrato. */
  async upsertContract(
    record: Omit<ContractRecord, "createdAt" | "updatedAt"> &
      Partial<Pick<ContractRecord, "createdAt" | "updatedAt">>
  ): Promise<ContractRecord> {
    const now = new Date(this.now()).toISOString();
    const existing = await this.contracts.get(record.id);
    const full: ContractRecord = {
      ...record,
      createdAt: existing?.createdAt ?? record.createdAt ?? now,
      updatedAt: now,
    };
    await this.contracts.set(full.id, full);
    return full;
  }

  /** Consulta contratos con filtro opcional. */
  async queryContracts(
    filter?: QueryFilter<ContractRecord>
  ): Promise<ContractRecord[]> {
    const all = await this.contracts.list();
    if (!filter) return all;
    return all.filter((r) => matchesFilter(r, filter));
  }

  // ── Clientes ──────────────────────────────────────────────────────────────────

  /** Inserta o actualiza un cliente. */
  async upsertClient(
    record: Omit<ClientRecord, "createdAt" | "updatedAt"> &
      Partial<Pick<ClientRecord, "createdAt" | "updatedAt">>
  ): Promise<ClientRecord> {
    const now = new Date(this.now()).toISOString();
    const existing = await this.clients.get(record.id);
    const full: ClientRecord = {
      ...record,
      createdAt: existing?.createdAt ?? record.createdAt ?? now,
      updatedAt: now,
    };
    await this.clients.set(full.id, full);
    return full;
  }

  /** Busca un cliente por NIF. */
  async findClientByNif(nif: string): Promise<ClientRecord | null> {
    const all = await this.clients.list();
    return all.find((c) => c.nif === nif) ?? null;
  }

  /** Consulta clientes con filtro opcional. */
  async queryClients(
    filter?: QueryFilter<ClientRecord>
  ): Promise<ClientRecord[]> {
    const all = await this.clients.list();
    if (!filter) return all;
    return all.filter((r) => matchesFilter(r, filter));
  }

  // ── KPIs ──────────────────────────────────────────────────────────────────────

  /** Guarda o actualiza un KPI. */
  async upsertKpi(kpi: BusinessKpi): Promise<void> {
    await this.kpis.set(kpi.id, kpi);
  }

  /** Devuelve el snapshot del dashboard con todos los KPIs. */
  async getDashboard(): Promise<BusinessDashboard> {
    const kpis = await this.kpis.list();
    const computedAt =
      kpis.length > 0
        ? kpis.reduce((latest, k) =>
            k.computedAt > latest.computedAt ? k : latest
          ).computedAt
        : new Date(this.now()).toISOString();
    return { kpis, lastComputedAt: computedAt };
  }

  /**
   * Calcula KPIs básicos a partir de las colecciones actuales.
   * Persiste los KPIs calculados y devuelve el dashboard.
   */
  async computeKpis(): Promise<BusinessDashboard> {
    const now = this.now();
    const nowIso = new Date(now).toISOString();
    const periodStart = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

    const invoices = await this.invoices.list();
    const contracts = await this.contracts.list();
    const clients = await this.clients.list();

    // Ingresos del último mes (facturas pagadas con issuedAt en el período)
    const paidThisMonth = invoices.filter(
      (i) => i.status === "paid" && i.issuedAt >= periodStart
    );
    const revenueThisMonth = paidThisMonth.reduce(
      (s, i) => s + i.totalCents,
      0
    );

    // Facturas pendientes de pago
    const overdueCount = invoices.filter((i) => i.status === "overdue").length;

    // Contratos activos
    const activeContracts = contracts.filter(
      (c) => c.status === "active"
    ).length;

    const computed: BusinessKpi[] = [
      {
        id: "revenue_monthly",
        label: "Facturación mensual",
        value: revenueThisMonth,
        unit: "EUR_cents",
        trend: "stable",
        changePercent: 0,
        periodStart,
        periodEnd: nowIso,
        computedAt: nowIso,
      },
      {
        id: "invoices_overdue",
        label: "Facturas vencidas",
        value: overdueCount,
        unit: "count",
        trend: overdueCount > 0 ? "up" : "stable",
        changePercent: 0,
        periodStart,
        periodEnd: nowIso,
        computedAt: nowIso,
      },
      {
        id: "active_contracts",
        label: "Contratos activos",
        value: activeContracts,
        unit: "count",
        trend: "stable",
        changePercent: 0,
        periodStart,
        periodEnd: nowIso,
        computedAt: nowIso,
      },
      {
        id: "total_clients",
        label: "Clientes registrados",
        value: clients.length,
        unit: "count",
        trend: "stable",
        changePercent: 0,
        periodStart,
        periodEnd: nowIso,
        computedAt: nowIso,
      },
    ];

    for (const kpi of computed) {
      await this.upsertKpi(kpi);
    }

    return { kpis: computed, lastComputedAt: nowIso };
  }
}
