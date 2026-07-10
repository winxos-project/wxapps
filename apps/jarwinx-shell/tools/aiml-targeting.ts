// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * aiml-targeting.ts — Propuesta de categorías AIML desde el log de targeting.
 *
 * Lee el registro LOCAL de frases que el AIML no resolvió (las que cayeron al
 * LLM) y emite, ordenadas por frecuencia, plantillas de <category> listas para
 * rellenar el <template>. Ayuda a "alimentar" el cerebro AIML con lo que la
 * gente pregunta de verdad (ROADMAP jarwinx-aiml §5).
 *
 * Uso:
 *   bun tools/aiml-targeting.ts [--limit N] [--min-count N]
 *   JARWINX_TARGETING_PATH=/ruta/targeting.jsonl bun tools/aiml-targeting.ts
 */

import { TargetingLog } from "../src/targeting.ts";

function argNum(flag: string, def: number): number {
  const i = process.argv.indexOf(flag);
  if (i >= 0 && process.argv[i + 1]) {
    const n = parseInt(process.argv[i + 1]!, 10);
    if (!Number.isNaN(n)) return n;
  }
  return def;
}

const limit = argNum("--limit", 30);
const minCount = argNum("--min-count", 1);

const log = new TargetingLog();
const cands = log.candidates({ limit, minCount });

if (cands.length === 0) {
  process.stdout.write("# No hay frases sin cubrir registradas todavía.\n");
  process.exit(0);
}

process.stdout.write(`<?xml version="1.0" encoding="UTF-8"?>\n<aiml version="2.0">\n`);
process.stdout.write(
  `  <!-- Candidatas a categoría (targeting). Rellena cada <template> y mueve\n` +
  `       las útiles a la base .aiml correspondiente. Ordenadas por frecuencia. -->\n\n`,
);
for (const c of cands) {
  const samples = c.samples.map((s) => `"${s}"`).join(", ");
  process.stdout.write(`  <!-- visto ${c.count}x — ejemplos: ${samples} -->\n`);
  process.stdout.write(
    `  <category><pattern>${c.norm.toUpperCase()}</pattern><template>TODO</template></category>\n\n`,
  );
}
process.stdout.write(`</aiml>\n`);
