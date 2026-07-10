// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Proxy del bridge winx-jr → broker AKI userspace `winx-akid` por su socket UNIX
// `/run/winx/aki.sock` (ADR-0010/0071). Las apps (cog/WPE) no pueden abrir un
// socket UNIX; llaman `mcp.*` (federación + marketplace MCP, ADR-0089) vía
// `__winxBridge.call` → winx-jr → AQUÍ se reenvían al broker CANÓNICO en vez de
// reimplementarlos. Protocolo de winx-akid (server.rs): una línea JSON por
// petición `{id,type:"invoke"|"listTools",tool?,args?,agent?}` → respuesta
// `{id,result}` | `{id,error}`.

// Misma variable que el daemon (winx-akid/main.rs): permite tests y rutas custom.
const AKI_SOCK = process.env.WINX_AKI_SOCKET || "/run/winx/aki.sock";

interface AkiResponse {
  id?: unknown;
  result?: unknown;
  error?: string;
}

/** Abre el socket, envía una línea y resuelve con la primera línea de respuesta. */
function sendLine(payload: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    let buf = "";
    let settled = false;
    const dec = new TextDecoder();
    const done = (fn: () => void) => {
      if (!settled) { settled = true; fn(); }
    };
    Bun.connect({
      unix: AKI_SOCK,
      socket: {
        open(socket) { socket.write(payload); },
        data(socket, chunk: Uint8Array) {
          buf += dec.decode(chunk, { stream: true });
          const nl = buf.indexOf("\n");
          if (nl >= 0) { const line = buf.slice(0, nl); done(() => resolve(line)); socket.end(); }
        },
        error(_socket, err) { done(() => reject(err instanceof Error ? err : new Error(String(err)))); },
        close() { done(() => reject(new Error("aki: conexión cerrada sin respuesta"))); },
      },
    }).catch((e) => done(() => reject(new Error(`aki: no se pudo conectar a ${AKI_SOCK}: ${e}`))));
  });
}

/** Invoca una tool del catálogo AKI en el broker `winx-akid`. */
export async function akiInvoke(tool: string, args: Record<string, unknown>): Promise<unknown> {
  const line = await sendLine(`${JSON.stringify({ id: 1, type: "invoke", tool, args, agent: "winx-jr" })}\n`);
  const resp = JSON.parse(line) as AkiResponse;
  if (resp.error) throw new Error(resp.error);
  return resp.result ?? null;
}

/** Catálogo de tools (federadas) del broker. */
export async function akiListTools(): Promise<unknown> {
  const line = await sendLine(`${JSON.stringify({ id: 1, type: "listTools" })}\n`);
  const resp = JSON.parse(line) as AkiResponse;
  if (resp.error) throw new Error(resp.error);
  return resp.result ?? [];
}

/**
 * Handler del namespace `mcp.*` del bridge: federación + gestión del marketplace
 * MCP (la app winx-mcp lo consume). Se reenvía 1:1 a winx-akid. `mcp.listTools`
 * usa el verbo `listTools` del broker; el resto, `invoke mcp.<fn>`.
 */
export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  if (fn === "listTools") return akiListTools();
  return akiInvoke(`mcp.${fn}`, params);
}

/**
 * Passthrough de un namespace del catálogo core al broker `winx-akid`: para las
 * tools que winx-jr NO implementa él mismo (sys.*, config.*, power.*) y sirve el
 * daemon canónico (ADR-0010/0071). Reenvía `<ns>.<fn>` 1:1.
 */
export async function proxyTool(ns: string, fn: string, params: Record<string, unknown>): Promise<unknown> {
  return akiInvoke(`${ns}.${fn}`, params);
}

/**
 * Handler del namespace `aki.*` del SDK (@winxos/desktop/aki) → broker:
 *   aki.listTools        → catálogo (verbo listTools del broker)
 *   aki.callTool {name,args} → invoke de la tool indicada
 *   aki.perms/grant/revoke   → gestión de permisos (ADR-0016, UI Settings→IA)
 *   resto                → invoke `aki.<fn>`
 */
export async function handleAki(fn: string, params: Record<string, unknown>): Promise<unknown> {
  if (fn === "listTools") return akiListTools();
  if (fn === "callTool") {
    const name = String(params.name ?? "");
    const args = (params.args ?? {}) as Record<string, unknown>;
    return akiInvoke(name, args);
  }
  return akiInvoke(`aki.${fn}`, params);
}
