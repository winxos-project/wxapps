// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface WindowOptions {
  title?: string;
  width?: number;
  height?: number;
  resizable?: boolean;
  maximized?: boolean;
  decorations?: boolean;
}

export interface WindowHandle {
  id: string;
}

export async function create(opts: WindowOptions = {}): Promise<WindowHandle> {
  return call<WindowHandle>("window.create", opts);
}

export async function close(handle: WindowHandle): Promise<void> {
  await call("window.close", handle);
}

export async function focus(handle: WindowHandle): Promise<void> {
  await call("window.focus", handle);
}

export async function setTitle(handle: WindowHandle, title: string): Promise<void> {
  await call("window.setTitle", { ...handle, title });
}

// ---- Barra de menús global (ADR-0090) -------------------------------------

/** Invoca un ítem del menú del topbar inyectando su atajo a la app enfocada. */
export async function menuInvoke(shortcut: string): Promise<void> {
  await call("window.menuInvoke", { shortcut });
}

/** Pide al compositor un tamaño concreto para la ventana de esta app. */
export async function setSize(width: number, height: number): Promise<void> {
  await call("window.setSize", { width, height });
}

export type WindowTileMode = "max" | "restore" | "left" | "right" | "center";

/** Coloca/maximiza la ventana de esta app (menú de ventana). */
export async function tile(mode: WindowTileMode): Promise<void> {
  await call("window.tile", { mode });
}

export async function minimize(): Promise<void> {
  await call("window.minimize", {});
}
