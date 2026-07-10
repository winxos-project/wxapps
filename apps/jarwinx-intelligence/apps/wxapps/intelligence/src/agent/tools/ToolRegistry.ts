// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `ToolRegistry` — registro unificado de herramientas del agente (M1.1 / M3.3).
 *
 * Reúne en un único índice las herramientas de los tres niveles de confianza
 * (L1 AKI, L2 MCP externo, L3 MCP dinámico) y permite consultarlas filtradas
 * por modo operativo del agente mediante {@link ToolRegistry.forMode}.
 *
 * Módulo puro: no importa valores de `@winx/*`, testeable sin `node_modules`.
 */

import {
  isToolAvailableInMode,
  type AgentMode,
  type ToolDefinition,
  type ToolTrust,
} from "./Tool";

/** Error lanzado al registrar una herramienta con un `id` ya existente. */
export class DuplicateToolError extends Error {
  constructor(public readonly id: string) {
    super(`Ya existe una herramienta registrada con id "${id}"`);
    this.name = "DuplicateToolError";
  }
}

type ToolsChangedListener = () => void;

/**
 * Registro mutable de herramientas. Indexa por `id` y conserva el orden de
 * inserción para que los listados sean deterministas.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();
  private readonly listeners = new Set<ToolsChangedListener>();

  /** Subscribe to tool-set mutations. Returns an unsubscribe function. */
  onChange(listener: ToolsChangedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  /**
   * Registra una herramienta. Lanza {@link DuplicateToolError} si el `id` ya
   * existe (usar {@link ToolRegistry.upsert} para reemplazar).
   */
  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.id)) throw new DuplicateToolError(tool.id);
    this.tools.set(tool.id, tool);
    this.emit();
  }

  /** Registra o reemplaza una herramienta por su `id`. */
  upsert(tool: ToolDefinition): void {
    this.tools.set(tool.id, tool);
    this.emit();
  }

  /** Registra varias herramientas (reemplaza las que ya existan). */
  upsertAll(tools: Iterable<ToolDefinition>): void {
    for (const tool of tools) this.tools.set(tool.id, tool);
    this.emit();
  }

  /** Elimina una herramienta por `id`. Devuelve `true` si existía. */
  unregister(id: string): boolean {
    const removed = this.tools.delete(id);
    if (removed) this.emit();
    return removed;
  }

  /** Indica si hay una herramienta registrada con ese `id`. */
  has(id: string): boolean {
    return this.tools.has(id);
  }

  /** Devuelve la herramienta con ese `id`, o `undefined`. */
  get(id: string): ToolDefinition | undefined {
    return this.tools.get(id);
  }

  /** Número de herramientas registradas. */
  get size(): number {
    return this.tools.size;
  }

  /** Lista todas las herramientas, en orden de inserción. */
  list(): ToolDefinition[] {
    return [...this.tools.values()];
  }

  /** Lista las herramientas disponibles en el modo indicado. */
  forMode(mode: AgentMode): ToolDefinition[] {
    return this.list().filter((tool) => isToolAvailableInMode(tool, mode));
  }

  /** Lista las herramientas de un nivel de confianza dado. */
  byTrust(trust: ToolTrust): ToolDefinition[] {
    return this.list().filter((tool) => tool.trust === trust);
  }

  /** Elimina todas las herramientas de un nivel de confianza (p. ej. L3). */
  clearTrust(trust: ToolTrust): number {
    let removed = 0;
    for (const [id, tool] of this.tools) {
      if (tool.trust === trust) {
        this.tools.delete(id);
        removed++;
      }
    }
    if (removed > 0) this.emit();
    return removed;
  }

  /** Vacía el registro por completo. */
  clear(): void {
    this.tools.clear();
    this.emit();
  }
}
