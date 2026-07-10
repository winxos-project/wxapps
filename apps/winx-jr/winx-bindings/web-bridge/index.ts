// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/web-bridge — Dual native/browser rendering bridge (v1.3, Tier 3).
 *
 * v0.1 surface:
 *   - `getRenderTarget()` detects native vs browser.
 *   - `render(root)` mounts a string/HTMLElement payload:
 *       * browser: appends to document.body.
 *       * native:  emits a single JSON line on stdout so the host shell
 *                  (jarwinx-shell or JarWinX Server) can pick it up.
 *   - `postMessage(msg)` dispatches across the bridge using BroadcastChannel
 *     in the browser and stdout JSON in native.
 */

export type RenderTarget = "native" | "browser";

const NATIVE_CHANNEL = "@winx/web-bridge";

export function getRenderTarget(): RenderTarget {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    return "browser";
  }
  return "native";
}

export function render(root: unknown): void {
  const target = getRenderTarget();
  if (target === "browser") {
    const doc = (globalThis as { document?: Document }).document!;
    if (root instanceof Node) {
      doc.body.appendChild(root);
    } else {
      const div = doc.createElement("div");
      div.innerHTML = String(root);
      doc.body.appendChild(div);
    }
    return;
  }
  // Native: stream to the host shell as a single JSON line.
  process.stdout.write(JSON.stringify({ channel: NATIVE_CHANNEL, op: "render", root }) + "\n");
}

export function postMessage(msg: unknown): void {
  const target = getRenderTarget();
  if (target === "browser") {
    const BC = (globalThis as { BroadcastChannel?: typeof BroadcastChannel }).BroadcastChannel;
    if (!BC) throw new Error("@winx/web-bridge: BroadcastChannel unavailable in this browser");
    new BC(NATIVE_CHANNEL).postMessage(msg);
    return;
  }
  process.stdout.write(JSON.stringify({ channel: NATIVE_CHANNEL, op: "post", msg }) + "\n");
}
