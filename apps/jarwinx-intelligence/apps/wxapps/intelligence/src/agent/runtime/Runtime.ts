// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `Runtime` — gobernador de ejecución de herramientas del agente (M3.2).
 *
 * Es la capa que media entre el bucle de razonamiento (ReAct) y la ejecución
 * real de herramientas. Sus responsabilidades:
 *
 * 1. **Filtrado por modo** — expone solo las herramientas permitidas en el
 *    {@link AgentMode} activo (vía `ToolRegistry.forMode`).
 * 2. **Gate de confirmación** — antes de ejecutar una herramienta que lo
 *    requiera (`requiresConfirmation`), pide aprobación al humano mediante un
 *    callback inyectable; recuerda las aprobaciones de tipo `first_time`.
 * 3. **Kill-switch** — `pause()`/`resume()` detienen y reanudan la ejecución;
 *    en pausa toda invocación se rechaza.
 * 4. **Observabilidad** — emite eventos `tool_call_started` /
 *    `tool_call_finished` / `pause_required` al {@link AgentEventBus}.
 *
 * El bucle de texto ReAct (parseo de pensamientos/acciones) sigue viviendo en
 * `ReActLoop`; este `Runtime` es el ejecutor gobernado al que ese bucle delega
 * las invocaciones de herramientas, de forma incremental.
 *
 * Módulo puro: importa los tipos del subsistema de herramientas y las clases
 * locales `ToolRegistry`/`AgentEventBus`; sin imports de valor de `@winx/*`.
 */

import type { AgentEventBus } from "./EventBus";
import type { ToolRegistry } from "../tools/ToolRegistry";
import type { AuditLog } from "../stores/AuditLog";
import {
  needsConfirmation,
  type AgentMode,
  type ToolDefinition,
  type ToolTrust,
} from "../tools/Tool";

/** Resultado de solicitar confirmación al humano para una herramienta. */
export type ConfirmationDecision = "approved" | "rejected";

/**
 * Solicitud de confirmación que el `Runtime` envía al humano antes de ejecutar
 * una herramienta sensible.
 */
export interface ConfirmationRequest {
  callId: string;
  tool: ToolDefinition;
  args: Record<string, unknown>;
}

/** Callback que decide si una invocación de herramienta se aprueba. */
export type ConfirmationHandler = (
  request: ConfirmationRequest
) => Promise<ConfirmationDecision> | ConfirmationDecision;

/** Resultado de invocar una herramienta a través del runtime. */
export type ToolInvocationResult =
  | { ok: true; result: unknown }
  | { ok: false; error: string; rejected?: boolean };

/** Error lanzado cuando se invoca una herramienta no permitida en el modo. */
export class ToolNotAvailableError extends Error {
  constructor(
    public readonly tool: string,
    public readonly mode: AgentMode
  ) {
    super(`La herramienta "${tool}" no está disponible en el modo "${mode}"`);
    this.name = "ToolNotAvailableError";
  }
}

export interface RuntimeOptions {
  /** Modo operativo inicial. Por defecto `"agent"`. */
  mode?: AgentMode;
  /** Bus de eventos para observabilidad (opcional). */
  eventBus?: AgentEventBus;
  /**
   * Callback de confirmación humana. Si se omite, las herramientas que
   * requieran confirmación se rechazan automáticamente (modo seguro).
   */
  confirm?: ConfirmationHandler;
  /** Generador de identificadores de llamada (inyectable para tests). */
  callIdFactory?: () => string;
  /**
   * Log de auditoría BLAKE2s (M1.8). Si se proporciona, toda invocación L1
   * queda registrada en la cadena append-only. La ausencia del log no bloquea
   * la ejecución (degradación silenciosa).
   */
  auditLog?: AuditLog;
  /**
   * Identificador de conversación para las entradas de auditoría.
   * Por defecto `"default"`.
   */
  chatId?: string;
}

/**
 * Gobernador de ejecución. Una instancia por sesión/conversación.
 */
export class Runtime {
  private mode: AgentMode;
  private paused = false;
  private callSeq = 0;
  private readonly confirmedTools = new Set<string>();

  constructor(
    private readonly registry: ToolRegistry,
    private readonly opts: RuntimeOptions = {}
  ) {
    this.mode = opts.mode ?? "agent";
  }

