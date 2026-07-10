// SPDX-License-Identifier: MIT
// shell.* — utilidades del shell del escritorio sobre el IPC del compositor.
// shell.setInputGrab: el panel "captura" toda la entrada del puntero mientras un
// menú/popover está abierto (sus items caen en la zona media de passthrough).

import { connect } from "net";

const SOCK = process.env.WINX_COMPOSITOR_SOCK ?? "/run/winx/compositor.sock";

function rpc(method: string, params?: Record<string, unknown>): Promise<unknown> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: unknown): void => {
      if (done) return;
      done = true;
      try { sock.end(); } catch { /* */ }
      resolve(v);
    };
    const sock = connect(SOCK, () => {
      sock.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? {} }) + "\n");
    });
    let buf = "";
    sock.on("data", (d: Buffer) => {
      buf += d.toString();
      if (buf.indexOf("\n") >= 0) finish(null);
    });
    sock.on("error", () => finish(null));
    setTimeout(() => finish(null), 500);
  });
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "setInputGrab":
      await rpc("panel.grabInput", { grab: params.grab ? 1 : 0 });
      return {};
    case "setOrbRect":
      await rpc("panel.setOrbRect", {
        x: Math.round(Number(params.x) || 0),
        y: Math.round(Number(params.y) || 0),
        w: Math.round(Number(params.w) || 0),
        h: Math.round(Number(params.h) || 0),
      });
      return {};
    case "setZones":
      await rpc("panel.setZones", {
        top: Math.round(Number(params.top) || 0),
        bottom: Math.round(Number(params.bottom) || 0),
      });
      return {};
    default:
      return {};   // shell.notify y otros: no-op
  }
}
