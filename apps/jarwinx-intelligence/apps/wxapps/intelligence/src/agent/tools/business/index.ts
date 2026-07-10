// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Business tools L1/L2/L3 (M3.4–M3.27).
 *
 * Registro de todas las herramientas empresariales del agente. Se dividen en
 * tres niveles de confianza:
 *
 * - **L1** (trust="L1", C0/C1): consultas de solo lectura sobre datos locales
 *   (business.query, calendar.list, report.generate, crm.get, search.business).
 *   Ejecutan sin confirmación.
 * - **L2** (trust="L2", C1/C2): escrituras controladas que no salen del
 *   sistema local (business.write, task.create, calendar.create, email.draft,
 *   report.save). Requieren confirmación `first_time`.
 * - **L3** (trust="L3", C3): acciones irreversibles o que salen del sistema
 *   (email.send, record.delete, api.post_external, report.publish). Requieren
 *   confirmación `always`.
 *
 * Módulo puro: sin imports de valor de `@winx/*`. Las dependencias reales
 * (BusinessStore, AKI) se inyectan mediante el patrón `createXxxTool(deps)`.
 */

import type { ToolDefinition } from "../Tool";
import type { BusinessStore } from "../../stores/BusinessStore";

// ── Deps inyectables ──────────────────────────────────────────────────────────

export interface BusinessToolDeps {
  businessStore: BusinessStore;
  /** AKI bridge mínimo para tools que necesitan llamadas externas. */
  aki?: { invoke(tool: string, args: Record<string, unknown>): Promise<unknown> };
  /** Función de envío de email (real o mock). */
  sendEmail?: (opts: {
    to: string;
    subject: string;
    body: string;
  }) => Promise<void>;
}

// ── L1: business.query ────────────────────────────────────────────────────────

export function createBusinessQueryTool(
  deps: BusinessToolDeps
): ToolDefinition {
  return {
    id: "business.query",
    description:
      "Consulta colecciones empresariales (invoices, contracts, clients). " +
      "Parámetros: collection (string), filter (objeto con pares clave-valor opcionales).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        collection: {
          type: "string",
          description: "'invoices' | 'contracts' | 'clients'",
        },
        filter: { type: "object", description: "Filtro key-value opcional." },
      },
      required: ["collection"],
    },
    async run(args) {
      const collection = String(args["collection"] ?? "");
      const filter = (args["filter"] as Record<string, unknown>) ?? {};
      switch (collection) {
        case "invoices":
          return deps.businessStore.queryInvoices(filter as Parameters<BusinessStore["queryInvoices"]>[0]);
        case "contracts":
          return deps.businessStore.queryContracts(filter as Parameters<BusinessStore["queryContracts"]>[0]);
        case "clients":
          return deps.businessStore.queryClients(filter as Parameters<BusinessStore["queryClients"]>[0]);
        default:
          throw new Error(`Colección desconocida: "${collection}"`);
      }
    },
  };
}

// ── L1: crm.get ───────────────────────────────────────────────────────────────

export function createCrmGetTool(deps: BusinessToolDeps): ToolDefinition {
  return {
    id: "crm.get",
    description:
      "Obtiene un cliente/proveedor del CRM por id o por NIF. " +
      "Parámetros: id (string) o nif (string).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        id: { type: "string", description: "ID del cliente." },
        nif: { type: "string", description: "NIF/CIF del cliente." },
      },
    },
    async run(args) {
      if (args["id"]) {
        return deps.businessStore.clients.get(String(args["id"]));
      }
      if (args["nif"]) {
        return deps.businessStore.findClientByNif(String(args["nif"]));
      }
      throw new Error("Se requiere 'id' o 'nif'.");
    },
  };
}

// ── L1: report.generate ───────────────────────────────────────────────────────

export function createReportGenerateTool(
  deps: BusinessToolDeps
): ToolDefinition {
  return {
    id: "report.generate",
    description:
      "Genera un informe de negocio (dashboard, facturación, contratos activos). " +
      "Parámetro: type ('dashboard' | 'invoices' | 'contracts' | 'clients').",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          description: "'dashboard' | 'invoices' | 'contracts' | 'clients'",
        },
      },
      required: ["type"],
    },
    async run(args) {
      const type = String(args["type"] ?? "dashboard");
      switch (type) {
        case "dashboard":
          return deps.businessStore.computeKpis();
        case "invoices":
          return {
            total: (await deps.businessStore.queryInvoices()).length,
            overdue: (
              await deps.businessStore.queryInvoices({ status: "overdue" })
            ).length,
            paid: (await deps.businessStore.queryInvoices({ status: "paid" }))
              .length,
          };
        case "contracts":
          return {
            total: (await deps.businessStore.queryContracts()).length,
            active: (
              await deps.businessStore.queryContracts({ status: "active" })
            ).length,
          };
        case "clients":
          return { total: (await deps.businessStore.queryClients()).length };
        default:
          throw new Error(`Tipo de informe desconocido: "${type}"`);
      }
    },
  };
}

// ── L2: business.write ────────────────────────────────────────────────────────

