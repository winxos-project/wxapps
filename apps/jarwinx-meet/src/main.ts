// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// jarwinx-meet — JarWinX Meet daemon
//
// Provides serverless P2P video/audio conferencing for WinX nodes.
// Uses LiveKit WebRTC stack (forked via repos/livekit when available,
// falls back to livekit-server-sdk for the signalling layer in dev).
//
// IPC: JSON-RPC 2.0 Unix socket at /run/winx/meet.sock
//
// Methods:
//   meet.create_room   { name }   → { room_id, token }
//   meet.join_room     { room_id, display_name } → { token, url }
//   meet.leave_room    { room_id } → {}
//   meet.list_rooms    —           → [{ room_id, participants }]
//
// Tier 3 — optional; does not block boot.

import { IpcServer } from "./ipc.js";
import { RoomManager } from "./room.js";

const IPC_SOCK = "/run/winx/meet.sock";

const rooms = new RoomManager();
const server = new IpcServer(IPC_SOCK, rooms);

console.log("[jarwinx-meet] starting (Tier 3 — P2P video conferencing)");
await server.run();
