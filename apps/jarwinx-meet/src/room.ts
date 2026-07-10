// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { networkInterfaces } from "node:os";
import { randomUUIDv7 } from "bun";

export interface RoomInfo {
  room_id: string;
  name: string;
  created_at: number;
  participants: string[];
  /** Per-room HMAC key (32 random bytes, base64url). */
  hmac_key_b64: string;
}

export interface TokenClaims {
  room_id: string;
  identity: string;
  iat: number;
  exp: number;
}

const TOKEN_TTL_SECONDS = 3600;
const SIGNALLING_PORT = Number(process.env.JARWINX_MEET_SIGNALLING_PORT ?? 7880);

function primaryLanIPv4(): string {
  const nets = networkInterfaces();
  for (const ifaceList of Object.values(nets)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "127.0.0.1";
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function b64urlDecode(s: string): Buffer {
  return Buffer.from(s, "base64url");
}

/** In-process room registry (stateless signalling — no persistent server needed for LAN). */
export class RoomManager {
  private readonly rooms = new Map<string, RoomInfo>();
  private readonly hostIp: string;

  constructor(hostIp: string = primaryLanIPv4()) {
    this.hostIp = hostIp;
  }

  createRoom(name: string): { room_id: string; token: string; url: string } {
    const room_id = randomUUIDv7();
    const room: RoomInfo = {
      room_id,
      name,
      created_at: Date.now(),
      participants: ["host"],
      hmac_key_b64: b64url(randomBytes(32)),
    };
    this.rooms.set(room_id, room);
    return {
      room_id,
      token: this.signToken(room, "host"),
      url: this.signallingUrl(),
    };
  }

  joinRoom(room_id: string, display_name: string): { token: string; url: string } {
    const room = this.rooms.get(room_id);
    if (!room) throw new Error(`room not found: ${room_id}`);
    if (!room.participants.includes(display_name)) {
      room.participants.push(display_name);
    }
    return {
      token: this.signToken(room, display_name),
      url: this.signallingUrl(),
    };
  }

  leaveRoom(room_id: string, display_name?: string): void {
    const room = this.rooms.get(room_id);
    if (!room) return;
    if (display_name) {
      room.participants = room.participants.filter((p) => p !== display_name);
    }
    if (room.participants.length === 0) {
      this.rooms.delete(room_id);
    }
  }

  listRooms(): Pick<RoomInfo, "room_id" | "name" | "participants">[] {
    return [...this.rooms.values()].map(({ room_id, name, participants }) => ({
      room_id,
      name,
      participants,
    }));
  }

  /**
   * Validate a token previously issued by signToken(). Returns the claims on
   * success or null if the signature is invalid, the room is gone, or the
   * token is expired.
   */
  verifyToken(token: string): TokenClaims | null {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (payloadB64 === undefined || sigB64 === undefined) return null;
    let claims: TokenClaims;
    try {
      claims = JSON.parse(b64urlDecode(payloadB64).toString("utf8")) as TokenClaims;
    } catch {
      return null;
    }
    const room = this.rooms.get(claims.room_id);
    if (!room) return null;
    const expected = this.mac(room.hmac_key_b64, payloadB64);
    const given = b64urlDecode(sigB64);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      return null;
    }
    if (claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  }

  private signToken(room: RoomInfo, identity: string): string {
    const now = Math.floor(Date.now() / 1000);
    const claims: TokenClaims = {
      room_id: room.room_id,
      identity,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    };
    const payloadB64 = b64url(Buffer.from(JSON.stringify(claims), "utf8"));
    const sig = this.mac(room.hmac_key_b64, payloadB64);
    return `${payloadB64}.${b64url(sig)}`;
  }

  private mac(keyB64: string, payload: string): Buffer {
    return createHmac("sha256", b64urlDecode(keyB64)).update(payload).digest();
  }

  private signallingUrl(): string {
    return `ws://${this.hostIp}:${SIGNALLING_PORT}`;
  }
}
