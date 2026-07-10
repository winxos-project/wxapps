// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * McpClient (M6.1) — Cliente MCP genérico sobre cualquier `McpTransport`.
 *
 * Implementa el handshake `initialize`, el descubrimiento de capacidades
 * (`tools/list`, `prompts/list`, `resources/list`) y la invocación
 * (`tools/call`). Convierte cada tool MCP externa en una `ToolDefinition` L2 que
 * el `ToolRegistry` del agente puede consumir igual que las tools L1 del kernel.
 *
 * Diferencial preservado (M6.6): el `McpGenerator` dinámico (L3) sigue siendo el
 * mecanismo para tools generadas por el agente; este cliente cubre MCP externos
 * declarados (L2).
 */

import type { McpTransport, JsonRpcResponse } from "./transports/Transport";
import { createIdGenerator, McpTransportError } from "./transports/Transport";
import type { ToolDefinition, ToolSchema, CLevel } from "../tools/Tool";

// ── Tipos del protocolo MCP ────────────────────────────────────────────────────

export interface McpToolInfo {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
}

export interface McpPromptInfo {
  name: string;
  description?: string;
  arguments?: Array<{ name: string; description?: string; required?: boolean }>;
}

export interface McpResourceInfo {
  uri: string;
  name?: string;
  mimeType?: string;
}

export interface McpServerCapabilities {
  tools?: Record<string, unknown>;
  prompts?: Record<string, unknown>;
  resources?: Record<string, unknown>;
  sampling?: Record<string, unknown>;
}

export interface McpInitializeResult {
  protocolVersion: string;
  serverInfo?: { name?: string; version?: string };
  capabilities?: McpServerCapabilities;
}

export const MCP_PROTOCOL_VERSION = "2024-11-05";

// ── Opciones ───────────────────────────────────────────────────────────────────

export interface McpClientOptions {
  /** Nombre del servidor (para prefijar ids de tools y mostrarlo en la UI). */
  serverName: string;
  /** Nivel de control por defecto de las tools de este servidor. Default "C2". */
  defaultCLevel?: CLevel;
  clientInfo?: { name: string; version: string };
}

// ── McpClient ──────────────────────────────────────────────────────────────────

export class McpClient {
  private readonly transport: McpTransport;
  private readonly nextId = createIdGenerator();
  private readonly opts: McpClientOptions;
  private capabilities: McpServerCapabilities = {};
  private initialized = false;

  constructor(transport: McpTransport, opts: McpClientOptions) {
    this.transport = transport;
    this.opts = opts;
  }

  /** Inicia el transporte y realiza el handshake `initialize`. */
  async connect(): Promise<McpInitializeResult> {
    await this.transport.start();
    const res = await this.request("initialize", {
      protocolVersion: MCP_PROTOCOL_VERSION,
      clientInfo: this.opts.clientInfo ?? { name: "intelligence", version: "0.1.0" },
      capabilities: {},
    });
    const result = res as McpInitializeResult;
    this.capabilities = result.capabilities ?? {};
    this.initialized = true;
    await this.transport.notify({ jsonrpc: "2.0", method: "notifications/initialized" });
    return result;
  }

  get serverCapabilities(): McpServerCapabilities {
    return this.capabilities;
  }

  /** Lista las tools del servidor. */
  async listTools(): Promise<McpToolInfo[]> {
    const res = (await this.request("tools/list", {})) as { tools?: McpToolInfo[] };
    return res.tools ?? [];
  }

  /** Lista los prompts del servidor (M6.7). */
  async listPrompts(): Promise<McpPromptInfo[]> {
    if (!this.capabilities.prompts) return [];
    const res = (await this.request("prompts/list", {})) as { prompts?: McpPromptInfo[] };
    return res.prompts ?? [];
  }

  /** Lista los resources del servidor (M6.7). */
  async listResources(): Promise<McpResourceInfo[]> {
    if (!this.capabilities.resources) return [];
    const res = (await this.request("resources/list", {})) as { resources?: McpResourceInfo[] };
    return res.resources ?? [];
  }

  /** Invoca una tool del servidor por nombre. */
  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    const res = (await this.request("tools/call", { name, arguments: args })) as {
      content?: unknown;
      isError?: boolean;
    };
    if (res.isError) {
      throw new McpTransportError(`tool MCP devolvió error: ${name}`, this.transport.kind, res.content);
    }
    return res.content ?? res;
  }

  /**
   * Convierte las tools del servidor en `ToolDefinition` L2 listas para el
   * `ToolRegistry`. El `id` se prefija con `<serverName>.` para evitar colisiones.
   */
  async toToolDefinitions(): Promise<ToolDefinition[]> {
    const tools = await this.listTools();
    return tools.map((t) => this.toToolDefinition(t));
  }

  private toToolDefinition(info: McpToolInfo): ToolDefinition {
    const schema: ToolSchema = {
      type: "object",
      properties: info.inputSchema?.properties
        ? Object.fromEntries(
            Object.entries(info.inputSchema.properties).map(([k, v]) => [
              k,
              { type: v.type ?? "string", description: v.description },
            ]),
          )
        : {},
      required: info.inputSchema?.required ?? [],
    };
    const cLevel = this.opts.defaultCLevel ?? "C2";
    return {
      id: `${this.opts.serverName}.${info.name}`,
      description: info.description ?? `Tool MCP ${info.name} de ${this.opts.serverName}`,
      trust: "L2",
      cLevel,
      // L2 externas: confirmación la primera vez (las que escriben/salen del sistema
      // se elevan a C3 en su config; aquí aplicamos política conservadora).
      requiresConfirmation: cLevel === "C3" ? "always" : "first_time",
      modes: ["agent", "task_agent"],
      schema,
      run: (args) => this.callTool(info.name, args),
    };
  }

  async close(): Promise<void> {
    await this.transport.close();
    this.initialized = false;
  }

  private async request(method: string, params: unknown): Promise<unknown> {
    const res: JsonRpcResponse = await this.transport.send({
      jsonrpc: "2.0",
      id: this.nextId(),
      method,
      params,
    });
    if (res.error) {
      throw new McpTransportError(
        `JSON-RPC error ${res.error.code}: ${res.error.message}`,
        this.transport.kind,
        res.error,
      );
    }
    return res.result;
  }
}
