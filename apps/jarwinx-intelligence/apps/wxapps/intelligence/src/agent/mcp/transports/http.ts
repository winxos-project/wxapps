// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * HttpTransport (M6.3) — JSON-RPC 2.0 sobre HTTP POST.
 *
 * Cada `send()` realiza un POST al endpoint con el cuerpo JSON-RPC y devuelve la
 * respuesta. Transporte sin estado: no soporta notificaciones servidor→cliente
 * (para eso usar SSE o WS). El `fetch` se inyecta para poder testear sin red.
 */

import type {
  McpTransport,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  TransportKind,
} from "./Transport";
import { McpTransportError, isLocalHost } from "./Transport";

export type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;

export interface HttpTransportOptions {
  endpoint: string;
  fetchFn?: FetchFn;
  headers?: Record<string, string>;
  /** Permite destinos no-locales (por defecto solo localhost — ADR-0003). */
  allowRemote?: boolean;
}

export class HttpTransport implements McpTransport {
  readonly kind: TransportKind = "http";
  private readonly endpoint: string;
  private readonly fetchFn: FetchFn;
  private readonly headers: Record<string, string>;

  constructor(opts: HttpTransportOptions) {
    if (!opts.allowRemote && !isLocalHost(opts.endpoint)) {
      throw new McpTransportError(
        `endpoint remoto bloqueado por privacidad: ${opts.endpoint}`,
        "http",
      );
    }
    this.endpoint = opts.endpoint;
    this.headers = { "content-type": "application/json", ...opts.headers };
    const injected = opts.fetchFn;
    if (injected) {
      this.fetchFn = injected;
    } else {
      this.fetchFn = ((url, init) =>
        (globalThis.fetch as unknown as FetchFn)(url, init)) as FetchFn;
    }
  }

  async start(): Promise<void> {
    /* HTTP es sin estado: no hay conexión persistente que abrir. */
  }

  async send(req: JsonRpcRequest): Promise<JsonRpcResponse> {
    let res: Awaited<ReturnType<FetchFn>>;
    try {
      res = await this.fetchFn(this.endpoint, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(req),
      });
    } catch (err) {
      throw new McpTransportError("fallo de red en POST", "http", err);
    }
    if (!res.ok) {
      throw new McpTransportError(`HTTP ${res.status}`, "http");
    }
    return (await res.json()) as JsonRpcResponse;
  }

  async notify(note: JsonRpcNotification): Promise<void> {
    await this.fetchFn(this.endpoint, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(note),
    });
  }

  onNotification(): void {
    /* HTTP no entrega notificaciones servidor→cliente. */
  }

  async close(): Promise<void> {
    /* nada que cerrar. */
  }
}
