// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * MetricsRegistry (M7.2) — métricas de negocio del agente.
 *
 * Registro ligero de counters, gauges e histogramas (para latencias p50/p95).
 * Cubre las métricas 7.10–7.16 del ROADMAP y produce un snapshot consumible por
 * `DashboardView` y por el endpoint `/__metrics` (dev). Todo en memoria, sin red.
 *
 * Métricas de negocio (ROADMAP §M7.2):
 *   7.10 documents_processed_total
 *   7.11 tasks_created_by_agent / tasks_created_by_human
 *   7.12 emails_drafted / emails_sent_l3_approved
 *   7.13 avg_extraction_confidence
 *   7.14 meetings_transcribed_minutes
 *   7.15 business_goal_completion_rate
 *   7.16 phi4_es_response_latency_p50/p95
 */

export interface MetricSnapshotEntry {
  name: string;
  type: "counter" | "gauge" | "histogram";
  value: number;
  /** Solo para histogramas. */
  p50?: number;
  p95?: number;
  count?: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? 0;
}

export class MetricsRegistry {
  private counters = new Map<string, number>();
  private gauges = new Map<string, number>();
  private histograms = new Map<string, number[]>();

  // ── Primitivas ─────────────────────────────────────────────────────────────

  increment(name: string, by = 1): void {
    this.counters.set(name, (this.counters.get(name) ?? 0) + by);
  }

  setGauge(name: string, value: number): void {
    this.gauges.set(name, value);
  }

  observe(name: string, value: number): void {
    const arr = this.histograms.get(name) ?? [];
    arr.push(value);
    this.histograms.set(name, arr);
  }

  getCounter(name: string): number {
    return this.counters.get(name) ?? 0;
  }

  getGauge(name: string): number | undefined {
    return this.gauges.get(name);
  }

  // ── Helpers de negocio (7.10–7.16) ──────────────────────────────────────────

  /** 7.10 — documento extraído con éxito (+ confianza para 7.13). */
  recordDocumentProcessed(confidence?: number): void {
    this.increment("documents_processed_total");
    if (typeof confidence === "number") this.observe("extraction_confidence", confidence);
  }

  /** 7.11 — tarea creada, atribuida a agente o humano. */
  recordTaskCreated(by: "agent" | "human"): void {
    this.increment(by === "agent" ? "tasks_created_by_agent" : "tasks_created_by_human");
  }

  /** 7.12 — borrador de email creado. */
  recordEmailDrafted(): void {
    this.increment("emails_drafted");
  }

  /** 7.12 — email enviado tras aprobación L3. */
  recordEmailSent(): void {
    this.increment("emails_sent_l3_approved");
  }

  /** 7.14 — minutos de audio transcritos. */
  recordMeetingTranscribed(minutes: number): void {
    this.increment("meetings_transcribed_minutes", minutes);
  }

  /** 7.15 — resultado de una tarea de agente (completada vs abortada). */
  recordBusinessGoal(outcome: "completed" | "aborted"): void {
    this.increment(outcome === "completed" ? "business_goals_completed" : "business_goals_aborted");
  }

  /** 7.16 — latencia de respuesta del modelo en español (ms). */
  recordPhi4Latency(ms: number): void {
    this.observe("phi4_es_response_latency", ms);
  }

  // ── Métricas derivadas ──────────────────────────────────────────────────────

  /** 7.13 — confianza media de extracción. */
  avgExtractionConfidence(): number {
    const arr = this.histograms.get("extraction_confidence") ?? [];
    if (arr.length === 0) return 0;
    return arr.reduce((s, v) => s + v, 0) / arr.length;
  }

  /** 7.11 — ratio de automatización (tareas de agente / total). */
  automationRatio(): number {
    const agent = this.getCounter("tasks_created_by_agent");
    const human = this.getCounter("tasks_created_by_human");
    const total = agent + human;
    return total === 0 ? 0 : agent / total;
  }

  /** 7.12 — tasa de aprobación de emails (enviados / borradores). */
  emailApprovalRate(): number {
    const drafted = this.getCounter("emails_drafted");
    const sent = this.getCounter("emails_sent_l3_approved");
    return drafted === 0 ? 0 : sent / drafted;
  }

  /** 7.15 — tasa de finalización de objetivos de negocio. */
  businessGoalCompletionRate(): number {
    const ok = this.getCounter("business_goals_completed");
    const aborted = this.getCounter("business_goals_aborted");
    const total = ok + aborted;
    return total === 0 ? 0 : ok / total;
  }

  /** 7.16 — percentiles de latencia del modelo. */
  latencyPercentiles(name = "phi4_es_response_latency"): { p50: number; p95: number; count: number } {
    const sorted = [...(this.histograms.get(name) ?? [])].sort((a, b) => a - b);
    return { p50: percentile(sorted, 50), p95: percentile(sorted, 95), count: sorted.length };
  }

  // ── Snapshot ────────────────────────────────────────────────────────────────

  /** Snapshot completo para `/__metrics` y `DashboardView`. */
  snapshot(): MetricSnapshotEntry[] {
    const out: MetricSnapshotEntry[] = [];
    for (const [name, value] of this.counters) out.push({ name, type: "counter", value });
    for (const [name, value] of this.gauges) out.push({ name, type: "gauge", value });
    for (const [name, values] of this.histograms) {
      const sorted = [...values].sort((a, b) => a - b);
      out.push({
        name,
        type: "histogram",
        value: values.reduce((s, v) => s + v, 0),
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        count: values.length,
      });
    }
    return out;
  }

  /** Resumen de negocio de alto nivel (≥5 métricas para aceptación M7). */
  businessSummary(): Record<string, number> {
    const lat = this.latencyPercentiles();
    return {
      documents_processed_total: this.getCounter("documents_processed_total"),
      automation_ratio: this.automationRatio(),
      avg_extraction_confidence: this.avgExtractionConfidence(),
      email_approval_rate: this.emailApprovalRate(),
      meetings_transcribed_minutes: this.getCounter("meetings_transcribed_minutes"),
      business_goal_completion_rate: this.businessGoalCompletionRate(),
      phi4_es_latency_p50: lat.p50,
      phi4_es_latency_p95: lat.p95,
    };
  }

  /** Formato texto plano estilo Prometheus para `/__metrics`. */
  toPrometheus(): string {
    const lines: string[] = [];
    for (const e of this.snapshot()) {
      if (e.type === "histogram") {
        lines.push(`${e.name}_sum ${e.value}`);
        lines.push(`${e.name}_count ${e.count ?? 0}`);
        lines.push(`${e.name}{quantile="0.5"} ${e.p50 ?? 0}`);
        lines.push(`${e.name}{quantile="0.95"} ${e.p95 ?? 0}`);
      } else {
        lines.push(`${e.name} ${e.value}`);
      }
    }
    return lines.join("\n") + "\n";
  }

  reset(): void {
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
  }
}

/** Registro de métricas singleton. */
export const metrics = new MetricsRegistry();
