// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * SseTransport (M6.2) — JSON-RPC 2.0 con respuestas/notificaciones por SSE.
 *
 * Patrón MCP SSE: cliente→servidor vía HTTP POST; servidor→cliente vía un canal
 * Server-Sent Events. Las respuestas (con `id`) se correlacionan con las
 * peticiones pendientes; los mensajes sin `id` son notificaciones.
 *
 * Tanto el `EventSource` como el `fetch` se inyectan para testear sin red.
 */

import type {
  McpTransport,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  TransportKind,
} from "./Transport";
import { McpTransportError, isLocalHost } from "./Transport";
import type { FetchFn } from "./http";

/** Subset de EventSource necesario para el transporte. */
export interface EventSourceLike {
  onmessage: ((ev: { data: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  close(): void;
}

export type EventSourceFactory = (url: string) => EventSourceLike;

export interface SseTransportOptions {
  /** URL del canal SSE (servidor→cliente). */
  sseUrl: string;
  /** URL del POST de mensajes (cliente→servidor). */
  postUrl: string;
  eventSourceFactory: EventSourceFactory;
  fetchFn?: FetchFn;
  headers?: Record<string, string>;
  timeoutMs?: number;
  allowRemote?: boolean;
}

export class SseTransport implements McpTransport {
  readonly kind: TransportKind = "sse";
  private es?: EventSourceLike;
  private readonly opts: SseTransportOptions;
  private readonly fetchFn: FetchFn;
  private readonly pending = new Map<
    string | number,
    { resolve(r: JsonRpcResponse): void; reject(e: unknown): void; timer: ReturnType<typeof setTimeout> }
  >();
  private notifyListeners: Array<(n: JsonRpcNotification) => void> = [];

  constructor(opts: SseTransportOptions) {
    if (!opts.allowRemote && (!isLocalHost(opts.sseUrl) || !isLocalHost(opts.postUrl))) {
      throw new McpTransportError("endpoint SSE remoto bloqueado por privacidad", "sse");
    }
    this.opts = opts;
    const injected = opts.fetchFn;
    this.fetchFn = injected
      ? injected
      : (((url, init) => (globalThis.fetch as unknown as FetchFn)(url, init)) as FetchFn);
  }

  async start(): Promise<void> {
    const es = this.opts.eventSourceFactory(this.opts.sseUrl);
    this.es = es;
    es.onmessage = (ev) => this.handleData(ev.data);
  }

  private handleData(data: string): void {
    const trimmed = data.trim();
    if (!trimmed) return;
    let msg: JsonRpcResponse | JsonRpcNotification;
    try {
      msg = JSON.parse(trimmed) as JsonRpcResponse | JsonRpcNotification;
    } catch {
      return;
    }
    if ("id" in msg && msg.id !== undefined && msg.id !== null) {
      const resp = msg as JsonRpcResponse;
      const waiter = this.pending.get(resp.id);
      if (waiter) {
        clearTimeout(waiter.timer);
        this.pending.delete(resp.id);
        waiter.resolve(resp);
      }
    } else if ("method" in msg) {
      for (const l of this.notifyListeners) l(msg as JsonRpcNotification);
    }
  }

  async send(req: JsonRpcRequest): Promise<JsonRpcResponse> {
    if (!this.es) throw new McpTransportError("transport SSE no iniciado", "sse");
    const responsePromise = new Promise<JsonRpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(req.id);
        reject(new McpTransportError(`timeout esperando id=${req.id}`, "sse"));
      }, this.opts.timeoutMs ?? 30000);
      this.pending.set(req.id, { resolve, reject, timer });
    });
    await this.fetchFn(this.opts.postUrl, {
      method: "POST",
      headers: { "content-type": "application/json", ...this.opts.headers },
      body: JSON.stringify(req),
    });
    return responsePromise;
  }

  async notify(note: JsonRpcNotification): Promise<void> {
    await this.fetchFn(this.opts.postUrl, {
      method: "POST",
      headers: { "content-type": "application/json", ...this.opts.headers },
      body: JSON.stringify(note),
    });
  }

  onNotification(cb: (n: JsonRpcNotification) => void): void {
    this.notifyListeners.push(cb);
  }

  async close(): Promise<void> {
    this.es?.close();
    for (const [, p] of this.pending) clearTimeout(p.timer);
    this.pending.clear();
  }
}
