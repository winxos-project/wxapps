// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Observers del Buddy (M8.3) — reaccionan a cambios de estado o métricas y emiten
 * eventos clasificados. Cada observer es una factoría que recibe `BuddyDeps`.
 */

import type { BuddyObserver, BuddyContext } from "./types";
import type { BuddyDeps } from "./deps";

const DAY_MS = 86_400_000;

/** M8.11 — budget_anomaly: gasto mensual supera umbral → Opportunity. */
export function budgetAnomaly(deps: BuddyDeps): BuddyObserver {
  return {
    id: "budget_anomaly",
    async check(ctx: BuddyContext) {
      if (!deps.businessStore) return;
      const threshold = deps.budgetThresholdCents ?? 1_000_000;
      const now = ctx.now();
      const periodStart = now - 30 * DAY_MS;
      const invoices = await deps.businessStore.queryInvoices();
      const monthlyTotal = invoices
        .filter((i) => Date.parse(i.issuedAt) >= periodStart)
        .reduce((s, i) => s + i.totalCents, 0);
      if (monthlyTotal > threshold) {
        ctx.emit({
          source: "budget_anomaly",
          classification: "Opportunity",
          title: "Gasto mensual elevado",
          detail: `Total ${(monthlyTotal / 100).toFixed(2)} € supera el umbral ${(threshold / 100).toFixed(2)} €`,
          suggestion: "Revisar las facturas del mes para detectar ahorros",
        });
      }
    },
  };
}

/** M8.12 — contract_expiry: contratos que vencen en 30 días → ContractRenewal. */
export function contractExpiry(deps: BuddyDeps): BuddyObserver {
  return {
    id: "contract_expiry",
    async check(ctx: BuddyContext) {
      if (!deps.businessStore) return;
      const now = ctx.now();
      const contracts = await deps.businessStore.queryContracts({ status: "active" });
      for (const c of contracts) {
        if (!c.expiresAt) continue;
        const exp = Date.parse(c.expiresAt);
        if (Number.isNaN(exp)) continue;
        const daysLeft = (exp - now) / DAY_MS;
        if (daysLeft <= 30 && daysLeft >= 0) {
          const taskIds: string[] = [];
          if (deps.taskStore) {
            const task = await deps.taskStore.create({
              type: "ContractRenewal",
              title: `Renovar contrato "${c.title}" (vence en ${Math.ceil(daysLeft)} días)`,
              state: "planning",
              assignee: "agent",
              dueAt: c.expiresAt,
              relatedRecordId: c.id,
              relatedCollection: "contracts",
            });
            taskIds.push(task.id);
          }
          ctx.emit({
            source: "contract_expiry",
            classification: "Issue",
            title: `Contrato "${c.title}" vence pronto`,
            detail: `Vence en ${Math.ceil(daysLeft)} días`,
            relatedTaskIds: taskIds,
          });
        }
      }
    },
  };
}

/** M8.13 — agent_health: tasa de finalización < umbral → Issue. */
export function agentHealth(deps: BuddyDeps): BuddyObserver {
  return {
    id: "agent_health",
    async check(ctx: BuddyContext) {
      if (!deps.metrics) return;
      const rate = deps.metrics.businessGoalCompletionRate();
      const threshold = deps.goalCompletionThreshold ?? 0.8;
      // Solo alerta si hay datos (rate calculada sobre >0 objetivos).
      const total =
        deps.metrics.getCounter("business_goals_completed") +
        deps.metrics.getCounter("business_goals_aborted");
      if (total > 0 && rate < threshold) {
        ctx.emit({
          source: "agent_health",
          classification: "Issue",
          title: "Tasa de finalización baja",
          detail: `business_goal_completion_rate=${(rate * 100).toFixed(0)}% < ${(threshold * 100).toFixed(0)}%`,
          suggestion: "Revisar los objetivos abortados recientes",
        });
      }
    },
  };
}

/** M8.14 — provider_health: latencia p95 > umbral → sugerencia de cambio de modo. */
export function providerHealth(deps: BuddyDeps): BuddyObserver {
  return {
    id: "provider_health",
    async check(ctx: BuddyContext) {
      if (!deps.metrics) return;
      const { p95, count } = deps.metrics.latencyPercentiles();
      const threshold = deps.latencyThresholdMs ?? 5000;
      if (count > 0 && p95 > threshold) {
        ctx.emit({
          source: "provider_health",
          classification: "Issue",
          title: "Latencia del modelo elevada",
          detail: `p95=${p95}ms > ${threshold}ms`,
          suggestion: "Considera cambiar de backend (ONNX ↔ vLLM)",
        });
      }
    },
  };
}

/** M8.15 — trajectory_clutter: hilos abandonados → sugerencia de archivo. */
export function trajectoryClutter(deps: BuddyDeps): BuddyObserver {
  return {
    id: "trajectory_clutter",
    async check(ctx: BuddyContext) {
      if (!deps.taskStore) return;
      const abandoned = await deps.taskStore.list({ state: "abandoned" });
      if (abandoned.length >= 3) {
        ctx.emit({
          source: "trajectory_clutter",
          classification: "Pulse",
          title: "Hilos abandonados acumulados",
          detail: `${abandoned.length} tareas abandonadas`,
          suggestion: "Archivar los hilos abandonados para reducir ruido",
        });
      }
    },
  };
}

/** Construye todos los observers del Buddy. */
export function allObservers(deps: BuddyDeps): BuddyObserver[] {
  return [
    budgetAnomaly(deps),
    contractExpiry(deps),
    agentHealth(deps),
    providerHealth(deps),
    trajectoryClutter(deps),
  ];
}
