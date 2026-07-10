// SPDX-License-Identifier: MIT
// workspaces.* bridge — virtual desktops via the compositor JSON-RPC socket.
// winxos-compositor (src/rpc.c) exposes workspace.state / workspace.activate /
// workspace.moveWindow / workspace.setCount on /run/winx/compositor.sock. The
// panel (spaces.store) polls state() and switches/reassigns by index. If the
// compositor is unavailable (dev/host), we degrade to a sane 4-workspace default
// so the overview/indicator still render (ADR-0061 §8.2).

import { compositorCall } from "./_rpc.ts";

interface Workspace { index: number; name?: string; windowIds: string[]; active: boolean }
interface WorkspaceState { count: number; active: number; workspaces: Workspace[] }

function defaultState(count = 4, active = 1): WorkspaceState {
  return {
    count,
    active,
    workspaces: Array.from({ length: count }, (_, i) => ({
      index: i + 1,
      windowIds: [],
      active: i + 1 === active,
    })),
  };
}

const rpc = (method: string, params?: Record<string, unknown>): Promise<unknown> =>
  compositorCall(method, params);

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "state": {
      const r = (await rpc("workspace.state")) as WorkspaceState | null;
      return r && typeof r.count === "number" ? r : defaultState();
    }
    case "activate":
      await rpc("workspace.activate", { index: Number(params.index) });
      return {};
    case "moveWindow":
      await rpc("workspace.moveWindow", { id: String(params.windowId), index: Number(params.index) });
      return {};
    case "setCount":
      await rpc("workspace.setCount", { count: Number(params.count) });
      return {};
    case "subscribe":   return { id: "poll" };  // panel polls state() client-side
    case "unsubscribe": return {};
    default:            return {};
  }
}
