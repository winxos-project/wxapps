// SPDX-License-Identifier: MIT
// sessions.* — sesiones de login (systemd-logind / loginctl). `current` da el
// usuario de la sesión activa (para el bloqueo de pantalla, ADR-0065); `list`
// enumera las sesiones; `terminate` cierra una (elevación vía pkexec).

import { userInfo } from "os";

interface Session {
  id: string;
  user: string;
  uid: number;
  seat?: string;
  tty?: string;
  type: string;
  state: string;
}

async function run(cmd: string[]): Promise<string> {
  try {
    const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return out;
  } catch {
    return "";
  }
}

function currentUser(): { user: string; uid: number } {
  try {
    const u = userInfo();
    return { user: u.username, uid: typeof u.uid === "number" && u.uid >= 0 ? u.uid : 0 };
  } catch {
    return { user: process.env.USER ?? "winx", uid: 0 };
  }
}

async function list(): Promise<Session[]> {
  // loginctl list-sessions --no-legend: ID UID USER SEAT TTY
  const raw = await run(["loginctl", "list-sessions", "--no-legend"]);
  const sessions: Session[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f.length < 3) continue;
    sessions.push({
      id: f[0]!,
      uid: Number(f[1]) || 0,
      user: f[2]!,
      seat: f[3],
      tty: f[4],
      type: "wayland",
      state: "active",
    });
  }
  if (sessions.length === 0) {
    const c = currentUser();
    sessions.push({ id: "self", user: c.user, uid: c.uid, type: "wayland", state: "active" });
  }
  return sessions;
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "current":
      return currentUser();
    case "list":
      return list();
    case "terminate":
      await run(["loginctl", "terminate-session", String(params.id ?? "")]);
      return {};
    default:
      return {};
  }
}
