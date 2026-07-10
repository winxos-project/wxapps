#!/usr/bin/env bun
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Validates package.json against the WinX dependency policy.
// See README.md for the full rule set. This implementation covers the static
// allow/deny lists; license auditing of "unknown" deps is left as TODO.

import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const ALLOWED = new Set<string>([
  "react",
  "react-dom",
  "@mui/material",
  "@mui/system",
  "@emotion/react",
  "@emotion/styled",
  "winx-af",
]);

const FORBIDDEN = new Map<string, string>([
  ["@mui/icons-material", "use @winxos/icons instead"],
  ["axios", "use native fetch (Bun)"],
  ["node-fetch", "use native fetch (Bun)"],
  ["electron", "WinX uses winx-jr, not Electron"],
  ["tauri", "WinX uses winx-jr, not Tauri"],
  ["nw.js", "WinX uses winx-jr"],
  ["@sentry/browser", "telemetry is forbidden in WinX"],
  ["@sentry/react", "telemetry is forbidden in WinX"],
  ["mixpanel-browser", "telemetry is forbidden in WinX"],
  ["amplitude-js", "telemetry is forbidden in WinX"],
  ["google-analytics", "telemetry is forbidden in WinX"],
]);

interface Result {
  name: string;
  status: "ok" | "forbidden" | "unknown";
  reason?: string;
}

function classify(name: string): Result {
  if (FORBIDDEN.has(name)) {
    return { name, status: "forbidden", reason: FORBIDDEN.get(name) };
  }
  if (ALLOWED.has(name) || name.startsWith("@winxos/")) {
    return { name, status: "ok" };
  }
  return { name, status: "unknown", reason: "not in allow-list — needs review" };
}

const args = Bun.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log("Usage: bun winx-check-deps [path] [--json]");
  process.exit(0);
}

const jsonOut = args.includes("--json");
const targetDir = resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const pkgPath = join(targetDir, "package.json");

let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
try {
  pkg = JSON.parse(await readFile(pkgPath, "utf-8"));
} catch (err) {
  console.error(`winx-check-deps: cannot read ${pkgPath}: ${(err as Error).message}`);
  process.exit(2);
}

const deps = Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) });
const results = deps.map(classify);
const forbidden = results.filter((r) => r.status === "forbidden");
const unknown = results.filter((r) => r.status === "unknown");

if (jsonOut) {
  console.log(JSON.stringify({ results, forbidden, unknown }, null, 2));
} else {
  for (const r of results) {
    const mark = r.status === "ok" ? "✓" : r.status === "forbidden" ? "✗" : "⚠";
    const tag = r.status.toUpperCase().padEnd(9);
    console.log(`${mark} ${r.name.padEnd(36)} ${tag}${r.reason ? "— " + r.reason : ""}`);
  }
  console.log(
    `\n${results.length} deps · ${results.filter((r) => r.status === "ok").length} ok · ${unknown.length} unknown · ${forbidden.length} forbidden`,
  );
}

process.exit(forbidden.length > 0 ? 1 : 0);
