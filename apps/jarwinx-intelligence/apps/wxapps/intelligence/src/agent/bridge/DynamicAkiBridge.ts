// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiBridge, AkiToolId, AkiToolMeta, AkiResult, AkiStreamEvent } from "@winx/aki";
import { AkiPermissionError } from "@winx/aki";
import type { DynamicHandler } from "../mcp/WorkerSandbox";

// ── DynamicAkiBridge ──────────────────────────────────────────────────────────

/**
 * Envuelve un AkiBridge base y añade soporte para herramientas MCP registradas
 * dinámicamente por el agente en tiempo de ejecución.
 *
 * Las tools dinámicas tienen prefijo "dynamic." y corren como handlers in-process
 * (no pasan por la whitelist del jarwinx-serverd). El bridge base sigue gestionando
 * todas las tools estáticas del sistema (fs.*, notifications.*, etc.).
 */
export class DynamicAkiBridge implements AkiBridge {
  private readonly dynamicTools: Map<string, { meta: AkiToolMeta; handler: DynamicHandler }> =
    new Map();

  constructor(private readonly base: AkiBridge) {}

  // ── AkiBridge interface ────────────────────────────────────────────────────

  async listTools(): Promise<AkiToolMeta[]> {
    const baseTools = await this.base.listTools();
    const dynamicMetas = Array.from(this.dynamicTools.values()).map((e) => e.meta);
    return [...baseTools, ...dynamicMetas];
  }

  async invoke(toolId: AkiToolId, args: Record<string, unknown>): Promise<AkiResult> {
    const id = toolId as string;

    if (id.startsWith("dynamic.")) {
      const entry = this.dynamicTools.get(id);
      if (!entry) {
        throw new AkiPermissionError(
          toolId,
          `Tool dinámica '${id}' no registrada. Debe aprobarse antes de ejecutarse.`
        );
      }
      const result = await entry.handler(args);
      return result as AkiResult;
    }

    return this.base.invoke(toolId, args);
  }

  // biome-ignore lint/suspicious/useAwait: delegating
  async *stream(toolId: AkiToolId, args: Record<string, unknown>): AsyncIterable<AkiStreamEvent> {
    // Las tools dinámicas no soportan streaming en v1.
    if ((toolId as string).startsWith("dynamic.")) {
      throw new Error(`La tool dinámica '${toolId}' no soporta streaming.`);
    }
    yield* this.base.stream(toolId, args);
  }

  disconnect(): void {
    this.base.disconnect();
  }

  // ── Gestión de tools dinámicas ─────────────────────────────────────────────

  /** Registra una tool dinámica ya aprobada y validada en el sandbox. */
  registerDynamic(meta: AkiToolMeta, handler: DynamicHandler): void {
    this.dynamicTools.set(meta.id as string, { meta, handler });
  }

  /** Elimina una tool dinámica del registro activo. */
  unregisterDynamic(toolId: string): void {
    this.dynamicTools.delete(toolId);
  }

  /** Devuelve true si la tool dinámica está activa. */
  hasDynamic(toolId: string): boolean {
    return this.dynamicTools.has(toolId);
  }

  /** Lista las tools dinámicas activas. */
  listDynamic(): AkiToolMeta[] {
    return Array.from(this.dynamicTools.values()).map((e) => e.meta);
  }
}
