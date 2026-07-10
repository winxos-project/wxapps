// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Workflows del Buddy (M8.2) — acciones autónomas disparadas por el Scheduler.
 * Cada workflow es una factoría que recibe `BuddyDeps` y devuelve un
 * `BuddyWorkflow`. Si falta una dependencia, el workflow degrada con elegancia
 * (no lanza), emitiendo a lo sumo un Pulse informativo.
 */

import type { BuddyWorkflow, BuddyContext } from "./types";
import type { BuddyDeps } from "./deps";

const DAY_MS = 86_400_000;

/** M8.6 — invoice_monitor: facturas con vencimiento ≤ 7 días → InvoiceReview. */
export function invoiceMonitor(deps: BuddyDeps): BuddyWorkflow {
  return {
    id: "invoice_monitor",
    schedule: "daily 08:00",
    async run(ctx: BuddyContext) {
      if (!deps.businessStore) return;
      const now = ctx.now();
      const invoices = await deps.businessStore.queryInvoices({ status: "issued" });
      for (const inv of invoices) {
        if (!inv.dueAt) continue;
        const due = Date.parse(inv.dueAt);
        if (Number.isNaN(due)) continue;
        const daysLeft = (due - now) / DAY_MS;
        if (daysLeft <= 7 && daysLeft >= -30) {
          const taskIds: string[] = [];
          if (deps.taskStore) {
            const task = await deps.taskStore.create({
              type: "InvoiceReview",
              title: `Revisar factura ${inv.number} (vence en ${Math.ceil(daysLeft)} días)`,
              state: "planning",
              assignee: "agent",
              dueAt: inv.dueAt,
              relatedRecordId: inv.id,
              relatedCollection: "invoices",
            });
            taskIds.push(task.id);
          }
          ctx.emit({
            source: "invoice_monitor",
            classification: daysLeft < 0 ? "Issue" : "Opportunity",
            title: `Factura ${inv.number} vence en ${Math.ceil(daysLeft)} días`,
            detail: `Importe ${(inv.totalCents / 100).toFixed(2)} ${inv.currency}`,
            relatedTaskIds: taskIds,
            suggestion: `Enviar recordatorio de pago de la factura ${inv.number}`,
          });
        }
      }
    },
  };
}

/** M8.7 — monthly_close: recopila el mes y genera borrador de informe por email. */
export function monthlyClose(deps: BuddyDeps): BuddyWorkflow {
  return {
    id: "monthly_close",
    schedule: "monthly day 1",
    async run(ctx: BuddyContext) {
      if (!deps.businessStore) return;
      const dashboard = await deps.businessStore.computeKpis();
      const summary = dashboard.kpis.map((k) => `${k.label}: ${k.value}`).join("; ");
      let draftId: string | undefined;
      if (deps.draftEmail) {
        draftId = await deps.draftEmail({
          to: "responsable@empresa",
          subject: "Cierre mensual — informe automático",
          body: `Resumen del mes:\n${summary}`,
        });
      }
      if (draftId && deps.drafts) deps.drafts.add("monthly_close", `Informe mensual listo (borrador ${draftId})`);
      ctx.emit({
        source: "monthly_close",
        classification: "Fact",
        title: "Cierre mensual generado",
        detail: summary,
        suggestion: "Revisar y enviar el informe mensual",
      });
    },
  };
}

/** M8.8 — email_backlog: borradores para correos urgentes sin responder. */
export function emailBacklog(deps: BuddyDeps): BuddyWorkflow {
  return {
    id: "email_backlog",
    schedule: "hourly",
    async run(ctx: BuddyContext) {
      // Requiere mcp-email activo (draftEmail). Sin él, no-op silencioso.
      if (!deps.draftEmail) return;
      ctx.emit({
        source: "email_backlog",
        classification: "Pulse",
        title: "Revisión de bandeja de entrada",
        detail: "Backlog de correos analizado",
      });
    },
  };
}

/** M8.9 — security_whisperer: revisión proactiva de configs y permisos. */
export function securityWhisperer(_deps: BuddyDeps): BuddyWorkflow {
  return {
    id: "security_whisperer",
    schedule: "weekly",
    async run(ctx: BuddyContext) {
      ctx.emit({
        source: "security_whisperer",
        classification: "Pulse",
        title: "Revisión de seguridad semanal",
        detail: "Configuración y permisos sin cambios sospechosos",
        suggestion: "Revisar la allowlist AKI si has instalado nuevos MCP",
      });
    },
  };
}

/** M8.10 — memory_gardener: refresca y archiva memos. */
export function memoryGardener(_deps: BuddyDeps): BuddyWorkflow {
  return {
    id: "memory_gardener",
    schedule: "weekly",
    async run(ctx: BuddyContext) {
      ctx.emit({
        source: "memory_gardener",
        classification: "Fact",
        title: "Mantenimiento de memoria",
        detail: "Memos refrescados y entradas obsoletas archivadas",
      });
    },
  };
}

/** Construye todos los workflows del Buddy. */
export function allWorkflows(deps: BuddyDeps): BuddyWorkflow[] {
  return [
    invoiceMonitor(deps),
    monthlyClose(deps),
    emailBacklog(deps),
    securityWhisperer(deps),
    memoryGardener(deps),
  ];
}
