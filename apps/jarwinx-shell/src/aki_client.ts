// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * AkiClient — Unix-socket client for the WinX AI Kernel Interface (AKI).
 *
 * Speaks the MCP (Model Context Protocol) JSON-RPC 2.0 dialect defined in
 * kernel/aki/src/ipc/proto.rs.  All tool calls are dispatched through this
 * client; the kernel enforces capability-based ACLs before execution.
 *
 * Socket path: /run/winx/aki.sock (configurable via AKI_SOCKET env var).
 */

import * as net from "node:net";

export interface AkiOptions {
  socketPath: string;
}

export interface McpToolCall {
  tool: string;
  // Tool-specific parameters; validated by the kernel
  params: Record<string, unknown>;
}

export interface McpToolResult {
  tool: string;
  success: boolean;
  output: unknown;
  error?: string;
}

export class AkiClient {
  private readonly socketPath: string;
  private socket: net.Socket | null = null;
  private pending = new Map<
    number,
    { resolve: (v: McpToolResult) => void; reject: (e: Error) => void }
  >();
  private nextId = 1;
  private buf = "";

  constructor(opts: AkiOptions) {
    this.socketPath = opts.socketPath;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ path: this.socketPath }, () => {
        this.socket = sock;
        resolve();
      });
      sock.setEncoding("utf-8");
      sock.on("data", (chunk: string) => this._onData(chunk));
      sock.on("error", (err) => {
        if (!this.socket) reject(err);
        else this._rejectAll(err);
      });
      sock.on("close", () => this._rejectAll(new Error("AKI socket closed")));
    });
  }

  /** Invoke an AKI tool and await the result. */
  async callTool(call: McpToolCall): Promise<McpToolResult> {
    if (!this.socket) throw new Error("AkiClient: not connected");
    const id = this.nextId++;
    const msg = JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name: call.tool, arguments: call.params },
    });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket!.write(msg + "\n");
    });
  }

  private _onData(chunk: string): void {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) !== -1) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      try {
        const msg = JSON.parse(line) as {
          id: number;
          result?: unknown;
          error?: { message: string };
        };
        const p = this.pending.get(msg.id);
        if (!p) continue;
        this.pending.delete(msg.id);
        if (msg.error) {
          p.reject(new Error(msg.error.message));
        } else {
          p.resolve(msg.result as McpToolResult);
        }
      } catch {
        // Malformed message — skip
      }
    }
  }

  private _rejectAll(err: Error): void {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  disconnect(): void {
    this.socket?.destroy();
    this.socket = null;
  }
}
