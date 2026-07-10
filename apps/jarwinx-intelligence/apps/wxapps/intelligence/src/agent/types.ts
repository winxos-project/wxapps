// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Barrel de tipos compartidos del runtime del agente.
 *
 * Reexporta los tipos públicos definidos en cada módulo para que los
 * consumidores puedan importar desde un único punto:
 *
 *     import type { LlmMessage, ReActEvent, StoredMessage } from "./types";
 *
 * Reglas:
 * - Solo se reexportan `type`/`interface`, nunca implementaciones.
 * - Si añades un tipo nuevo en `agent/*.ts` consumido por otra carpeta, añádelo aquí.
 */

export type { LlmMessage, LlmCompletionOptions, LlmClient } from "./providers/LlmClient";
export type {
  StoredMessage,
  ConversationSummary,
  StoredConversation,
} from "./stores/ConversationStore";
export type { FeedbackEntry } from "./stores/FeedbackStore";
export type { KnowledgeEntry, RetrievedChunk } from "./stores/KnowledgeStore";
export type { ReActStep, ReActEvent } from "./runtime/ReActLoop";
export type {
  CLevel,
  AgentPresenceState,
  AgentPresenceEvent,
  VoicePrompt,
  LiveCoreState,
  AutonomyBudget,
  ControlElevation,
  LiveCoreStatus,
} from "./runtime/LiveCore";
export type {
  ToolEvaluationChecks,
  ToolEvaluationResult,
} from "./tools/ToolEvaluator";
export type {
  ToolTrust,
  AgentMode,
  ConfirmationPolicy,
  ToolSchema,
  ToolDefinition,
} from "./tools/Tool";
export type {
  AgentEventKind,
  AgentBusEvent,
  AgentEventInput,
  AgentEventListener,
} from "./runtime/EventBus";
export type {
  ConfirmationDecision,
  ConfirmationRequest,
  ConfirmationHandler,
  ToolInvocationResult,
  RuntimeOptions,
} from "./runtime/Runtime";
export type { LiveCoreService, LiveCoreServiceOptions } from "./service";
export type { RegistryEntry } from "./mcp/McpRegistry";
export type {
  DynamicHandler,
  SandboxedTool,
  SandboxResult,
} from "./mcp/WorkerSandbox";

// ── Tipos de negocio (M2) ─────────────────────────────────────────────────────

/**
 * Factura o documento de cobro/pago.
 * Los campos `amount` están en céntimos (entero) para evitar flotantes.
 */
export interface InvoiceRecord {
  id: string;
  /** Número de factura legible (ej: "2026-0042"). */
  number: string;
  /** NIF/CIF del emisor. */
  issuerNif: string;
  /** Nombre del emisor. */
  issuerName: string;
  /** NIF/CIF del receptor. */
  recipientNif: string;
  /** Nombre del receptor. */
  recipientName: string;
  /** Fecha de emisión (ISO 8601). */
  issuedAt: string;
  /** Fecha de vencimiento (ISO 8601). */
  dueAt?: string;
  /** Importe total en céntimos (base + IVA). */
  totalCents: number;
  /** Divisa ISO 4217. Default "EUR". */
  currency: string;
  /** Estado de pago. */
  status: "draft" | "issued" | "paid" | "overdue" | "cancelled";
  /** Conceptos de la factura. */
  lines: Array<{
    description: string;
    quantityCents: number;
    unitPriceCents: number;
    vatPercent: number;
  }>;
  /** Notas libres. */
  notes?: string;
  /** Tags libres para clasificación. */
  tags: string[];
  /** Ruta al PDF original (si se procesó via document.extract). */
  sourcePath?: string;
  /** Timestamp de creación en el sistema. */
  createdAt: string;
  updatedAt: string;
}

/** Contrato o acuerdo con un cliente/proveedor. */
export interface ContractRecord {
  id: string;
  /** Título descriptivo del contrato. */
  title: string;
  /** Partes firmantes (NIF o nombre). */
  parties: string[];
  /** Fecha de firma (ISO 8601). */
  signedAt?: string;
  /** Fecha de inicio de vigencia (ISO 8601). */
  startsAt: string;
  /** Fecha de expiración (ISO 8601, null = indefinido). */
  expiresAt?: string;
  /** Estado del contrato. */
  status: "draft" | "active" | "expired" | "terminated";
  /** Valor económico total en céntimos (0 si no aplica). */
  valueCents: number;
  /** Divisa ISO 4217. */
  currency: string;
  /** Resumen ejecutivo generado por el agente. */
  summary?: string;
  /** Ruta al PDF/DOCX original. */
  sourcePath?: string;
  /** Tags libres para clasificación. */
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/** Cliente o proveedor registrado en el CRM ligero. */
export interface ClientRecord {
  id: string;
  /** Nombre completo / razón social. */
  name: string;
  /** NIF/CIF (opcional si es persona sin empresa). */
  nif?: string;
  /** Email principal. */
  email?: string;
  /** Teléfono principal. */
  phone?: string;
  /** Dirección postal. */
  address?: string;
  /** Rol del tercero. */
  type: "client" | "supplier" | "both" | "partner";
  /** Notas del CRM. */
  notes?: string;
  /** Tags libres. */
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * KPI de negocio calculado periódicamente por el agente.
 * Todos los importes monetarios en céntimos.
 */
export interface BusinessKpi {
  /** Identificador del KPI (ej: "revenue_monthly", "invoices_overdue"). */
  id: string;
  /** Etiqueta legible. */
  label: string;
  /** Valor numérico actual. */
  value: number;
  /** Unidad de medida (ej: "EUR_cents", "count", "%"). */
  unit: string;
  /** Tendencia respecto al período anterior. */
  trend: "up" | "down" | "stable";
  /** Porcentaje de cambio respecto al período anterior (puede ser negativo). */
  changePercent: number;
  /** ISO 8601 del período de cómputo. */
  periodStart: string;
  periodEnd: string;
  /** Timestamp de cálculo. */
  computedAt: string;
}

/** Snapshot de KPIs para el DashboardView. */
export interface BusinessDashboard {
  kpis: BusinessKpi[];
  /** Cuando se calculó el último snapshot. */
  lastComputedAt: string;
}

// ── Tipos de trayectoria (M2) ─────────────────────────────────────────────────

/** Paso individual de una trayectoria de razonamiento. */
export interface TrajectoryStep {
  /** Tipo de paso. */
  type: "thought" | "action" | "observation" | "final_answer" | "aiml_match";
  /** Contenido textual del paso. */
  content: string;
  /** Tool invocada (si type === "action"). */
  tool?: string;
  /** Argumentos de la invocación. */
  args?: Record<string, unknown>;
  /** Resultado devuelto por la tool (si type === "observation"). */
  result?: unknown;
  /** Timestamp del paso (ms epoch). */
  timestamp: number;
}

/** Trayectoria completa de un ciclo de razonamiento del agente. */
export interface TrajectoryRecord {
  id: string;
  /** ID del hilo de conversación al que pertenece. */
  threadId: string;
  /** Mensaje del usuario que desencadenó la trayectoria. */
  userMessage: string;
  /** Pasos del ciclo ReAct. */
  steps: TrajectoryStep[];
  /** Respuesta final producida. */
  finalAnswer?: string;
  /** Duración total en ms. */
  durationMs: number;
  /** Estado de la trayectoria. */
  status: "running" | "completed" | "failed" | "aborted";
  /** Número de tokens estimados (si disponible). */
  tokensUsed?: number;
  /** Provider LLM que procesó la trayectoria. */
  provider?: string;
  createdAt: string;
  updatedAt: string;
}
