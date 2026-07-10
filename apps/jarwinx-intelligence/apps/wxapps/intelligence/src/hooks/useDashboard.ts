// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * useDashboard (M2.16) — hook de KPIs de negocio para `DashboardView`.
 *
 * Combina los KPIs calculados del `BusinessStore` (facturación, contratos,
 * clientes…) con el resumen de métricas de negocio del `MetricsRegistry`
 * (automatización, latencia del modelo, etc.). La lógica de agregación vive en
 * `computeDashboard` (función pura, testeable sin React).
 */

import { useCallback, useEffect, useState } from "react";
import type { BusinessStore, BusinessDashboard } from "../agent/stores/BusinessStore";
import type { MetricsRegistry } from "../agent/observability/MetricsRegistry";

export interface DashboardKpi {
  id: string;
  label: string;
  value: number;
  /** Formato sugerido para la UI. */
  format: "currency_cents" | "count" | "percent" | "ms";
}

export interface DashboardData {
  kpis: DashboardKpi[];
  lastComputedAt: string;
}

/** Construye la lista unificada de KPIs (pura — testeable sin React). */
export function computeDashboard(
  business: BusinessDashboard,
  metrics: Record<string, number>,
): DashboardData {
  const kpis: DashboardKpi[] = [];

  for (const k of business.kpis) {
    kpis.push({
      id: k.id,
      label: k.label,
      value: k.value,
      format: k.unit === "EUR_cents" ? "currency_cents" : "count",
    });
  }

  const metricMeta: Array<{ id: string; label: string; format: DashboardKpi["format"] }> = [
    { id: "documents_processed_total", label: "Documentos procesados", format: "count" },
    { id: "automation_ratio", label: "Ratio de automatización", format: "percent" },
    { id: "avg_extraction_confidence", label: "Confianza de extracción", format: "percent" },
    { id: "email_approval_rate", label: "Tasa de aprobación de emails", format: "percent" },
    { id: "meetings_transcribed_minutes", label: "Minutos transcritos", format: "count" },
    { id: "business_goal_completion_rate", label: "Objetivos completados", format: "percent" },
    { id: "phi4_es_latency_p95", label: "Latencia modelo (p95)", format: "ms" },
  ];
  for (const m of metricMeta) {
    if (m.id in metrics) {
      kpis.push({ id: m.id, label: m.label, value: metrics[m.id] ?? 0, format: m.format });
    }
  }

  return { kpis, lastComputedAt: business.lastComputedAt };
}

export interface UseDashboardDeps {
  businessStore: BusinessStore;
  metrics: MetricsRegistry;
}

export interface UseDashboardResult {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useDashboard(deps: UseDashboardDeps): UseDashboardResult {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const business = await deps.businessStore.computeKpis();
      const summary = deps.metrics.businessSummary();
      setData(computeDashboard(business, summary));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [deps.businessStore, deps.metrics]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}

/** Formatea un KPI para mostrar (pura). */
export function formatKpi(kpi: DashboardKpi): string {
  switch (kpi.format) {
    case "currency_cents":
      return `${(kpi.value / 100).toLocaleString("es-ES", { minimumFractionDigits: 2 })} €`;
    case "percent":
      return `${Math.round(kpi.value * 100)}%`;
    case "ms":
      return `${Math.round(kpi.value)} ms`;
    default:
      return String(kpi.value);
  }
}
