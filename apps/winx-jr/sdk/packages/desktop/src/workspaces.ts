// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Virtual workspace (overview) bridge. Backed by the compositor /
// winx-panel-host; `wlr-foreign-toplevel-management` only enumerates
// toplevels, so workspace membership and switching are driven here.

import { call } from "./_bridge.ts";

/** A virtual desktop / workspace. */
export interface Workspace {
  /** Stable 1-based index (1..count). */
  index: number;
  /** Optional user-visible name; defaults to "Workspace N". */
  name?: string;
  /** Toplevel ids currently assigned to this workspace. */
  windowIds: string[];
  /** Whether this workspace is the active one. */
  active: boolean;
}

/** Snapshot of the whole workspace layout. */
export interface WorkspaceState {
  /** Total number of workspaces (default 4). */
  count: number;
  /** 1-based index of the active workspace. */
  active: number;
  workspaces: Workspace[];
}

export async function state(): Promise<WorkspaceState> {
  return call<WorkspaceState>("workspaces.state");
}

/** Switch to the workspace at `index` (1-based). */
export async function activate(index: number): Promise<void> {
  await call("workspaces.activate", { index });
}

/** Move a toplevel window to the workspace at `index` (1-based). */
export async function moveWindow(windowId: string, index: number): Promise<void> {
  await call("workspaces.moveWindow", { windowId, index });
}

/** Set the total number of workspaces (1..N, default 4). */
export async function setCount(count: number): Promise<void> {
  await call("workspaces.setCount", { count });
}

export async function subscribe(
  cb: (state: WorkspaceState) => void,
  intervalMs = 1000,
): Promise<() => void> {
  let active = true;
  const tick = async () => {
    if (!active) return;
    try {
      cb(await state());
    } catch {
      /* ignore transient errors */
    }
  };
  const handle = setInterval(tick, intervalMs);
  void tick();
  return () => {
    active = false;
    clearInterval(handle);
  };
}
