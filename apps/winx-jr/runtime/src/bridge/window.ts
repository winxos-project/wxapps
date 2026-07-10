// SPDX-License-Identifier: MIT
// window.* bridge — manages the cog window lifecycle + size requests.
// Resize requests (window.setSize) go to the compositor IPC socket, which
// resizes + re-centers this app's window (auto-grow de la calc científica, etc.).

import { compositorCall } from "./_rpc.ts";

type CogProcess = { pid: number; exited: Promise<number> };

let cogProc: CogProcess | null = null;
let appId = "";

/** Called by main.ts after spawning cog (con el app_id resuelto de la ventana). */
export function setCogProcess(p: CogProcess, id?: string): void {
  cogProc = p;
  if (id) appId = id;
}

/** JSON-RPC one-shot al socket del compositor (helper compartido _rpc.ts). */
const rpc = (method: string, params?: Record<string, unknown>): Promise<unknown> =>
  compositorCall(method, params);

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "close": {
      if (cogProc) {
        try { process.kill(cogProc.pid, "SIGTERM"); } catch { /* already dead */ }
      }
      // Give cog a moment to exit gracefully before we force-exit
      setTimeout(() => process.exit(0), 500);
      return {};
    }
    case "setSize": {
      // La app pide su tamaño preferido; el compositor redimensiona + recentra.
      const width = Math.round(Number(params.width) || 0);
      const height = Math.round(Number(params.height) || 0);
      if (width > 0 && height > 0)
        await rpc("window.setSize", { appId, width, height });
      return {};
    }
    case "setMenu": {
      // La app publica su modelo de menú al topbar (ADR-0090); el compositor lo
      // guarda por ventana y el panel lo lee en toplevel.list.
      await rpc("window.setMenu", { appId, menu: params.menu ?? { menus: [] } });
      return {};
    }
    case "tile": {
      // Menú de ventana: maximizar/restaurar/mitad izq/dcha/centrar.
      await rpc("window.tile", { appId, mode: String(params.mode ?? "restore") });
      return {};
    }
    case "menuInvoke": {
      // El panel (topbar) invoca un ítem → el compositor inyecta su atajo a la
      // app ENFOCADA (no a quien llama). No se pasa appId.
      const shortcut = String(params.shortcut ?? "");
      if (shortcut) await rpc("window.menuInvoke", { shortcut });
      return {};
    }
    case "beginMove":
      // Arrastre desde la barra de título inyectada: el compositor engancha el
      // grab nativo del cursor a esta ventana hasta el button-release.
      await rpc("window.beginMove", { appId });
      return {};
    case "minimize":
      await rpc("window.minimize", { appId });
      return {};
    case "maximize":
      await rpc("window.tile", { appId, mode: "max" });
      return {};
    case "restore":
      await rpc("window.tile", { appId, mode: "restore" });
      return {};
    case "toggleMaximize":  return {};   // no-op (el estado lo lleva el compositor)
    case "setTitle":        return {};   // no-op: title shown in injected chrome
    case "focus":           return {};   // no-op
    case "create":          return { id: "main" };
    default:
      throw new Error(`window.${fn} not implemented`);
  }
}
