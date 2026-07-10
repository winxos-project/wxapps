// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * validate-aki-manifest.ts — Validación cruzada wxapp.toml ↔ catálogo AKI real
 * (ROADMAP-INTELLIGENCE M1.3; mismo patrón que jarwinx-aiml/tools/validate-intents).
 *
 * Cruza los permisos `aki = [...]` y `autonomous_aki = [...]` del manifest de
 * intelligence contra el catálogo REAL del kernel (broker.rs::method_to_tool,
 * fuente de verdad, 43 tools v1.2).
 *
 * Salida: FAIL si el manifest declara tools inexistentes (invocarlas daría
 * method_not_found en runtime); WARN para autonomous_aki ⊄ aki.
 *
 * Ejecutar: bun tools/validate-aki-manifest.ts   (CI job aiml-validate-style)
 */

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = process.env["WINX_INTELLIGENCE_DIR"] ?? join(__dirname, "..");
const REPO_ROOT = process.env["WINX_REPO_ROOT"] ?? join(PKG_ROOT, "..", "..");
const MANIFEST = join(PKG_ROOT, "apps", "wxapps", "intelligence", "wxapp.toml");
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

/** Extrae el array TOML `key = [ ... ]` (strings) ignorando comentarios. */
function tomlStringArray(src: string, key: string): string[] {
  const m = new RegExp(`^${key}\\s*=\\s*\\[([\\s\\S]*?)\\]`, "m").exec(src);
  if (!m) return [];
  const body = (m[1] ?? "")
    .split("\n")
    .map((l) => l.replace(/#.*$/, ""))
    .join("\n");
  return [...body.matchAll(/"([^"]+)"/g)].map((x) => x[1] ?? "");
}

const catalog = akiCatalog();
const manifest = readFileSync(MANIFEST, "utf8");
const declared = tomlStringArray(manifest, "aki");
const autonomous = tomlStringArray(manifest, "autonomous_aki");

let fail = 0;
let warn = 0;

console.log(`catálogo AKI: ${catalog.size} tools · declaradas: ${declared.length} · autónomas: ${autonomous.length}\n`);

for (const tool of declared) {
  if (catalog.has(tool)) {
    console.log(`  OK   ${tool}`);
  } else {
    console.log(`  FAIL ${tool} — NO existe en el catálogo v1.2 (method_not_found en runtime)`);
    fail++;
  }
}

for (const tool of autonomous) {
  if (!declared.includes(tool)) {
    console.log(`  WARN autonomous_aki incluye ${tool} pero no está en aki=[...]`);
    warn++;
  }
}

// Deriva inversa: tools del catálogo de bajo control que quizá convenga
// declarar (informativo, no falla).
console.log(`\nRESULT: ${fail === 0 ? "PASS" : "FAIL"} (${fail} fallos, ${warn} avisos)`);
process.exit(fail === 0 ? 0 : 1);
