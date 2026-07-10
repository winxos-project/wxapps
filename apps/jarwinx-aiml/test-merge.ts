// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * test-merge.ts — Validación del corpus fusionado (JarWinX + ALEXIA).
 * Carga TODAS las bases de knowledge/ y comprueba:
 *  - Compatibilidad de carga (sin errores de parseo, nº de categorías).
 *  - Comandos e identidad de JarWinX (no regresión).
 *  - Conocimiento conversacional importado (emociones, profesiones, etc.).
 *  - Voz neutra (sin auto-referencia femenina).
 *  - Sin interrogatorio proactivo (askquestion desactivado).
 *  - Acentos/ñ alineados con la normalización de entrada.
 *  - Contexto <that> multi-turno (flujos guiados de WinX).
 *  - El caso impredecible delega en el LLM (matched=false).
 *
 * Ejecuta cada caso desde una instancia LIMPIA salvo los marcados como
 * multi-turno, que comparten contexto.
 */
import * as fs from "fs";
import * as path from "path";
import { buildEngine, preLlmRoute } from "./integration/jarwinx-aiml-layer";

const kdir = path.join(process.cwd(), "knowledge");
const sources: Record<string, string> = {};
for (const f of fs.readdirSync(kdir)) {
  if (f.endsWith(".aiml")) sources[f.replace(/\.aiml$/, "")] = fs.readFileSync(path.join(kdir, f), "utf8");
}

function fresh() {
  return buildEngine(sources, { name: "JarWinX", os: "WinXOS", version: "1.0" });
}

const engine = fresh();
console.log(`Archivos: ${Object.keys(sources).length}  Categorías cargadas: ${engine.categoryCount}\n`);

type Check = (text: string, handled: boolean) => boolean;
const handled: Check = (_t, h) => h;
const llm: Check = (_t, h) => !h;
const contains = (sub: string): Check => (t) => t.toLowerCase().includes(sub.toLowerCase());
const lacks = (sub: string): Check => (t) => !t.toLowerCase().includes(sub.toLowerCase());
const all = (...cs: Check[]): Check => (t, h) => cs.every((c) => c(t, h));

// Casos de un turno: [input, etiqueta, comprobación]
const cases: Array<[string, string, Check]> = [
  // --- No regresión: comandos e identidad de JarWinX ---
  ["abre el navegador", "comando wildcard", handled],
  ["estado del sistema", "comando exacto", handled],
  ["¿cuánta memoria queda?", "acentos+puntuación", handled],
  ["haz una captura de pantalla", "captura", handled],
  ["¿cómo te llamas?", "identidad", all(handled, contains("JarWinX"))],
  ["quién eres", "identidad larga", handled],
  ["¿estás en la nube?", "privacidad", handled],
  ["qué es aki", "faq", handled],

  // --- Small talk fusionado (gana la voz JarWinX en colisión) ---
  ["hola", "saludo", handled],
  ["buenos días", "saludo", handled],
  ["gracias", "cortesía", handled],
  ["adiós", "despedida", handled],

  // --- Conocimiento conversacional importado de ALEXIA ---
  ["estoy triste", "emoción (estadoAnimo)", handled],
  ["tengo miedo", "emoción miedo", handled],
  ["soy programador", "profesión (work *)", handled],
  ["soy de españa", "nacionalidad (ñ→N)", handled],
  ["tengo 30 años", "edad (captura)", handled],
  ["cuál es tu signo", "astrología", handled],
  ["eres tonto", "insulto/atributo", handled],
  ["estás cansado", "estado del bot", handled],

  // --- Voz neutra: identidad de género ---
  ["eres una chica", "voz neutra", all(handled, lacks("soy una chica"))],

  // --- Conocimiento WinX (importado + enriquecido) ---
  ["arquitectura winx", "tiers", all(handled, contains("tier"))],
  ["como instalo una app", "paquetes", handled],
  ["atajos de teclado", "atajos", handled],
  ["que es jarwinx", "asistente", handled],

  // --- Debe ir al LLM (sin catch-all que lo bloquee) ---
  ["pregunta totalmente impredecible sobre filosofía cuántica", "→LLM", llm],
  ["explícame la integral de superficie de un campo vectorial", "→LLM", llm],
];

let passed = 0;
for (const [input, label, check] of cases) {
  const e = fresh(); // turno limpio (sin contexto <that>)
  const r = preLlmRoute(e, input);
  const ok = check(r.text, r.handled);
  const tag = r.handled ? `AIML(${r.score.toFixed(2)})` : "→LLM";
  console.log(`${ok ? "✓" : "✗"} [${tag.padEnd(10)}] "${input}"  — ${label}`);
  if (!ok) console.log(`     resp: ${r.text || "(sin respuesta)"}`);
  if (ok) passed++;
}

// --- Multi-turno: contexto <that> (flujo guiado de WinX) ---
console.log("\n--- Flujos multi-turno (<that>) ---");
function turn(e: ReturnType<typeof fresh>, input: string): string {
  return preLlmRoute(e, input).text;
}
let multiPass = 0;
const m = fresh();
const t1 = turn(m, "que es winx");
console.log(`  U: que es winx\n  B: ${t1.slice(0, 90)}...`);
const t2 = turn(m, "si"); // debe encadenar a arquitectura por <that>
const okFlow = /tier|capa|kernel/i.test(t2);
console.log(`  U: si\n  B: ${t2.slice(0, 90)}...  ${okFlow ? "✓ encadenó por <that>" : "✗ no encadenó"}`);
if (okFlow) multiPass++;

// "si" SIN contexto previo → small talk neutro ("De acuerdo"), NO arquitectura
const m2 = fresh();
const tSolo = turn(m2, "si");
const okSolo = !/tier|arquitectura/i.test(tSolo);
console.log(`  U(sin contexto): si\n  B: ${tSolo}  ${okSolo ? "✓ no dispara flujo" : "✗ disparó flujo sin contexto"}`);
if (okSolo) multiPass++;

// Interrogatorio: tras dar el nombre NO debe preguntar edad/zodíaco
const m3 = fresh();
turn(m3, "hola");
const tName = turn(m3, "me llamo Xavier");
const okNoInterrog = !/cuántos años|zodíaco|en qué trabajas|de qué país/i.test(tName);
console.log(`  U: me llamo Xavier\n  B: ${tName}  ${okNoInterrog ? "✓ sin interrogatorio" : "✗ interrogó"}`);
if (okNoInterrog) multiPass++;

console.log(`\nResultado un turno: ${passed}/${cases.length}`);
console.log(`Resultado multi-turno: ${multiPass}/3`);
console.log(`TOTAL: ${passed + multiPass}/${cases.length + 3}`);
