// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Server } from "bun";
import type { RoomManager } from "./room.js";

interface RpcRequest {
  jsonrpc: "2.0";
  id: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface RpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

function ok(id: RpcRequest["id"], result: unknown): RpcResponse {
  return { jsonrpc: "2.0", id, result };
}
function err(id: RpcRequest["id"], code: number, message: string): RpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

/** JSON-RPC 2.0 server over a Unix domain socket (Bun native). */
export class IpcServer {
  constructor(
    private readonly sockPath: string,
    private readonly rooms: RoomManager,
  ) {}

  async run(): Promise<void> {
    // Remove stale socket
    try { await Bun.file(this.sockPath).exists() && await Bun.$`rm -f ${this.sockPath}`; } catch { /* ok */ }

    const rooms = this.rooms;
    const sock = this.sockPath;

    Bun.serve({
      unix: sock,
      fetch(req) {
        return new Response("jarwinx-meet IPC — use JSON-RPC over Unix socket", { status: 200 });
      },
      websocket: {
        message(ws, data) {
          const resp = IpcServer.handleRpc(String(data), rooms);
          ws.send(JSON.stringify(resp) + "\n");
        },
        open(_ws) {},
        close(_ws) {},
      },
    } as Parameters<typeof Bun.serve>[0]);

    console.log(`[jarwinx-meet] IPC: ${sock}`);

    // Keep the process alive
    await new Promise<void>(() => {});
  }

  static handleRpc(raw: string, rooms: RoomManager): RpcResponse {
    let req: RpcRequest;
    try {
      req = JSON.parse(raw) as RpcRequest;
    } catch {
      return err(null, -32700, "Parse error");
    }

    const p = req.params ?? {};
    try {
      switch (req.method) {
        case "meet.create_room": {
          const name = String(p["name"] ?? "");
          if (!name) return err(req.id, -32602, "missing param: name");
          return ok(req.id, rooms.createRoom(name));
        }
        case "meet.join_room": {
          const room_id = String(p["room_id"] ?? "");
          const display_name = String(p["display_name"] ?? "guest");
          if (!room_id) return err(req.id, -32602, "missing param: room_id");
          return ok(req.id, rooms.joinRoom(room_id, display_name));
        }
        case "meet.leave_room": {
          const room_id = String(p["room_id"] ?? "");
          if (!room_id) return err(req.id, -32602, "missing param: room_id");
          rooms.leaveRoom(room_id, String(p["display_name"] ?? ""));
          return ok(req.id, {});
        }
        case "meet.list_rooms":
          return ok(req.id, rooms.listRooms());
        default:
          return err(req.id, -32601, `method not found: ${req.method}`);
      }
    } catch (e) {
      return err(req.id, -32000, String(e));
    }
  }
}
