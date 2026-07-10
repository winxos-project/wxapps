// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/aki — AKI (AI Kernel Interface) MCP client for winx-jr.
 *
 * A lightweight TypeScript wrapper around the AKI Unix socket
 * (/run/winx/aki.sock).  Allows .wxapp code to invoke AKI tools without
 * importing the full jarwinx-shell runtime.
 *
 * Re-exports the AkiClient from apps/jarwinx-shell as a standalone package.
 */

export { AkiClient } from "../../../jarwinx-shell/src/aki_client.ts";
export type { AkiOptions, McpToolCall, McpToolResult } from "../../../jarwinx-shell/src/aki_client.ts";

// Convenience: get a pre-connected client using the default socket path.
import { AkiClient } from "../../../jarwinx-shell/src/aki_client.ts";

let _default: AkiClient | null = null;

export async function getDefaultClient(): Promise<AkiClient> {
  if (!_default) {
    _default = new AkiClient({
      socketPath: process.env["AKI_SOCKET"] ?? "/run/winx/aki.sock",
    });
    await _default.connect();
  }
  return _default;
}
