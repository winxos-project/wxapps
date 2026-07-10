// SPDX-License-Identifier: MIT
// foreignToplevel.* bridge — window management via the compositor IPC.
// winxos-compositor exposes a JSON-RPC socket (/run/winx/compositor.sock) with
// toplevel.list / toplevel.activate / toplevel.close. The dock polls list()
// (foreignToplevel.subscribe is client-side polling) and activates/closes by id.

import { compositorCall } from "./_rpc.ts";

const rpc = (method: string, params?: Record<string, unknown>): Promise<unknown> =>
  compositorCall(method, params);

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "list":        return (await rpc("toplevel.list")) ?? [];
    case "activate":    await rpc("toplevel.activate", { id: String(params.id) }); return {};
    case "close":       await rpc("toplevel.close",    { id: String(params.id) }); return {};
    case "minimize":    return {};   // no-op (cog/Wayland)
    case "setTiling":   return {};
    case "subscribe":   return { id: "poll" };   // panel polls list() client-side
    case "unsubscribe": return {};
    default:            return {};
  }
}
