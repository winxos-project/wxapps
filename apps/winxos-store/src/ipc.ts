// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * IpcServer — JSON-RPC 2.0 over a Unix domain socket using Bun.serve().
 *
 * Supported methods (dispatched to StoreClient):
 *   store.list           () → PackageEntry[]
 *   store.install_local  (path: string) → string
 *   store.remove         (name: string) → string
 *   store.search         (query: string) → PackageEntry[]
 *   store.info           () → StoreInfo (Phase 10 stub)
 */

import type { StoreClient } from "./store.ts";
import { unlinkSync, existsSync } from "fs";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number | string | null;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number | string | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export class IpcServer {
  private server: ReturnType<typeof Bun.serve> | null = null;

  constructor(
    private readonly socketPath: string,
    private readonly store: StoreClient,
  ) {}

  async serve(): Promise<void> {
    // Remove stale socket file if present.
    if (existsSync(this.socketPath)) {
      unlinkSync(this.socketPath);
    }

    const store = this.store;
    const socketPath = this.socketPath;

    this.server = Bun.serve({
      unix: socketPath,
      fetch(req: Request): Promise<Response> {
        return IpcServer.handleRequest(req, store);
      },
    });

    // Keep the process alive.
    await new Promise<void>(() => {});
  }

  close(): void {
    this.server?.stop(true);
    if (existsSync(this.socketPath)) {
      unlinkSync(this.socketPath);
    }
  }

  private static async handleRequest(req: Request, store: StoreClient): Promise<Response> {
    // Only POST to "/" is valid.
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Use POST" } }),
        { status: 405, headers: { "Content-Type": "application/json" } },
      );
    }

    // El handler fetch de Bun admite Promise<Response>; leemos el cuerpo (pequeño)
    // de forma asíncrona y devolvemos un Response con el string ya resuelto.
    const text = await req.text();
    const response = IpcServer.dispatch(text, store);
    return new Response(JSON.stringify(response), {
      headers: { "Content-Type": "application/json" },
    });
  }

  private static dispatch(body: string, store: StoreClient): JsonRpcResponse {
    let req: JsonRpcRequest;
    try {
      req = JSON.parse(body) as JsonRpcRequest;
    } catch {
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
    }

    const id = req.id ?? null;

    switch (req.method) {
      case "store.list": {
        const r = store.list();
        return r.error
          ? { jsonrpc: "2.0", id, error: r.error }
          : { jsonrpc: "2.0", id, result: r.result };
      }
      case "store.install_local": {
        const params = req.params as { path: string } | undefined;
        if (!params?.path) {
          return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing param: path" } };
        }
        const r = store.installLocal(params.path);
        return r.error
          ? { jsonrpc: "2.0", id, error: r.error }
          : { jsonrpc: "2.0", id, result: r.result };
      }
      case "store.remove": {
        const params = req.params as { name: string } | undefined;
        if (!params?.name) {
          return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing param: name" } };
        }
        const r = store.remove(params.name);
        return r.error
          ? { jsonrpc: "2.0", id, error: r.error }
          : { jsonrpc: "2.0", id, result: r.result };
      }
      case "store.search": {
        const params = req.params as { query: string } | undefined;
        if (!params?.query) {
          return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing param: query" } };
        }
        const r = store.search(params.query);
        return r.error
          ? { jsonrpc: "2.0", id, error: r.error }
          : { jsonrpc: "2.0", id, result: r.result };
      }
      case "store.info":
        return { jsonrpc: "2.0", id, error: store.storeInfo().error! };
      default:
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${req.method}` } };
    }
  }
}
