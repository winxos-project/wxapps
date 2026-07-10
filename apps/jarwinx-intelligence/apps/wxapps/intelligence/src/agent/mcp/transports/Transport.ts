// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Capa de transporte MCP (M6.1) — JSON-RPC 2.0 sobre cuatro transportes.
 *
 * Define el contrato `McpTransport` común a stdio / SSE / HTTP / WebSocket y los
 * tipos JSON-RPC. Cada transporte concreto vive en su propio módulo y recibe sus
 * primitivas (spawn de proceso, fetch, EventSource, WebSocket) por **inyección de
 * dependencias**, de modo que la lógica es testeable sin binarios ni red real.
 *
 * Privacidad (ADR-0003): los transportes de red (SSE/HTTP/WS) solo se permiten
 * hacia `localhost`/`127.0.0.1` salvo que el servidor MCP esté declarado en el
 * `wxapp.toml` con destino explícito (validado en `McpConfigLoader`).
 */

// ── JSON-RPC 2.0 ───────────────────────────────────────────────────────────────

export type JsonRpcId = number | string;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params?: unknown;
}

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: unknown;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: JsonRpcError;
}

export type TransportKind = "stdio" | "sse" | "http" | "ws";

/** Error de transporte (conexión caída, timeout, JSON-RPC error). */
export class McpTransportError extends Error {
  constructor(
    message: string,
    public readonly kind: TransportKind,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "McpTransportError";
  }
}

// ── Contrato común ───────────────────────────────────────────────────────────

export interface McpTransport {
  readonly kind: TransportKind;
  /** Establece la conexión (spawn de proceso, apertura de socket, etc.). */
  start(): Promise<void>;
  /** Envía una petición y espera la respuesta correlacionada por `id`. */
  send(req: JsonRpcRequest): Promise<JsonRpcResponse>;
  /** Envía una notificación (sin respuesta). */
  notify(note: JsonRpcNotification): Promise<void>;
  /** Registra un consumidor de notificaciones servidor→cliente. */
  onNotification(cb: (note: JsonRpcNotification) => void): void;
  /** Cierra la conexión y libera recursos. */
  close(): Promise<void>;
}

// ── Utilidad: generador de ids monótono ────────────────────────────────────────

export function createIdGenerator(): () => number {
  let n = 0;
  return () => ++n;
}

/** Comprueba que un host es local (privacidad ADR-0003). */
export function isLocalHost(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "::1" ||
      u.hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

// ── MockTransport (tests) ──────────────────────────────────────────────────────

/**
 * Transporte simulado: resuelve respuestas predefinidas por método y permite
 * inyectar notificaciones servidor→cliente. Útil para probar `McpClient` sin red.
 */
export class MockTransport implements McpTransport {
  readonly kind: TransportKind = "http";
  private handlers = new Map<string, (params: unknown) => unknown>();
  private notifyListeners: Array<(n: JsonRpcNotification) => void> = [];
  public started = false;
  public closed = false;
  public readonly sent: JsonRpcRequest[] = [];
  public readonly notifications: JsonRpcNotification[] = [];

  /** Define la respuesta (o factoría de respuesta) para un método. */
  on(method: string, handler: (params: unknown) => unknown): this {
    this.handlers.set(method, handler);
    return this;
  }

  async start(): Promise<void> {
    this.started = true;
  }

  async send(req: JsonRpcRequest): Promise<JsonRpcResponse> {
    if (!this.started) throw new McpTransportError("transport no iniciado", this.kind);
    this.sent.push(req);
    const handler = this.handlers.get(req.method);
    if (!handler) {
      return {
        jsonrpc: "2.0",
        id: req.id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      };
    }
    try {
      const result = await handler(req.params);
      return { jsonrpc: "2.0", id: req.id, result };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id: req.id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  async notify(note: JsonRpcNotification): Promise<void> {
    this.notifications.push(note);
  }

  onNotification(cb: (n: JsonRpcNotification) => void): void {
    this.notifyListeners.push(cb);
  }

  /** Simula una notificación servidor→cliente (para tests). */
  emitServerNotification(note: JsonRpcNotification): void {
    for (const l of this.notifyListeners) l(note);
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}
