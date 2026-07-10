// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiToolMeta } from "@winx/aki";
import type { GeneratedTool } from "./McpGenerator";
import type { DynamicAkiBridge } from "../bridge/DynamicAkiBridge";
import { WorkerSandbox } from "./WorkerSandbox";

// ── Tipos públicos ────────────────────────────────────────────────────────────

export interface RegistryEntry {
  id: string;
  status: "pending_approval" | "active" | "deprecated";
  description: string;
  sourceCode: string;
  generatedAt: Date;
  activatedAt?: Date;
  /** Metadatos del sandbox una vez aprobada. */
  meta?: AkiToolMeta;
}

// ── McpRegistry ───────────────────────────────────────────────────────────────

/**
 * Gestiona el ciclo de vida de las herramientas MCP generadas dinámicamente.
 *
 * Ciclo de vida:
 *   [propose] → pending_approval
 *   [approve] → valida en WorkerSandbox → registra en DynamicAkiBridge → active
 *   [deprecate] → elimina del DynamicAkiBridge → deprecated
 *
 * La aprobación es siempre explícita (llamada desde la UI por el usuario).
 * Ningún código de agente puede auto-aprobarse.
 */
export class McpRegistry {
  private readonly entries: Map<string, RegistryEntry> = new Map();
  private readonly sandbox = new WorkerSandbox();

  constructor(private readonly bridge: DynamicAkiBridge) {}

  // ── API pública ────────────────────────────────────────────────────────────

  /**
   * Registra una tool generada como pendiente de aprobación.
   * No activa ningún código; solo almacena los metadatos y el código fuente.
   * Devuelve el id de la entry.
   */
  propose(generated: GeneratedTool): string {
    const { id, description } = generated.schema;

    // Si ya existía una pendiente con el mismo id, la sobreescribimos
    this.entries.set(id, {
      id,
      status: "pending_approval",
      description,
      sourceCode: generated.sourceCode,
      generatedAt: generated.generatedAt,
    });

    return id;
  }

  /**
   * Aprueba una tool pendiente:
   * 1. Valida el código en el WorkerSandbox.
   * 2. Registra el handler en DynamicAkiBridge.
   * 3. Marca la entry como `active`.
   *
   * Lanza si la tool no está en pending_approval o si el sandbox falla.
   */
  async approve(id: string): Promise<{ meta: AkiToolMeta }> {
    const entry = this.entries.get(id);
    if (!entry) {
      throw new Error(`McpRegistry: tool '${id}' no encontrada en el registro.`);
    }
    if (entry.status !== "pending_approval") {
      throw new Error(
        `McpRegistry: tool '${id}' no está pendiente de aprobación (estado: ${entry.status}).`
      );
    }

    // Reconstruir el GeneratedTool para pasar al sandbox
    const generated: GeneratedTool = {
      schema: {
        id,
        description: entry.description,
        parameters: {},
        logicDescription: "",
      },
      sourceCode: entry.sourceCode,
      generatedAt: entry.generatedAt,
    };

    const result = await this.sandbox.validate(generated);
    if (!result.success || result.tools.length === 0) {
      throw new Error(
        `McpRegistry: sandbox rechazó '${id}': ${result.error ?? "sin tools exportadas"}`
      );
    }

    const sandboxed = result.tools[0];
    if (!sandboxed) {
      throw new Error(`McpRegistry: sandbox no devolvió ninguna tool para '${id}'`);
    }
    // Crear un handler persistente (no efímero por invocación)
    const handler = this.sandbox.createHandler(generated, id);

    this.bridge.registerDynamic(sandboxed.meta, handler);

    entry.status = "active";
    entry.activatedAt = new Date();
    entry.meta = sandboxed.meta;

    return { meta: sandboxed.meta };
  }

  /**
   * Desactiva una tool (tanto pendiente como activa).
   * Si estaba activa, la elimina del DynamicAkiBridge.
   */
  deprecate(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return; // idempotente

    if (entry.status === "active") {
      this.bridge.unregisterDynamic(id);
    }
    entry.status = "deprecated";
  }

  // ── Consultas ──────────────────────────────────────────────────────────────

  listActive(): RegistryEntry[] {
    return Array.from(this.entries.values()).filter((e) => e.status === "active");
  }

  listPendingApproval(): RegistryEntry[] {
    return Array.from(this.entries.values()).filter(
      (e) => e.status === "pending_approval"
    );
  }

  get(id: string): RegistryEntry | undefined {
    return this.entries.get(id);
  }
}