  /** Modo operativo activo. */
  get currentMode(): AgentMode {
    return this.mode;
  }

  /** Cambia el modo operativo (cambia el conjunto de herramientas visibles). */
  setMode(mode: AgentMode): void {
    this.mode = mode;
  }

  /** Indica si el runtime está pausado (kill-switch activo). */
  get isPaused(): boolean {
    return this.paused;
  }

  /** Activa el kill-switch: toda invocación se rechazará hasta `resume()`. */
  pause(reason = "Pausado por el usuario"): void {
    if (this.paused) return;
    this.paused = true;
    this.opts.eventBus?.publish({ kind: "pause_required", payload: { reason } });
  }

  /** Desactiva el kill-switch. */
  resume(reason = "Reanudado por el usuario"): void {
    if (!this.paused) return;
    this.paused = false;
    this.opts.eventBus?.publish({ kind: "pause_cleared", payload: { reason } });
  }

  /** Herramientas disponibles en el modo activo. */
  availableTools(): ToolDefinition[] {
    return this.registry.forMode(this.mode);
  }

  /**
   * Invoca una herramienta de forma gobernada: valida disponibilidad en el
   * modo, aplica el gate de confirmación y el kill-switch, ejecuta y emite los
   * eventos de observabilidad. Nunca lanza por errores de la herramienta: los
   * devuelve en `ToolInvocationResult`.
   */
  async invokeTool(
    toolId: string,
    args: Record<string, unknown>
  ): Promise<ToolInvocationResult> {
    if (this.paused) {
      return { ok: false, error: "Runtime pausado (kill-switch activo)", rejected: true };
    }

    const tool = this.registry.get(toolId);
    if (!tool) {
      return { ok: false, error: `Herramienta desconocida: "${toolId}"` };
    }
    if (!tool.modes.includes(this.mode)) {
      return {
        ok: false,
        error: new ToolNotAvailableError(toolId, this.mode).message,
        rejected: true,
      };
    }

    const callId = this.nextCallId();

    // Gate de confirmación humana.
    if (needsConfirmation(tool, this.confirmedTools.has(tool.id))) {
      this.opts.eventBus?.publish({
        kind: "pause_required",
        payload: { reason: "Confirmación requerida", tool: tool.id },
      });
      const decision = this.opts.confirm
        ? await this.opts.confirm({ callId, tool, args })
        : "rejected";
      if (decision !== "approved") {
        return { ok: false, error: "Confirmación denegada por el usuario", rejected: true };
      }
      if (tool.requiresConfirmation === "first_time") {
        this.confirmedTools.add(tool.id);
      }
    }

    this.opts.eventBus?.publish({
      kind: "tool_call_started",
      payload: { callId, tool: tool.id, args },
    });

    try {
      const result = await tool.run(args);
      this.opts.eventBus?.publish({
        kind: "tool_call_finished",
        payload: { callId, tool: tool.id, ok: true, result },
      });
      // M1.8 — Auditoría de toda invocación L1 en la cadena BLAKE2s.
      if (this.opts.auditLog && tool.trust === "L1") {
        const trustMap: Record<ToolTrust, "L0" | "L1" | "L2" | "L3"> = {
          L1: "L1",
          L2: "L2",
          L3: "L3",
        };
        await this.opts.auditLog
          .append({
            chatId: this.opts.chatId ?? "default",
            tool: tool.id,
            trustLevel: trustMap[tool.trust],
            args,
            result,
          })
          .catch((err: unknown) =>
            console.warn("[Runtime] AuditLog.append failed (non-fatal):", err)
          );
      }
      return { ok: true, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.opts.eventBus?.publish({
        kind: "tool_call_finished",
        payload: { callId, tool: tool.id, ok: false, error: message },
      });
      // M1.9 — Registrar también los fallos L1 en auditoría para trazabilidad.
      if (this.opts.auditLog && tool.trust === "L1") {
        await this.opts.auditLog
          .append({
            chatId: this.opts.chatId ?? "default",
            tool: tool.id,
            trustLevel: "L1",
            args,
            result: { error: message },
          })
          .catch(() => undefined);
      }
      return { ok: false, error: message };
    }
  }

  private nextCallId(): string {
    return this.opts.callIdFactory ? this.opts.callIdFactory() : `call-${++this.callSeq}`;
  }
}
