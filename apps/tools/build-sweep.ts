// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// build-sweep — build-smoke de TODAS las apps Vite de apps/. Caza builds rotos por
// cambios transversales del SDK (@winxos/*): imports muertos, exports renombrados,
// regresiones de componentes compartidos. Tres regresiones reales se colaron así
// (NOTAS-INGENIERIA.md §9.55/§9.57/§9.58) por NO recompilar las apps tras tocar el SDK.
//
//   bun run tools/build-sweep.ts            # desde apps/
//   bun run tools/build-sweep.ts <appsDir>
//
// Sale con código 1 si alguna app falla (apto como gate de CI).

import { readdirSync, existsSync, readFileSync } from "fs";
import { join, resolve } from "path";

const APPS = resolve(process.argv[2] ?? join(import.meta.dir, ".."));
// Workspaces propios / no-Vite: el runtime, el SDK, intelligence (workspace aparte).
const SKIP = new Set(["SDK", "winx-jr", "intelligence", "node_modules", "tools"]);

const dirs = readdirSync(APPS, { withFileTypes: true }).filter(
  (d) => d.isDirectory() && !SKIP.has(d.name) && existsSync(join(APPS, d.name, "package.json")),
);

const viteApps: string[] = [];
for (const d of dirs) {
  try {
    const pkg = JSON.parse(readFileSync(join(APPS, d.name, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };
    if (/vite build/.test(pkg.scripts?.build ?? "")) viteApps.push(d.name);
  } catch {
    /* package.json ilegible: omitir */
  }
}

console.log(`build-sweep: ${viteApps.length} apps Vite en ${APPS}\n`);
const results: { app: string; ok: boolean; err?: string }[] = [];
for (const app of viteApps) {
  const proc = Bun.spawnSync([process.execPath, "run", "build"], {
    cwd: join(APPS, app),
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env },
  });
  const out = `${proc.stdout.toString()}${proc.stderr.toString()}`;
  const ok = /built in/.test(out) && proc.exitCode === 0;
  const err = ok
    ? undefined
    : out.match(
        /is not exported by[^\n]*|Could not resolve[^\n]*|error during build:[^\n]*|"[^"]+" is not exported[^\n]*/,
      )?.[0] ?? `exit ${proc.exitCode}`;
  results.push({ app, ok, err });
  console.log(`${ok ? "OK  " : "FAIL"} ${app}${err ? ` — ${err}` : ""}`);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n=== ${results.length - failed.length}/${results.length} OK · ${failed.length} FAIL ===`);
for (const f of failed) console.log(`FAIL ${f.app}: ${f.err}`);
process.exit(failed.length > 0 ? 1 : 0);
