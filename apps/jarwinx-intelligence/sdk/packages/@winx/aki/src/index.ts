// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Identificadores de todas las herramientas MCP disponibles en el AKI v1.
 *
 * Nombres alineados con el catálogo AKI canónico de WinX (kernel/aki/src/broker.rs):
 * `fs.read`, `fs.write`, `fs.list`, `process.list`, `process.kill`,
 * `pkg.list`, `pkg.install`, `pkg.remove`.
 *
 * Las siguientes tools NO existen aún en el catálogo AKI v1 canónico y son
 * app-level (resueltas por el mock / pendientes de añadir al broker con
 * aprobación humana — ABI freeze v1.0): `fs.delete_file`, `fs.move_file`,
 * `settings.read`, `settings.write`, `notifications.send`, `clipboard.read`,
 * `clipboard.write`.
 */
export type AkiToolId =
  // --- Canónicas (kernel AKI v1) ---
  | "fs.read"
  | "fs.write"
  | "fs.list"
  | "fs.stat"
  | "fs.watch_directory"
  | "fs.watch_read"
  | "process.list"
  | "process.kill"
  | "pkg.list"
  | "pkg.install"
  | "pkg.remove"
  // --- App-level (fuera del catálogo AKI v1 canónico) ---
  | "fs.delete_file"
  | "fs.move_file"
  | "settings.read"
  | "settings.write"
  | "notifications.send"
  | "clipboard.read"
  | "clipboard.write"
  // --- Inter-tier bridge (kernel AKI v1.2, ADR-0057) ---
  // Puente L1 a daemons Tier-3 (p.ej. jarwinx-shell) sobre socket allowlisted.
  | "ipc.connect"
  // AIML pre-LLM routing (M1/AIML, ADR-0057, C0 — solo lectura)
  | "jarwinx.aiml_match"
  // Herramientas generadas dinámicamente por el agente tienen prefijo "dynamic."
  | `dynamic.${string}`;

/** Esquema JSON simplificado para describir argumentos de una tool. */
export interface JsonSchema {
  type: "object";
  properties: Record<string, { type: string; description?: string }>;
  required?: string[];
}

/** Metadatos de una herramienta MCP registrada. */
export interface AkiToolMeta {
  id: AkiToolId;
  description: string;
  schema: JsonSchema;
  /** Si true, la tool fue generada dinámicamente por el agente. */
  dynamic: boolean;
}

/** Resultado genérico de invocar una tool. */
export type AkiResult = Record<string, unknown>;

/** Evento emitido por tools de tipo stream (e.g. fs.watch_directory). */
export interface AkiStreamEvent {
  type: string;
  payload: Record<string, unknown>;
}

/** Interfaz principal del cliente AKI. */
export interface AkiBridge {
  /**
   * Invoca una herramienta MCP y devuelve su resultado.
   * Lanza `AkiPermissionError` si la tool no está en la whitelist.
   */
  invoke(tool: AkiToolId, args: Record<string, unknown>): Promise<AkiResult>;

  /**
   * Devuelve un async iterable de eventos para tools que emiten streams.
   */
  stream(tool: AkiToolId, args: Record<string, unknown>): AsyncIterable<AkiStreamEvent>;

  /** Lista todas las tools disponibles para esta app según el manifest. */
  listTools(): Promise<AkiToolMeta[]>;

  /** Cierra la conexión con el backend AKI. */
  disconnect(): void;
}

/** Error lanzado cuando la app intenta invocar una tool sin permiso. */
export class AkiPermissionError extends Error {
  constructor(
    public readonly tool: AkiToolId,
    message?: string
  ) {
    super(message ?? `Permiso denegado para la tool "${tool}"`);
    this.name = "AkiPermissionError";
  }
}

export { createAkiBridge } from "./mock";
export type { Aki } from "./mock";
