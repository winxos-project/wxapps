// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/pkg — Package manager client for WinX apps.
 *
 * Thin TypeScript wrapper that shells out to the `winxos-pkg` Tier 1 CLI.
 * Bun's spawn API keeps the wrapper free of native dependencies; the CLI
 * is responsible for permission checks (AKI capability gating).
 */

export interface PackageInfo {
  name: string;
  version: string;
  installed: boolean;
  size_bytes?: number;
}

const WINX_PKG_BIN = process.env.WINX_PKG_BIN ?? "winxos-pkg";

async function run(args: string[]): Promise<string> {
  const proc = Bun.spawn([WINX_PKG_BIN, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exit !== 0) {
    throw new Error(`winxos-pkg ${args.join(" ")} failed (exit ${exit}): ${stderr.trim()}`);
  }
  return stdout;
}

/** List installed packages. */
export async function listInstalled(): Promise<PackageInfo[]> {
  // `winxos-pkg list` prints a header + dashed rule + rows of
  // "NAME VERSION ARCH LICENSE". Parse the table rather than depend on a
  // JSON flag that isn't part of the Tier 1 contract yet.
  const out = await run(["list"]);
  const lines = out.split("\n").map((l) => l.trimEnd());
  if (lines[0]?.startsWith("No packages installed")) return [];

  const rows: PackageInfo[] = [];
  for (const line of lines) {
    if (!line || line.startsWith("NAME") || line.startsWith("-")) continue;
    // Columns are fixed-width (24/16/12/rest) — split on 2+ spaces.
    const parts = line.split(/\s{2,}/);
    if (parts.length < 2) continue;
    rows.push({ name: parts[0], version: parts[1], installed: true });
  }
  return rows;
}

/** Install a package by name (or local .wxpkg path). */
export async function install(packageName: string): Promise<void> {
  await run(["install", packageName]);
}

/** Remove a package. */
export async function remove(packageName: string): Promise<void> {
  await run(["remove", packageName]);
}
