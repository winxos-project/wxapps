// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * StoreClient — delegates local package operations to the winxos-pkg CLI.
 * Remote operations (search index, publish) are stubs for Phase 10.
 */

import { spawnSync } from "child_process";
import { type PackageEntry, parseListOutput, parseSearchOutput } from "./parse.ts";

export type { PackageEntry };

export interface RpcResult<T> {
  result?: T;
  error?: { code: number; message: string };
}

const WINX_PKG = process.env["WINX_PKG_BIN"] ?? "winxos-pkg";

function pkg(args: string[]): { stdout: string; stderr: string; code: number } {
  const r = spawnSync(WINX_PKG, args, { encoding: "utf8" });
  return {
    stdout: r.stdout ?? "",
    stderr: r.stderr ?? "",
    code: r.status ?? 1,
  };
}

export class StoreClient {
  /** List all installed packages. */
  list(): RpcResult<PackageEntry[]> {
    const r = pkg(["list"]);
    if (r.code !== 0) {
      return { error: { code: -32603, message: r.stderr.trim() } };
    }
    return { result: parseListOutput(r.stdout) };
  }

  /** Install a local .wxpkg file. */
  installLocal(path: string): RpcResult<string> {
    const r = pkg(["install", path]);
    if (r.code !== 0) {
      return { error: { code: -32603, message: r.stderr.trim() } };
    }
    return { result: r.stdout.trim() };
  }

  /** Remove an installed package by name. */
  remove(name: string): RpcResult<string> {
    const r = pkg(["remove", name]);
    if (r.code !== 0) {
      return { error: { code: -32603, message: r.stderr.trim() } };
    }
    return { result: r.stdout.trim() };
  }

  /** Search installed packages (local only in Phase 9). */
  search(query: string): RpcResult<PackageEntry[]> {
    const r = pkg(["search", query]);
    if (r.code !== 0) {
      return { error: { code: -32603, message: r.stderr.trim() } };
    }
    return { result: parseSearchOutput(r.stdout) };
  }

  /** Stub: remote store info (Phase 10). */
  storeInfo(): RpcResult<never> {
    return {
      error: {
        code: -32001,
        message: "Remote Store API not implemented (Phase 10).",
      },
    };
  }
}
