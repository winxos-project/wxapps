// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/desktop — WinX desktop integration bindings for winx-jr.
 *
 * v0.1 surface:
 *   - `showNotification` shells out to `notify-send` (libnotify), which the
 *     WinX compositor exposes via the standard `org.freedesktop.Notifications`
 *     D-Bus interface.
 *   - `createWindow` requires a privileged compositor IPC channel that is not
 *     part of the Tier 3 ABI yet; calling it throws a clear error so apps can
 *     pick the @winx/web-bridge fallback.
 */

const NOTIFY_SEND_BIN = process.env.WINX_NOTIFY_BIN ?? "notify-send";

/** Open a native WinX window. (Not exposed to Tier 3 apps yet — see web-bridge.) */
export function createWindow(opts: WindowOptions): Window {
  void opts;
  throw new Error(
    "@winx/desktop: createWindow requires the compositor IPC channel " +
      "(reserved for Tier 2 components). Use @winx/web-bridge.render() instead.",
  );
}

/** Show a system notification via libnotify (`notify-send`). */
export function showNotification(opts: NotificationOptions): void {
  const args: string[] = [];
  if (opts.icon) args.push("--icon", opts.icon);
  args.push(opts.title, opts.body);
  // Fire-and-forget; notify-send returns immediately after queueing.
  Bun.spawn([NOTIFY_SEND_BIN, ...args], { stdout: "ignore", stderr: "ignore" });
}

export interface WindowOptions {
  title: string;
  width?: number;
  height?: number;
  resizable?: boolean;
}

export interface NotificationOptions {
  title: string;
  body: string;
  icon?: string;
}

export interface Window {
  readonly hwnd: bigint;
  show(): void;
  hide(): void;
  close(): void;
}
