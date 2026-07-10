// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winxos-store — pure parsers for `winxos-pkg` CLI output, extracted from
// store.ts so the table/line parsing is unit-testable (ROADMAP-JUNIO §6).

export interface PackageEntry {
  name: string;
  version: string;
  arch: string;
  license: string;
}

/**
 * Parse `winxos-pkg list` table output. The first two lines are the header and
 * the separator rule; each data row is `name version arch license` (≥4 cols).
 */
export function parseListOutput(stdout: string): PackageEntry[] {
  const lines = stdout.trim().split("\n").slice(2);
  const entries: PackageEntry[] = [];
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 4) {
      entries.push({
        name: parts[0]!,
        version: parts[1]!,
        arch: parts[2]!,
        license: parts[3]!,
      });
    }
  }
  return entries;
}

/**
 * Parse `winxos-pkg search` output: one package per line, `name version (arch)`
 * (≥3 cols); the arch column carries surrounding parentheses that are stripped.
 */
export function parseSearchOutput(stdout: string): PackageEntry[] {
  const lines = stdout.trim().split("\n").filter(Boolean);
  const entries: PackageEntry[] = [];
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 3) {
      entries.push({
        name: parts[0]!,
        version: parts[1]!,
        arch: (parts[2] ?? "").replace(/[()]/g, ""),
        license: "",
      });
    }
  }
  return entries;
}
