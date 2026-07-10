// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type Urgency = "low" | "normal" | "critical";

export interface Notification {
  summary: string;
  body?: string;
  icon?: string;
  urgency?: Urgency;
  timeoutMs?: number;
  actions?: ReadonlyArray<{ id: string; label: string }>;
}

export async function notify(n: Notification): Promise<number> {
  return call<number>("notifications.notify", n);
}

export async function close(id: number): Promise<void> {
  await call("notifications.close", { id });
}

/** A notification as kept in the panel's notification center history. */
export interface NotificationRecord extends Notification {
  id: number;
  appName?: string;
  timestamp: number; // epoch ms
}

/** Return the current notification history (newest first). */
export async function list(): Promise<NotificationRecord[]> {
  return call<NotificationRecord[]>("notifications.list").then((r) => (Array.isArray(r) ? r : []));
}

/** Invoke a notification action by id. */
export async function invoke(id: number, actionId: string): Promise<void> {
  await call("notifications.invoke", { id, actionId });
}

/** Clear the whole notification history. */
export async function clear(): Promise<void> {
  await call("notifications.clear");
}

/**
 * Subscribe to live notification history updates. The host posts a
 * `winx:notification` CustomEvent whose detail is the full record list; the
 * callback also fires once immediately with the current {@link list}.
 * Returns an unsubscribe function.
 */
export async function subscribe(
  cb: (records: NotificationRecord[]) => void,
): Promise<() => void> {
  const handler = (ev: Event) => cb((ev as CustomEvent<NotificationRecord[]>).detail);
  if (typeof globalThis.addEventListener === "function") {
    globalThis.addEventListener("winx:notification", handler);
  }
  try {
    cb(await list());
  } catch {
    /* host without notification history yet */
  }
  return () => {
    if (typeof globalThis.removeEventListener === "function") {
      globalThis.removeEventListener("winx:notification", handler);
    }
  };
}
