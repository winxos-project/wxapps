// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * validate-intents.ts — Valida los intents de knowledge/*.aiml contra el
 * catálogo AKI REAL (ROADMAP §6.4b).
 *
 * Comprueba:
 *  1. Todo `<tool name="X">` usado en knowledge/ tiene ruta en intent-router.
 *  2. Toda tool AKI real referenciada por las rutas existe en el catálogo
 *     v1.2, parseado de kernel/aki/src/broker.rs::method_to_tool (fuente de
 *     verdad — si el catálogo cambia, este test lo detecta).
 *  3. Las rutas `unsupported` se reportan como WARN (no fallo): documentan
 *     huecos del catálogo pendientes de ADR.
 *
 * Ejecutar: bun tools/validate-intents.ts (o node tras transpilar; CI job
 * aiml-validate). Exit 0 = OK, 1 = intents sin ruta o tools inexistentes.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTES, realToolsFor } from "../integration/intent-router.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
// WINX_REPO_ROOT permite ejecutar el script transpilado fuera del árbol.
const PKG_ROOT = process.env["WINX_AIML_DIR"] ?? join(__dirname, "..");
const REPO_ROOT = process.env["WINX_REPO_ROOT"] ?? join(PKG_ROOT, "..", "..");
const KNOWLEDGE = join(PKG_ROOT, "knowledge");
const BROKER_RS = join(REPO_ROOT, "kernel", "aki", "src", "broker.rs");

function akiCatalog(): Set<string> {
  const src = readFileSync(BROKER_RS, "utf8");
  const out = new Set<string>();
  for (const m of src.matchAll(/"([a-z]+\.[a-z_]+)"\s*=>\s*Some\(ToolId::/g)) {
    out.add(m[1] ?? "");
  }
  if (out.size === 0) throw new Error(`catálogo vacío — ¿cambió ${BROKER_RS}?`);
  return out;
}

function aimlIntents(): Map<string, string[]> {
  const uses = new Map<string, string[]>();
  for (const f of readdirSync(KNOWLEDGE).filter((f) => f.endsWith(".aiml"))) {
    const src = readFileSync(join(KNOWLEDGE, f), "utf8");
    for (const m of src.matchAll(/<tool name="([^"]+)"/g)) {
      const name = m[1] ?? "";
      if (name === "NOMBRE_TOOL") continue; // ejemplo de la cabecera
      const files = uses.get(name) ?? [];
      if (!files.includes(f)) files.push(f);
      uses.set(name, files);
    }
  }
  return uses;
}

const catalog = akiCatalog();
const intents = aimlIntents();
let fail = 0;
let warn = 0;

console.log(`catálogo AKI: ${catalog.size} tools (broker.rs) · intents en knowledge/: ${intents.size}`);

for (const [intent, files] of [...intents.entries()].sort()) {
  const route = ROUTES[intent];
  if (!route) {
    console.log(`  FAIL ${intent} — sin ruta en intent-router.ts (${files.join(", ")})`);
    fail++;
    continue;
  }
  if (route.kind === "unsupported") {
    console.log(`  WARN ${intent} — unsupported: ${route.reason}`);
    warn++;
    continue;
  }
  const real = route.kind === "local" ? [] : realToolsFor(intent);
  const missing = real.filter((t) => !catalog.has(t));
  if (missing.length > 0) {
    console.log(`  FAIL ${intent} — tools fuera de catálogo: ${missing.join(", ")}`);
    fail++;
  } else {
    const via = route.kind === "local" ? "local" : real.join("+");
    console.log(`  OK   ${intent} → ${via}`);
  }
}

// Rutas declaradas que ya no usa ninguna base (deriva inversa).
for (const declared of Object.keys(ROUTES)) {
  if (!intents.has(declared)) {
    console.log(`  WARN ruta sin uso en knowledge/: ${declared}`);
    warn++;
  }
}

console.log(`\nRESULT: ${fail === 0 ? "PASS" : "FAIL"} (${fail} fallos, ${warn} avisos)`);
process.exit(fail === 0 ? 0 : 1);
