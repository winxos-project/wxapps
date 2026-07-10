// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * test.ts — Validación del motor JarWinX-AIML
 * Carga las 4 bases reales y ejecuta casos representativos.
 */
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { buildEngine, preLlmRoute, createAimlTool } from "./integration/jarwinx-aiml-layer";

const kdir = path.join(__dirname, "knowledge");
const sources: Record<string, string> = {
  comandos: fs.readFileSync(path.join(kdir, "comandos.aiml"), "utf8"),
  personalidad: fs.readFileSync(path.join(kdir, "personalidad.aiml"), "utf8"),
  faq: fs.readFileSync(path.join(kdir, "faq.aiml"), "utf8"),
  smalltalk: fs.readFileSync(path.join(kdir, "smalltalk.aiml"), "utf8"),
};

const engine = buildEngine(sources, { name: "JarWinX", os: "WinXOS", version: "1.0" });
console.log(`\nCategorías cargadas: ${engine.categoryCount}\n`);

const cases: Array<[string, string]> = [
  ["abre el navegador", "comando con wildcard"],
  ["ABRIR firefox", "sinónimo via srai"],
  ["cierra el editor", "comando cerrar"],
  ["estado del sistema", "comando exacto"],
  ["¿cuánta memoria queda?", "acentos+puntuación"],
  ["sube el volumen", "audio"],
  ["recuérdame comprar pan", "recordatorio con captura"],
  ["activa el modo oscuro", "tema"],
  ["¿qué hora es?", "tiempo"],
  ["¿cómo te llamas?", "identidad/bot"],
  ["quién eres", "identidad larga"],
  ["¿estás en la nube?", "privacidad"],
  ["qué es aki", "faq"],
  ["hola", "smalltalk random"],
  ["gracias", "cortesía random"],
  ["cuéntame un chiste", "humor"],
  ["adiós", "despedida"],
  ["pregunta totalmente impredecible sobre filosofía cuántica", "debe ir al LLM"],
];

let passed = 0;
for (const [input, label] of cases) {
  const r = preLlmRoute(engine, input);
  const tag = r.handled ? `AIML(${r.score.toFixed(2)})` : "→LLM";
  const intents = r.intents.length
    ? "  tools=[" + r.intents.map((i) => i.tool + ":" + JSON.stringify(i.args)).join(", ") + "]"
    : "";
  console.log(`[${tag.padEnd(11)}] "${input}"\n   ${r.text || "(sin respuesta)"}${intents}`);
  // Heurística de validación: el último caso debe ir al LLM; el resto, a AIML.
  const expectLlm = label.includes("LLM");
  if (expectLlm ? !r.handled : r.handled) passed++;
  else console.log(`   !! FALLO esperado: ${label}`);
  console.log();
}

console.log(`\nResultado: ${passed}/${cases.length} casos correctos`);

// Probar la tool MCP
const tool = createAimlTool(engine);
console.log(`\nTool MCP registrada: "${tool.name}"`);
(async () => {
  const out = await tool.handler({ text: "haz una captura de pantalla" });
  console.log("Salida tool MCP:", out.content[0].text);
})();
