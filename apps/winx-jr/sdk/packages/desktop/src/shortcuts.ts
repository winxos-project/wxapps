// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface ShortcutBinding {
  id: string;
  accelerator: string; // e.g. "Super+E", "Ctrl+Alt+T"
}

export async function register(binding: ShortcutBinding): Promise<void> {
  await call("shortcuts.register", binding);
}

export async function unregister(id: string): Promise<void> {
  await call("shortcuts.unregister", { id });
}

export type ShortcutHandler = (id: string) => void;

const handlers = new Map<string, ShortcutHandler>();

export function on(id: string, handler: ShortcutHandler): void {
  handlers.set(id, handler);
}

// Wire dispatch from host events to handlers (host posts CustomEvent).
if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("winx:shortcut", (ev: Event) => {
    const detail = (ev as CustomEvent<{ id: string }>).detail;
    const handler = handlers.get(detail.id);
    if (handler) handler(detail.id);
  });
}
