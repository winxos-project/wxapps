// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// JSON-RPC bridge to winx-jr host. The host injects `globalThis.__winxBridge`
// with a single `call(method, params)` returning a Promise. In browser-only
// test environments we fall back to a deterministic mock.

declare global {
  // biome-ignore lint/style/noVar: ambient global injected by winx-jr host.
  var __winxBridge:
    | { call: (method: string, params?: unknown) => Promise<unknown> }
    | undefined;
}

export class BridgeError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "BridgeError";
  }
}

export class PermissionDeniedError extends BridgeError {
  constructor(method: string) {
    super(`Permission denied for ${method}`, "EPERM");
    this.name = "PermissionDeniedError";
  }
}

export async function call<T>(method: string, params?: unknown): Promise<T> {
  const bridge = globalThis.__winxBridge;
  if (!bridge) {
    throw new BridgeError(`No __winxBridge available (called ${method})`, "ENOBRIDGE");
  }
  try {
    return (await bridge.call(method, params)) as T;
  } catch (err) {
    if (err instanceof Error && err.message.includes("EPERM")) {
      throw new PermissionDeniedError(method);
    }
    throw err;
  }
}
