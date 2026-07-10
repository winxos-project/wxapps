// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// CLI del linter de política LEP (CI). Recorre el repo (TS/Rust), aplica `lintSource`
// y sale con código !=0 si hay infracciones. Uso: `bun bin/crypto-policy-lint.ts [root]`.

import { Glob } from "bun";
import { lintSource, type Violation } from "../src/lint.ts";

const root = process.argv[2] ?? ".";
const glob = new Glob("**/*.{ts,tsx,rs}");
const SKIP = /(^|[\\/])(node_modules|dist|target|\.git|build|archivo)([\\/]|$)/;

let files = 0;
let total = 0;
const findings: Array<{ path: string; v: Violation }> = [];

for await (const rel of glob.scan({ cwd: root, dot: false })) {
  if (SKIP.test(rel)) continue;
  files += 1;
  const text = await Bun.file(`${root}/${rel}`).text().catch(() => "");
  for (const v of lintSource(text, rel)) {
    findings.push({ path: rel, v });
    total += 1;
  }
}

for (const { path, v } of findings) {
  console.error(`${path}:${v.line}  [${v.rule}] ${v.message}`);
}
console.error(`[crypto-policy-lint] ${files} ficheros analizados · ${total} infracciones`);
process.exit(total > 0 ? 1 : 0);
