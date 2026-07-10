// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * McpConfigLoader (M6.5) — Carga y valida configuraciones de MCP empresariales.
 *
 * Los servidores MCP se declaran en `~/.config/intelligence/mcp.d/business-*.yaml`
 * y se validan contra el esquema unificado `mcp_unified_schema`. No usamos `zod`
 * (dependencia externa) — un validador puro mínimo cubre el contrato y mantiene el
 * módulo testeable sin `node_modules`.
 */

import type { TransportConfig } from "./transports";
import { isLocalHost } from "./transports/Transport";

export interface McpServerConfig {
  /** Identificador único del servidor (prefijo de tools). */
  name: string;
  /** Transporte y sus parámetros. */
  transport: "stdio" | "sse" | "http" | "ws";
  /** Comando (stdio) o endpoint (sse/http/ws). */
  command?: string;
  args?: string[];
  endpoint?: string;
  sseUrl?: string;
  postUrl?: string;
  /** Nivel de control por defecto de las tools del servidor. */
  cLevel?: "C0" | "C1" | "C2" | "C3";
  /** Permitir destino no-local (debe declararse explícitamente). */
  allowRemote?: boolean;
  /** Variables de entorno para el subproceso (stdio). */
  env?: Record<string, string>;
  enabled?: boolean;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

const VALID_TRANSPORTS = ["stdio", "sse", "http", "ws"] as const;
const VALID_CLEVELS = ["C0", "C1", "C2", "C3"] as const;

/** Valida una configuración de servidor MCP contra el esquema unificado. */
export function validateMcpServerConfig(raw: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  const c = raw as Record<string, unknown>;

  if (typeof c?.["name"] !== "string" || (c["name"] as string).length === 0) {
    issues.push({ field: "name", message: "requerido (string no vacío)" });
  }
  const transport = c?.["transport"];
  if (typeof transport !== "string" || !VALID_TRANSPORTS.includes(transport as never)) {
    issues.push({
      field: "transport",
      message: `requerido, uno de: ${VALID_TRANSPORTS.join(", ")}`,
    });
  } else {
    switch (transport) {
      case "stdio":
        if (typeof c["command"] !== "string") {
          issues.push({ field: "command", message: "requerido para transporte stdio" });
        }
        break;
      case "http":
        if (typeof c["endpoint"] !== "string") {
          issues.push({ field: "endpoint", message: "requerido para transporte http" });
        } else if (!c["allowRemote"] && !isLocalHost(c["endpoint"] as string)) {
          issues.push({ field: "endpoint", message: "remoto requiere allowRemote: true (ADR-0003)" });
        }
        break;
      case "ws":
        if (typeof c["endpoint"] !== "string") {
          issues.push({ field: "endpoint", message: "requerido para transporte ws" });
        }
        break;
      case "sse":
        if (typeof c["sseUrl"] !== "string" || typeof c["postUrl"] !== "string") {
          issues.push({ field: "sseUrl/postUrl", message: "ambos requeridos para transporte sse" });
        }
        break;
    }
  }
  if (c?.["cLevel"] !== undefined && !VALID_CLEVELS.includes(c["cLevel"] as never)) {
    issues.push({ field: "cLevel", message: `uno de: ${VALID_CLEVELS.join(", ")}` });
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Parser YAML mínimo para los campos planos de la config (clave: valor, listas
 * `- item`). Suficiente para los `business-*.yaml`; no soporta YAML anidado
 * complejo. En producción nativa se delega a un parser completo si está presente.
 */
export function parseSimpleYaml(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const lines = text.split("\n");
  let currentListKey: string | null = null;
  let currentList: string[] = [];

  const flushList = () => {
    if (currentListKey) {
      out[currentListKey] = currentList;
      currentListKey = null;
      currentList = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trimEnd();
    if (!line.trim()) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentListKey) {
      currentList.push(stripQuotes((listMatch[1] ?? "").trim()));
      continue;
    }
    flushList();
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1] ?? "";
    const value = (kv[2] ?? "").trim();
    if (value === "") {
      currentListKey = key;
      currentList = [];
    } else {
      out[key] = coerce(stripQuotes(value));
    }
  }
  flushList();
  return out;
}

function stripQuotes(v: string): string {
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

function coerce(v: string): unknown {
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+$/.test(v)) return Number(v);
  return v;
}

/** Convierte una config validada en el `TransportConfig` de la factoría. */
export function toTransportConfig(
  cfg: McpServerConfig,
  deps: Partial<TransportConfig> = {},
): TransportConfig {
  switch (cfg.transport) {
    case "stdio":
      return {
        kind: "stdio",
        command: cfg.command ?? "",
        args: cfg.args,
        env: cfg.env,
        // El spawnFn real lo inyecta el host (L1 process.start).
        spawnFn: (deps as { spawnFn?: never }).spawnFn ?? (((): never => {
          throw new Error("spawnFn requerido para stdio (inyectar L1 process.start)");
        }) as never),
      };
    case "http":
      return { kind: "http", endpoint: cfg.endpoint ?? "", allowRemote: cfg.allowRemote };
    case "ws":
      return {
        kind: "ws",
        url: cfg.endpoint ?? "",
        allowRemote: cfg.allowRemote,
        webSocketFactory: (deps as { webSocketFactory?: never }).webSocketFactory ?? (((): never => {
          throw new Error("webSocketFactory requerido para ws");
        }) as never),
      };
    case "sse":
      return {
        kind: "sse",
        sseUrl: cfg.sseUrl ?? "",
        postUrl: cfg.postUrl ?? "",
        allowRemote: cfg.allowRemote,
        eventSourceFactory: (deps as { eventSourceFactory?: never }).eventSourceFactory ?? (((): never => {
          throw new Error("eventSourceFactory requerido para sse");
        }) as never),
      };
  }
}
