// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// build-wxapps.ts — workspace build for all WinX Tier 2 apps, with React DEDUPED.
//
// Replaces `bun run --filter '*' build` (per-app `bun build --target browser`),
// which resolved the app's `react` and the workspace SDK's (@winxos/ui, …) `react`
// to DIFFERENT physical copies (apps/node_modules/react vs apps/SDK/node_modules/
// react) → two React instances → null hooks dispatcher → every app crashed on its
// first useState and rendered nothing (the blank ISO panel). See
// winx-runtime/POC.md.
//
// UI apps (`--target browser`) are built with winx-runtime's buildWxapp() (single
// React + NODE_ENV=production). Non-UI service apps (`--target bun`, e.g.
// jarwinx-shell) keep their own build script unchanged.
//
//   bun run build-wxapps.ts            (build all)
//   bun run build-wxapps.ts winx-calc winx-paint   (build a subset)

import { readdirSync, existsSync, readFileSync } from "fs";
import { join, resolve } from "path";
import { buildWxapp } from "./winx-runtime/src/build-wxapp.ts";

const appsDir = import.meta.dir;
const only = process.argv.slice(2);

interface App { name: string; dir: string; build: string; ui: boolean; }

const apps: App[] = readdirSync(appsDir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(appsDir, e.name, "package.json")))
  .map((e) => {
    const dir = join(appsDir, e.name);
    let build = "";
    try { build = (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).scripts?.build) ?? ""; } catch { /* */ }
    const hasEntry = existsSync(join(dir, "src", "main.tsx")) || existsSync(join(dir, "src", "index.tsx"));
    const ui = /--target\s+browser/.test(build) || (hasEntry && !/--target\s+bun/.test(build));
    return { name: e.name, dir, build, ui };
  })
  .filter((a) => a.build && (only.length === 0 || only.includes(a.name)))
  .sort((a, b) => a.name.localeCompare(b.name));

if (apps.length === 0) { console.error("build-wxapps: no apps to build"); process.exit(2); }

let ok = 0, fail = 0, svc = 0, skip = 0;
const failures: string[] = [];

for (const app of apps) {
  // Empty stub (no source entry) — skip, not a failure.
  if (!existsSync(join(app.dir, "src", "main.tsx")) && !existsSync(join(app.dir, "src", "index.tsx")) && !existsSync(join(app.dir, "src", "main.ts"))) {
    console.log(`  ⊘ ${app.name} (no entry — stub, skipped)`); skip++; continue;
  }
  if (app.ui) {
    try {
      await buildWxapp({ appDir: app.dir, workspaceRoot: appsDir });
      console.log(`  ✓ ${app.name} (deduped)`);
      ok++;
    } catch (e) {
      // bun build no puede con ciertas apps (p.ej. winx-crea/Monaco usa imports
      // Vite `...?worker`). Fallback a su propio build (vite) antes de fallar.
      const own = existsSync(join(app.dir, "vite.config.ts")) || /vite\s+build/.test(app.build);
      const p = own ? Bun.spawnSync(["bun", "run", "build"], { cwd: app.dir, stdout: "ignore", stderr: "ignore" }) : null;
      if (p && p.exitCode === 0) { console.log(`  · ${app.name} (vite, own build — bun no aplica)`); svc++; }
      else { console.error(`  ✗ ${app.name}: ${String(e).split("\n")[0]}`); failures.push(app.name); fail++; }
    }
  } else {
    // Service/non-UI app — preserve its own build (e.g. --target bun).
    const p = Bun.spawnSync(["bun", "run", "build"], { cwd: app.dir, stdout: "ignore", stderr: "ignore" });
    if (p.exitCode === 0) { console.log(`  · ${app.name} (service, own build)`); svc++; }
    else { console.error(`  ✗ ${app.name} (service build failed)`); failures.push(app.name); fail++; }
  }
}

console.log(`\nbuild-wxapps: ${ok} UI deduped, ${svc} service, ${skip} skipped, ${fail} failed` +
  (failures.length ? ` — ${failures.join(", ")}` : ""));
process.exit(fail === 0 ? 0 : 1);
