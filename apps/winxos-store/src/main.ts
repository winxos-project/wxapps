// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * winxos-store — Tier 3 Store client daemon.
 *
 * Listens on /run/winx/store.sock (Unix socket, JSON-RPC 2.0).
 * Delegates local install/list/remove/search to the winxos-pkg CLI.
 * Remote Store API (Phase 10) stubs return a "not_implemented" error.
 */

import { IpcServer } from "./ipc.ts";
import { StoreClient } from "./store.ts";

const SOCKET_PATH = process.env["WINX_STORE_SOCK"] ?? "/run/winx/store.sock";

const store = new StoreClient();
const server = new IpcServer(SOCKET_PATH, store);

console.log(`winxos-store: listening on ${SOCKET_PATH}`);

// Graceful shutdown
for (const sig of ["SIGINT", "SIGTERM"] as NodeJS.Signals[]) {
  process.on(sig, () => {
    console.log(`winxos-store: received ${sig}, shutting down`);
    server.close();
    process.exit(0);
  });
}

await server.serve();
