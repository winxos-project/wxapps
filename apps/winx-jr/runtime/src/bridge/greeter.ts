// SPDX-License-Identifier: MIT
// greeter.* — puente entre el wxapp de login (winx-greeter) y winxos-session.
// Reenvía al socket de control /run/winx/session.sock (lo escucha winxos-session,
// que corre como root): lista de usuarios, autenticación PAM, opciones de energía
// y la señal de "login OK" para que el supervisor levante el escritorio.
//
// A diferencia de shell.ts, AQUÍ SÍ leemos la respuesta (una línea JSON).

import { connect } from "net";

const SOCK = process.env.WINX_SESSION_SOCK ?? "/run/winx/session.sock";

interface Reply { ok?: boolean; users?: Array<{ name: string; full: string }>; error?: string }

function send(req: Record<string, unknown>): Promise<Reply> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: Reply): void => {
      if (done) return;
      done = true;
      try { sock.end(); } catch { /* */ }
      resolve(v);
    };
    const sock = connect(SOCK, () => {
      sock.write(JSON.stringify(req) + "\n");
    });
    let buf = "";
    sock.on("data", (d: Buffer) => {
      buf += d.toString();
      const nl = buf.indexOf("\n");
      if (nl >= 0) {
        try { finish(JSON.parse(buf.slice(0, nl)) as Reply); }
        catch { finish({ ok: false, error: "respuesta inválida" }); }
      }
    });
    sock.on("error", () => finish({ ok: false, error: "sin servicio de sesión" }));
    setTimeout(() => finish({ ok: false, error: "timeout" }), 4000);
  });
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "users": {
      const r = await send({ op: "users" });
      return Array.isArray(r.users) ? r.users : [];
    }
    case "auth": {
      const r = await send({
        op: "auth",
        user: String(params.user ?? ""),
        password: String(params.password ?? ""),
      });
      return { ok: r.ok === true };
    }
    case "login": {
      const r = await send({ op: "login", user: String(params.user ?? "") });
      return { ok: r.ok === true };
    }
    case "power": {
      const r = await send({ op: "power", action: String(params.action ?? "") });
      return { ok: r.ok === true };
    }
    default:
      return {};
  }
}
