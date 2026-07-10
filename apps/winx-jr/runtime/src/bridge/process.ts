// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// process.* bridge — backend PTY interactivo para winx-terminal (ADR-0060).
// El terminal usa aki.invoke("process.spawn"/"write"/"resize"/"kill") +
// aki.stream("process.output"). Asignamos un pseudo-terminal real con `script`
// (util-linux): `script -qfc "<shell>" /dev/null` corre el shell dentro de un
// PTY y reenvía stdin↔stdout, así bash arranca interactivo (TERM, colores, job
// control). El streaming se sirve por POLLING (process.poll) desde el async
// generator de __winxBridge.stream (inject.ts), evitando SSE/WebSocket.

import type { FileSink } from "bun";
import { existsSync, statSync } from "fs";

interface Session {
  proc: ReturnType<typeof Bun.spawn>;
  /** stdin del PTY: con `stdin:"pipe"` Bun garantiza un FileSink (write/flush). */
  stdin: FileSink;
  buf: string;
  alive: boolean;
  pid: number;
}

const sessions = new Map<string, Session>();

function newId(): string {
  return `pty-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "spawn":  return spawn(params);
    case "write":  return write(params);
    case "poll":   return poll(params);   // interno: lo consume el stream (inject.ts)
    case "resize": return resize(params);
    case "kill":   return kill(params);
    default: throw new Error(`process.${fn} not implemented`);
  }
}

function spawn(p: Record<string, unknown>): { sessionId: string; pid: number } {
  const executable = typeof p.executable === "string" && p.executable ? p.executable : "/bin/bash";
  const args = Array.isArray(p.args) ? (p.args as unknown[]).map(String) : [];
  // CWD: el frontend del terminal manda "~" SIN expandir. posix_spawn con un
  // cwd inexistente falla con un ENOENT ENGAÑOSO que culpa al BINARIO
  // ("posix_spawn '/usr/bin/script'") — así se camufló este bug en rc21-rc28.
  // Normalizar: expandir ~ y validar que el directorio exista (fallback HOME→/).
  const home = process.env.HOME || "/root";
  let cwd = typeof p.cwd === "string" && p.cwd ? p.cwd : home;
  if (cwd === "~") cwd = home;
  else if (cwd.startsWith("~/")) cwd = home + cwd.slice(1);
  try {
    if (!statSync(cwd).isDirectory()) cwd = home;
  } catch {
    cwd = existsSync(home) ? home : "/";
  }
  const cols = Number(p.cols) > 0 ? Number(p.cols) : 80;
  const rows = Number(p.rows) > 0 ? Number(p.rows) : 24;
  const extraEnv = (p.env && typeof p.env === "object") ? (p.env as Record<string, string>) : {};

  // Comando del shell dentro del PTY. `stty` fija el tamaño inicial; `exec`
  // reemplaza el proceso para que las señales/salida vayan al shell directamente.
  const quoted = [executable, ...args].map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(" ");
  const shellLine = `stty cols ${cols} rows ${rows} 2>/dev/null; exec ${quoted}`;

  // RUTA ABSOLUTA: Bun.spawn con nombre pelado ("script") daba ENOENT
  // (posix_spawn) en la sesión live aunque /usr/bin/script existe — la
  // resolución por PATH no es fiable según el entorno heredado. rc27 dejó el
  // Terminal con "Error: ENOENT ... posix_spawn 'script'" por esto.
  const SCRIPT_BIN = "/usr/bin/script";
  const proc = Bun.spawn([SCRIPT_BIN, "-qfc", shellLine, "/dev/null"], {
    cwd,
    env: { ...process.env, TERM: "xterm-256color", ...extraEnv },
    stdin:  "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });

  const id = newId();
  const session: Session = { proc, stdin: proc.stdin as FileSink, buf: "", alive: true, pid: proc.pid };
  sessions.set(id, session);

  const dec = new TextDecoder();
  // Drenar stdout (PTY) al buffer de la sesión.
  void (async () => {
    try {
      for await (const chunk of proc.stdout as ReadableStream<Uint8Array>) {
        session.buf += dec.decode(chunk, { stream: true });
      }
    } catch { /* cerrado */ }
  })();
  // stderr → mismo buffer (el PTY suele unirlos, pero por si acaso).
  void (async () => {
    try {
      for await (const chunk of proc.stderr as ReadableStream<Uint8Array>) {
        session.buf += dec.decode(chunk, { stream: true });
      }
    } catch { /* cerrado */ }
  })();
  void proc.exited.then(() => { session.alive = false; });

  return { sessionId: id, pid: proc.pid };
}

function write(p: Record<string, unknown>): Record<string, never> {
  const s = sessions.get(String(p.sessionId));
  if (!s) throw new Error(`process.write: sesión desconocida ${String(p.sessionId)}`);
  const data = typeof p.data === "string" ? p.data : "";
  try {
    s.stdin.write(data);
    s.stdin.flush();
  } catch { /* shell cerrado */ }
  return {};
}

/** Consumido por el stream (polling): devuelve y vacía el buffer acumulado. */
function poll(p: Record<string, unknown>): { data: string; type: "stdout"; done: boolean } {
  const s = sessions.get(String(p.sessionId));
  if (!s) return { data: "", type: "stdout", done: true };
  const data = s.buf;
  s.buf = "";
  if (!s.alive && data === "") sessions.delete(String(p.sessionId));
  return { data, type: "stdout", done: !s.alive && data === "" };
}

function resize(p: Record<string, unknown>): Record<string, never> {
  const s = sessions.get(String(p.sessionId));
  const cols = Number(p.cols) > 0 ? Number(p.cols) : 80;
  const rows = Number(p.rows) > 0 ? Number(p.rows) : 24;
  // `script` no expone resize del PTY maestro; reenviar la secuencia stty al
  // shell ajusta filas/columnas para apps que consultan `tput`/SIGWINCH al teclear.
  if (s) { try { s.stdin.write(`stty cols ${cols} rows ${rows} 2>/dev/null\n`); s.stdin.flush(); } catch { /* */ } }
  return {};
}

const SIGNUM: Record<string, number> = { SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGTERM: 15 };

function kill(p: Record<string, unknown>): Record<string, never> {
  const s = sessions.get(String(p.sessionId));
  if (s) {
    const num = SIGNUM[typeof p.signal === "string" ? p.signal : "SIGTERM"] ?? 15;
    try { s.proc.kill(num); } catch { try { s.proc.kill(); } catch { /* */ } }
    s.alive = false;
    sessions.delete(String(p.sessionId));
  }
  return {};
}
