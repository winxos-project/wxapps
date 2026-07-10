// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * `ProviderRegistry` — registro de providers LLM disponibles (M2.3).
 *
 * Centraliza la selección del provider activo según:
 *  - Variable de entorno `WINX_LLM_PROVIDER` (para tests y CI).
 *  - Ficheros YAML en `~/.config/intelligence/providers.d/` (descubrimiento L1).
 *  - Fallback en cascada: phi4-mini-es → JarWinXShell → JarWinXLlm → Mock.
 *
 * El registry es ligero: no carga modelos, solo crea instancias de `LlmClient`.
 * La comprobación de salud (`healthCheck`) es responsabilidad del llamador.
 *
 * Roles soportados:
 *   - `"chat"`       Conversación general (Phi-4-mini-es preferente).
 *   - `"tools"`      Ejecución de tools (requiere function_calling).
 *   - `"reasoning"`  Planificación larga (mayor contexto).
 *   - `"embeddings"` Vectorización (no LLM clásico; pendiente M4).
 *
 * Ref: ROADMAP-INTELLIGENCE.md M2.3 / M1.14
 */

import type { AkiBridge } from "@winx/aki";
import type { LlmClient } from "./LlmClient";
import { createLlmClient } from "./LlmClientFactory";
import { Phi4EsProvider } from "./Phi4EsProvider";

// ── Tipos ────────────────────────────────────────────────────────────────────

export type ProviderRole = "chat" | "tools" | "reasoning" | "embeddings";

export interface ProviderEntry {
  /** Identificador único del provider. */
  id: string;
  /** Roles para los que este provider es candidato. */
  roles: ProviderRole[];
  /** Prioridad (mayor = más preferido). */
  priority: number;
  /** Fábrica que crea el cliente LLM. */
  factory: () => LlmClient;
}

// ── Registro de providers por defecto ────────────────────────────────────────

/**
 * Construye la lista de providers por defecto según el entorno.
 * Los providers con mayor `priority` se prueban primero.
 */
function defaultEntries(aki?: AkiBridge): ProviderEntry[] {
  const env = (typeof process !== "undefined" ? process.env : {}) as Record<
    string,
    string | undefined
  >;

  const entries: ProviderEntry[] = [];

  // Phi-4-mini-es: preferente para chat y tools si el servidor está configurado.
  const phi4Url = env["WINX_PHI4_URL"];
  if (phi4Url) {
    entries.push({
      id: "phi4-mini-es",
      roles: ["chat", "tools", "reasoning"],
      priority: 100,
      factory: () => new Phi4EsProvider({ baseUrl: phi4Url }),
    });
  }

  // Proveedor genérico (JarWinX shell o HTTP según entorno).
  entries.push({
    id: "jarwinx",
    roles: ["chat", "tools", "reasoning"],
    priority: 50,
    factory: () => createLlmClient(aki),
  });

  return entries.sort((a, b) => b.priority - a.priority);
}

// ── ProviderRegistry ─────────────────────────────────────────────────────────

export class ProviderRegistry {
  private readonly entries: ProviderEntry[];
  /** Overrides por rol: `role → providerId`. */
  private readonly roleOverrides = new Map<ProviderRole, string>();

  constructor(entries?: ProviderEntry[], aki?: AkiBridge) {
    this.entries = entries ?? defaultEntries(aki);
  }

  /**
   * Registra o reemplaza un provider por su `id`.
   * Permite añadir providers descubiertos en runtime (YAML de `providers.d/`).
   */
  register(entry: ProviderEntry): void {
    const idx = this.entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) {
      this.entries[idx] = entry;
    } else {
      this.entries.push(entry);
      this.entries.sort((a, b) => b.priority - a.priority);
    }
  }

  /**
   * Fija un provider concreto para un rol, sobreescribiendo la selección por
   * prioridad. Útil para que el usuario elija el modelo en Settings > IA.
   */
  setRoleOverride(role: ProviderRole, providerId: string): void {
    this.roleOverrides.set(role, providerId);
  }

  /** Elimina el override de un rol (vuelve a selección por prioridad). */
  clearRoleOverride(role: ProviderRole): void {
    this.roleOverrides.delete(role);
  }

  /**
   * Devuelve el `LlmClient` más adecuado para el `role` indicado.
   * Si no hay ningún provider registrado para ese rol, lanza un error.
   */
  getForRole(role: ProviderRole): LlmClient {
    const overrideId = this.roleOverrides.get(role);
    if (overrideId) {
      const entry = this.entries.find((e) => e.id === overrideId);
      if (entry) return entry.factory();
    }

    const candidate = this.entries.find((e) => e.roles.includes(role));
    if (!candidate) {
      throw new Error(
        `ProviderRegistry: no hay provider registrado para el rol "${role}".`
      );
    }
    return candidate.factory();
  }

  /** Devuelve el provider de chat (alias conveniente). */
  getChatProvider(): LlmClient {
    return this.getForRole("chat");
  }

  /** Devuelve el provider para ejecución de tools. */
  getToolsProvider(): LlmClient {
    return this.getForRole("tools");
  }

  /** Lista los ids de todos los providers registrados. */
  listIds(): string[] {
    return this.entries.map((e) => e.id);
  }

  /** Devuelve true si el provider con `id` está registrado. */
  has(id: string): boolean {
    return this.entries.some((e) => e.id === id);
  }
}
