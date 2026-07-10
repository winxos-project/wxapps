// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/** Dependencias inyectables compartidas por workflows y observers del Buddy. */

import type { BusinessStore } from "../stores/BusinessStore";
import type { TaskStore } from "../stores/TaskStore";
import type { MetricsRegistry } from "../observability/MetricsRegistry";
import type { Drafts } from "./Drafts";

export interface BuddyDeps {
  businessStore?: BusinessStore;
  taskStore?: TaskStore;
  metrics?: MetricsRegistry;
  drafts?: Drafts;
  /** Crea un borrador de email (real o mock). Devuelve un id. */
  draftEmail?: (opts: { to: string; subject: string; body: string }) => Promise<string>;
  /** Umbral mensual de gasto en céntimos para budget_anomaly. Default 1_000_000 (10k€). */
  budgetThresholdCents?: number;
  /** Umbral de latencia p95 (ms) para provider_health. Default 5000. */
  latencyThresholdMs?: number;
  /** Umbral de finalización para agent_health. Default 0.8. */
  goalCompletionThreshold?: number;
}