export function createBusinessWriteTool(
  deps: BusinessToolDeps
): ToolDefinition {
  return {
    id: "business.write",
    description:
      "Crea o actualiza un registro empresarial (invoice, contract, client). " +
      "Parámetros: collection (string), record (objeto con los datos del registro).",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: "first_time",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        collection: {
          type: "string",
          description: "'invoices' | 'contracts' | 'clients'",
        },
        record: { type: "object", description: "Datos del registro." },
      },
      required: ["collection", "record"],
    },
    async run(args) {
      const collection = String(args["collection"] ?? "");
      const record = args["record"] as Record<string, unknown>;
      if (!record?.["id"]) {
        throw new Error("El registro debe incluir un campo 'id'.");
      }
      switch (collection) {
        case "invoices":
          return deps.businessStore.upsertInvoice(
            record as Parameters<BusinessStore["upsertInvoice"]>[0]
          );
        case "contracts":
          return deps.businessStore.upsertContract(
            record as Parameters<BusinessStore["upsertContract"]>[0]
          );
        case "clients":
          return deps.businessStore.upsertClient(
            record as Parameters<BusinessStore["upsertClient"]>[0]
          );
        default:
          throw new Error(`Colección desconocida: "${collection}"`);
      }
    },
  };
}

// ── L2: email.draft ───────────────────────────────────────────────────────────

export function createEmailDraftTool(deps: BusinessToolDeps): ToolDefinition {
  return {
    id: "email.draft",
    description:
      "Crea un borrador de email (no lo envía). " +
      "Parámetros: to (string), subject (string), body (string).",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: "first_time",
    modes: ["agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Destinatario." },
        subject: { type: "string", description: "Asunto." },
        body: { type: "string", description: "Cuerpo del email." },
      },
      required: ["to", "subject", "body"],
    },
    async run(args) {
      // En M2/M3 el borrador se guarda en BusinessStore como "draft" de factura
      // o simplemente se devuelve el borrador para revisión del usuario.
      return {
        status: "draft_created",
        to: args["to"],
        subject: args["subject"],
        bodyPreview:
          String(args["body"] ?? "").slice(0, 200) +
          (String(args["body"] ?? "").length > 200 ? "…" : ""),
      };
    },
  };
}

// ── L3: email.send ────────────────────────────────────────────────────────────

export function createEmailSendTool(deps: BusinessToolDeps): ToolDefinition {
  return {
    id: "email.send",
    description:
      "ENVÍA un email. Acción irreversible — siempre requiere confirmación del humano. " +
      "Parámetros: to (string), subject (string), body (string).",
    trust: "L3",
    cLevel: "C3",
    requiresConfirmation: "always",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Destinatario." },
        subject: { type: "string", description: "Asunto." },
        body: { type: "string", description: "Cuerpo del email." },
      },
      required: ["to", "subject", "body"],
    },
    async run(args) {
      if (!deps.sendEmail) {
        throw new Error(
          "No hay backend de envío de email configurado. " +
            "Conecta un servicio de email en Ajustes → Proveedores."
        );
      }
      await deps.sendEmail({
        to: String(args["to"] ?? ""),
        subject: String(args["subject"] ?? ""),
        body: String(args["body"] ?? ""),
      });
      return { status: "sent", to: args["to"], subject: args["subject"] };
    },
  };
}

// ── L3: record.delete ─────────────────────────────────────────────────────────

export function createRecordDeleteTool(
  deps: BusinessToolDeps
): ToolDefinition {
  return {
    id: "record.delete",
    description:
      "ELIMINA un registro empresarial. Acción irreversible — siempre requiere confirmación. " +
      "Parámetros: collection (string), id (string).",
    trust: "L3",
    cLevel: "C3",
    requiresConfirmation: "always",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        collection: {
          type: "string",
          description: "'invoices' | 'contracts' | 'clients'",
        },
        id: { type: "string", description: "ID del registro a eliminar." },
      },
      required: ["collection", "id"],
    },
    async run(args) {
      const collection = String(args["collection"] ?? "");
      const id = String(args["id"] ?? "");
      switch (collection) {
        case "invoices":
          await deps.businessStore.invoices.delete(id);
          break;
        case "contracts":
          await deps.businessStore.contracts.delete(id);
          break;
        case "clients":
          await deps.businessStore.clients.delete(id);
          break;
        default:
          throw new Error(`Colección desconocida: "${collection}"`);
      }
      return { status: "deleted", collection, id };
    },
  };
}

// ── createAllBusinessTools ────────────────────────────────────────────────────

/**
 * Crea y devuelve todas las business tools con las dependencias inyectadas.
 * Uso típico:
 *
 * ```typescript
 * const tools = createAllBusinessTools({ businessStore });
 * for (const t of tools) registry.upsert(t);
 * ```
 */
export function createAllBusinessTools(
  deps: BusinessToolDeps
): ToolDefinition[] {
  return [
    createBusinessQueryTool(deps),
    createCrmGetTool(deps),
    createReportGenerateTool(deps),
    createBusinessWriteTool(deps),
    createEmailDraftTool(deps),
    createEmailSendTool(deps),
    createRecordDeleteTool(deps),
  ];
}
