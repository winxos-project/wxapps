// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Cliente JSON-RPC one-shot al IPC del compositor (/run/winx/compositor.sock).
// Extraído de las 5+ copias byte-a-byte que había en window/workspaces/toplevel/
// session/input: una conexión por llamada, framing por línea, timeout, y errores
// tragados a `null` (best-effort: en host sin compositor resuelve null). Cambiar
// el protocolo (framing/timeout/path) ahora es un solo sitio.

import { connect } from "net";

const SOCK = process.env.WINX_COMPOSITOR_SOCK ?? "/run/winx/compositor.sock";

/** Llama a `method` y devuelve el `result` (o null si falla/timeout). */
export function compositorCall<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
  timeoutMs = 800,
): Promise<T | null> {
  return new Promise((resolve) => {
    let buf = "";
    let done = false;
    const finish = (v: T | null): void => {
      if (done) return;
      done = true;
      try { sock.end(); } catch { /* */ }
      resolve(v);
    };
    const sock = connect(SOCK, () => {
      sock.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? {} })}\n`);
    });
    sock.on("data", (d: Buffer) => {
      buf += d.toString();
      const nl = buf.indexOf("\n");
      if (nl >= 0) {
        try { finish(JSON.parse(buf.slice(0, nl)).result as T); }
        catch { finish(null); }
      }
    });
    sock.on("error", () => finish(null));
    setTimeout(() => finish(null), timeoutMs);
  });
}

/** Variante fire-and-forget (no espera respuesta útil). */
export async function compositorSend(
  method: string,
  params?: Record<string, unknown>,
): Promise<void> {
  await compositorCall(method, params, 500);
}
