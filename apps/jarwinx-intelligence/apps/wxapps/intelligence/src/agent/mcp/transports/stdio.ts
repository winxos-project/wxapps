// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * StdioTransport (M6.1) — JSON-RPC 2.0 sobre stdin/stdout de un subproceso.
 *
 * El servidor MCP se lanza vía L1 `process.start` (o un spawner inyectado). Los
 * mensajes son JSON delimitados por salto de línea (newline-delimited JSON). El
 * spawner se inyecta para testear sin lanzar procesos reales.
 */

import type {
  McpTransport,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  TransportKind,
} from "./Transport";
import { McpTransportError } from "./Transport";

/** Proceso hijo mínimo necesario para el transporte (subset de Bun/Node). */
export interface ChildLike {
  /** Escribe una línea en el stdin del proceso. */
  writeLine(line: string): void;
  /** Registra un consumidor de líneas del stdout. */
  onLine(cb: (line: string) => void): void;
  /** Registra el cierre del proceso. */
  onExit(cb: (code: number | null) => void): void;
  kill(): void;
}

export interface StdioSpawnOptions {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export type SpawnFn = (opts: StdioSpawnOptions) => ChildLike;

export interface StdioTransportOptions {
  command: string;
  args?: string[];
  env?: Record<string, string>;
  spawnFn: SpawnFn;
  /** Timeout por petición en ms. Default 30000. */
  timeoutMs?: number;
}

export class StdioTransport implements McpTransport {
  readonly kind: TransportKind = "stdio";
  private child?: ChildLike;
  private readonly opts: StdioTransportOptions;
  private readonly pending = new Map<
    string | number,
    { resolve(r: JsonRpcResponse): void; reject(e: unknown): void; timer: ReturnType<typeof setTimeout> }
  >();
  private notifyListeners: Array<(n: JsonRpcNotification) => void> = [];
  private exited = false;

  constructor(opts: StdioTransportOptions) {
    this.opts = opts;
  }

  async start(): Promise<void> {
    const child = this.opts.spawnFn({
      command: this.opts.command,
      args: this.opts.args ?? [],
      env: this.opts.env ?? {},
    });
    this.child = child;
    child.onLine((line) => this.handleLine(line));
    child.onExit((code) => {
      this.exited = true;
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new McpTransportError(`proceso terminó (code=${code})`, "stdio"));
      }
      this.pending.clear();
    });
  }

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg: JsonRpcResponse | JsonRpcNotification;
    try {
      msg = JSON.parse(trimmed) as JsonRpcResponse | JsonRpcNotification;
    } catch {
      return; // línea no-JSON (logs del servidor) — ignorar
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
    if (!this.child || this.exited) {
      throw new McpTransportError("transport no iniciado o proceso muerto", "stdio");
    }
    const child = this.child;
    return new Promise<JsonRpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(req.id);
        reject(new McpTransportError(`timeout esperando id=${req.id}`, "stdio"));
      }, this.opts.timeoutMs ?? 30000);
      this.pending.set(req.id, { resolve, reject, timer });
      child.writeLine(JSON.stringify(req));
    });
  }

  async notify(note: JsonRpcNotification): Promise<void> {
    if (!this.child) throw new McpTransportError("transport no iniciado", "stdio");
    this.child.writeLine(JSON.stringify(note));
  }

  onNotification(cb: (n: JsonRpcNotification) => void): void {
    this.notifyListeners.push(cb);
  }

  async close(): Promise<void> {
    this.child?.kill();
    for (const [, p] of this.pending) clearTimeout(p.timer);
    this.pending.clear();
  }
}
