// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { RoomManager } from "../src/room.ts";

// Inject a fixed host IP so the signalling URL is deterministic.
const mgr = (): RoomManager => new RoomManager("10.0.0.1");

describe("RoomManager", () => {
  test("createRoom registers the room and issues a verifiable host token", () => {
    const m = mgr();
    const { room_id, token, url } = m.createRoom("Standup");
    expect(room_id).toBeTruthy();
    expect(url.startsWith("ws://10.0.0.1:")).toBe(true);

    const claims = m.verifyToken(token);
    expect(claims).not.toBeNull();
    expect(claims?.room_id).toBe(room_id);
    expect(claims?.identity).toBe("host");

    const rooms = m.listRooms();
    expect(rooms).toHaveLength(1);
    expect(rooms[0]?.participants).toEqual(["host"]);
  });

  test("joinRoom adds a participant once and issues a token for them", () => {
    const m = mgr();
    const { room_id } = m.createRoom("Standup");
    const { token } = m.joinRoom(room_id, "alice");
    expect(m.verifyToken(token)?.identity).toBe("alice");

    m.joinRoom(room_id, "alice"); // idempotent: not added twice
    expect(m.listRooms()[0]?.participants).toEqual(["host", "alice"]);
  });

  test("joinRoom throws for an unknown room", () => {
    expect(() => mgr().joinRoom("does-not-exist", "alice")).toThrow();
  });

  test("leaveRoom removes a participant and deletes the room when empty", () => {
    const m = mgr();
    const { room_id } = m.createRoom("Standup");
    m.joinRoom(room_id, "alice");

    m.leaveRoom(room_id, "alice");
    expect(m.listRooms()[0]?.participants).toEqual(["host"]);

    m.leaveRoom(room_id, "host");
    expect(m.listRooms()).toHaveLength(0);
  });

  test("verifyToken rejects malformed tokens and tokens for deleted rooms", () => {
    const m = mgr();
    const { room_id, token } = m.createRoom("Standup");
    expect(m.verifyToken(token)).not.toBeNull();

    expect(m.verifyToken("garbage")).toBeNull(); // no "." separator
    expect(m.verifyToken("a.b")).toBeNull(); // payload not valid base64url JSON

    m.leaveRoom(room_id, "host"); // room gone → HMAC key gone
    expect(m.verifyToken(token)).toBeNull();
  });
});
