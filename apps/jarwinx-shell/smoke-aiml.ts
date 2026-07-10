// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * smoke-aiml.ts — Smoke test de la capa AIML pre-LLM (src/aiml_layer.ts).
 *
 * Ejecutar con: bun smoke-aiml.ts  (o npx tsx smoke-aiml.ts)
 * Sin dependencias externas: usa un AkiClient falso. Verifica que:
 *  1. La capa carga todas las bases de conocimiento de jarwinx-aiml (núcleo + corpus).
 *  2. Un comando conocido se resuelve por AIML (sin LLM).
 *  3. Una consulta desconocida devuelve null (fall-through al LLM).
 */

import { createAimlLayer } from "./src/aiml_layer.ts";

async function main(): Promise<void> {
  const fakeAki = {
    callTool: async (c: { tool: string; params: Record<string, unknown> }) => ({
      tool: c.tool,
      success: true,
      output: {},
    }),
  };

  // biome-ignore lint/suspicious/noExplicitAny: fake client for smoke test only
  const layer = createAimlLayer(fakeAki as any, null);
  if (!layer) {
    console.error("FAIL: AIML layer no cargó las bases de conocimiento");
    process.exit(1);
  }

  const handled = await layer.tryRoute("hola");
  const fallthrough = await layer.tryRoute(
    "explica la termodinámica cuántica de agujeros negros",
  );

  const ok1 = handled !== null && handled.length > 0;
  const ok2 = fallthrough === null;
  console.log(`AIML resuelve "hola": ${ok1 ? "OK" : "FAIL"} → ${JSON.stringify(handled)}`);
  console.log(`Fall-through al LLM: ${ok2 ? "OK" : "FAIL"}`);
  process.exit(ok1 && ok2 ? 0 : 1);
}

main();
