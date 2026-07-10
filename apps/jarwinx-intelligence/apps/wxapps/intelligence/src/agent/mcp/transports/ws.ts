// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * WsTransport (M6.4) — JSON-RPC 2.0 sobre WebSocket (modo web).
 *
 * Canal full-duplex: peticiones y respuestas viajan por el mismo socket. Las
 * respuestas se correlacionan por `id`; los mensajes sin `id` son notificaciones.
 * El `WebSocket` se inyecta vía factoría para testear sin red.
 */

import type {
  McpTransport,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  TransportKind,
} from "./Transport";
import { McpTransportError, isLocalHost } from "./Transport";

/** Subset de WebSocket necesario para el transporte. */
export interface WebSocketLike {
  onopen: (() => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface WsTransportOptions {
  url: string;
  webSocketFactory: WebSocketFactory;
  timeoutMs?: number;
  allowRemote?: boolean;
}

export class WsTransport implements McpTransport {
  readonly kind: TransportKind = "ws";
  private ws?: WebSocketLike;
  private readonly opts: WsTransportOptions;
  private readonly pending = new Map<
    string | number,
    { resolve(r: JsonRpcResponse): void; reject(e: unknown): void; timer: ReturnType<typeof setTimeout> }
  >();
  private notifyListeners: Array<(n: JsonRpcNotification) => void> = [];

  constructor(opts: WsTransportOptions) {
    if (!opts.allowRemote && !isLocalHost(opts.url.replace(/^ws/, "http"))) {
      throw new McpTransportError("endpoint WS remoto bloqueado por privacidad", "ws");
    }
    this.opts = opts;
  }

  async start(): Promise<void> {
    const ws = this.opts.webSocketFactory(this.opts.url);
    this.ws = ws;
    ws.onmessage = (ev) => this.handleData(ev.data);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new McpTransportError("timeout abriendo WS", "ws")),
        this.opts.timeoutMs ?? 30000,
      );
      ws.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      ws.onerror = (e) => {
        clearTimeout(timer);
        reject(new McpTransportError("error abriendo WS", "ws", e));
      };
    });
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
    if (!this.ws) throw new McpTransportError("transport WS no iniciado", "ws");
    const ws = this.ws;
    return new Promise<JsonRpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(req.id);
        reject(new McpTransportError(`timeout esperando id=${req.id}`, "ws"));
      }, this.opts.timeoutMs ?? 30000);
      this.pending.set(req.id, { resolve, reject, timer });
      ws.send(JSON.stringify(req));
    });
  }

  async notify(note: JsonRpcNotification): Promise<void> {
    if (!this.ws) throw new McpTransportError("transport WS no iniciado", "ws");
    this.ws.send(JSON.stringify(note));
  }

  onNotification(cb: (n: JsonRpcNotification) => void): void {
    this.notifyListeners.push(cb);
  }

  async close(): Promise<void> {
    this.ws?.close();
    for (const [, p] of this.pending) clearTimeout(p.timer);
    this.pending.clear();
  }
}
