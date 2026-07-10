// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// wlr-foreign-toplevel-management-v1 bridge.

import { call } from "./_bridge.ts";

/** Modelo de menú publicado por la app para el topbar (ADR-0090). */
export interface ToplevelMenuItem {
  id?: string;
  label?: string;
  shortcut?: string;
  enabled?: boolean;
  checked?: boolean;
  divider?: boolean;
}
export interface ToplevelMenu {
  menus: { label: string; items: ToplevelMenuItem[] }[];
}

export interface Toplevel {
  id: string;
  title: string;
  appId: string;
  activated: boolean;
  minimized: boolean;
  maximized: boolean;
  /** Menú publicado por la app (window.setMenu) o null si no publica. */
  menu?: ToplevelMenu | null;
}

/**
 * Snap/tiling zones requested by the panel via `Super+arrows`. The compositor
 * (or the native `winx-panel-host`) maps each zone to the output work area,
 * since `wlr-foreign-toplevel-management` cannot position windows by itself.
 */
export type TilingZone =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "maximize"
  | "none";

export async function list(): Promise<Toplevel[]> {
  return call<Toplevel[]>("foreignToplevel.list").then((r) => (Array.isArray(r) ? r : []));
}

export async function activate(id: string): Promise<void> {
  await call("foreignToplevel.activate", { id });
}

export async function minimize(id: string): Promise<void> {
  await call("foreignToplevel.minimize", { id });
}

export async function maximize(id: string): Promise<void> {
  await call("foreignToplevel.maximize", { id });
}

export async function unmaximize(id: string): Promise<void> {
  await call("foreignToplevel.unmaximize", { id });
}

export async function fullscreen(id: string, on = true): Promise<void> {
  await call("foreignToplevel.fullscreen", { id, on });
}

/**
 * Request the compositor to tile `id` into `zone`. `"maximize"` maximizes the
 * window and `"none"` restores it to floating; the half/quarter zones map to
 * the corresponding fraction of the output work area.
 */
export async function setTiling(id: string, zone: TilingZone): Promise<void> {
  await call("foreignToplevel.setTiling", { id, zone });
}

export async function close(id: string): Promise<void> {
  await call("foreignToplevel.close", { id });
}

export async function subscribe(
  cb: (toplevels: Toplevel[]) => void,
  intervalMs = 1000,
): Promise<() => void> {
  let active = true;
  const tick = async () => {
    if (!active) return;
    try {
      cb(await list());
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
