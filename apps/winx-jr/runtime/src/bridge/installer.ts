// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// installer.* bridge — proxya al daemon `winxos-installerd` por su socket Unix
// (/run/winx/installd.sock; protocolo NDJSON con handshake de token, ver
// subsystems/winxos-installer/src/protocol.rs). El WebView no puede abrir el
// socket; llama a estos métodos y el runtime (que corre como el usuario) lee el
// token de sesión y habla con el daemon. El progreso se entrega por POLLING
// (installer.poll), igual que process.output.

import { readFileSync } from "node:fs";
import { createConnection, type Socket } from "node:net";

const SOCK = process.env.WINXOS_INSTALLD_SOCK || "/run/winx/installd.sock";
const TOKEN_PATH = process.env.WINXOS_INSTALLD_TOKEN || "/run/winx/installd.token";

function token(): string {
  try {
    return readFileSync(TOKEN_PATH, "utf8").trim();
  } catch {
    return "";
  }
}

interface ProgressEvent {
  phase: string;
  pct: number;
  message: string;
}
interface Session {
  events: ProgressEvent[];
  done: boolean;
  ok: boolean;
  error?: string;
}
const sessions = new Map<string, Session>();

function newId(): string {
  return `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Abre conexión, autentica (primer mensaje) y escribe la petición.
function open(req: unknown): Socket {
  const sock = createConnection({ path: SOCK });
  sock.on("connect", () => {
    sock.write(`${JSON.stringify({ method: "auth", token: token() })}\n`);
    sock.write(`${JSON.stringify(req)}\n`);
  });
  return sock;
}

// Petición de una sola respuesta (list_disks / validate_plan).
function requestOnce(req: unknown): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const sock = open(req);
    let buf = "";
    let settled = false;
    sock.on("data", (chunk: Buffer) => {
      buf += chunk.toString("utf8");
      let nl = buf.indexOf("\n");
      while (nl >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        nl = buf.indexOf("\n");
        if (!line) continue;
        let reply: Record<string, unknown>;
        try {
          reply = JSON.parse(line);
        } catch {
          continue;
        }
        if (reply.type === "authed") continue; // ack de auth: se ignora
        if (!settled) {
          settled = true;
          resolve(reply);
          sock.end();
        }
      }
    });
    sock.on("error", (e) => {
      if (!settled) {
        settled = true;
        reject(e);
      }
    });
    sock.on("close", () => {
      if (!settled) {
        settled = true;
        reject(new Error("daemon cerró sin respuesta"));
      }
    });
  });
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "list_disks": {
      const r = await requestOnce({ method: "list_disks" });
      return { disks: r.disks ?? [] };
    }
    case "validate_plan": {
      const r = await requestOnce({ method: "validate_plan", plan: params.plan });
      return { ok: !!r.ok, error: r.error };
    }
    case "run_install":
      return runInstall(params);
    case "poll":
      return poll(params);
    default:
      throw new Error(`installer.${fn} not implemented`);
  }
}

function runInstall(params: Record<string, unknown>): { sessionId: string } {
  const id = newId();
  const s: Session = { events: [], done: false, ok: false };
  sessions.set(id, s);
  const sock = open({ method: "run_install", ...params });
  let buf = "";
  sock.on("data", (chunk: Buffer) => {
    buf += chunk.toString("utf8");
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      nl = buf.indexOf("\n");
      if (!line) continue;
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(line);
      } catch {
        continue;
      }
      if (m.type === "progress" && m.event) {
        s.events.push(m.event as ProgressEvent);
      } else if (m.type === "done") {
        s.done = true;
        s.ok = !!m.ok;
        s.error = m.error as string | undefined;
        sock.end();
      } else if (m.type === "error") {
        s.done = true;
        s.ok = false;
        s.error = m.message as string;
        sock.end();
      }
    }
  });
  sock.on("error", (e) => {
    s.done = true;
    s.ok = false;
    s.error = String(e);
  });
  sock.on("close", () => {
    if (!s.done) {
      s.done = true;
      s.ok = false;
      s.error = "daemon cerró la conexión";
    }
  });
  return { sessionId: id };
}

function poll(
  params: Record<string, unknown>,
): { events: ProgressEvent[]; done: boolean; ok: boolean; error?: string } {
  const s = sessions.get(String(params.sessionId));
  if (!s) return { events: [], done: true, ok: false, error: "sesión desconocida" };
  const events = s.events;
  s.events = [];
  const out = { events, done: s.done, ok: s.ok, error: s.error };
  if (s.done && events.length === 0) sessions.delete(String(params.sessionId));
  return out;
}
