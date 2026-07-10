// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * parser.ts — Parser de archivos .aiml
 * Sin dependencias externas: usa un parser XML mínimo suficiente
 * para el subconjunto AIML que empleamos (category, pattern, template,
 * that, topic, srai, random, li, oob, tool, star, bot, get, set).
 *
 * Para producción en winx-jr se puede sustituir por un parser DOM real
 * (p.ej. el WHATWG DOMParser disponible en el runtime). Aquí usamos
 * un parser propio para mantener el motor autocontenido y testeable.
 */

import { AimlCategory, normalize } from "./types";

/** Extrae el contenido de la primera etiqueta <tag>...</tag> encontrada. */
function innerXml(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1] : null;
}

/** Extrae todos los bloques <tag>...</tag>. */
function allBlocks(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) out.push(m[0]);
  return out;
}

/** Elimina comentarios XML <!-- ... -->. */
function stripComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, "");
}

/**
 * parseAiml — Convierte el texto de un archivo .aiml en categorías.
 * Soporta <topic name="..."> envolviendo categorías, y el bloque
 * <that> dentro de <pattern> o como elemento hermano.
 */
export function parseAiml(aimlText: string): AimlCategory[] {
  const text = stripComments(aimlText);
  const categories: AimlCategory[] = [];

  // Detectar topics que envuelven categorías.
  // Recorremos el documento marcando el topic activo.
  const topicRe = /<topic\b[^>]*name\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/topic>/gi;
  const consumed: Array<[number, number]> = [];
  let tm: RegExpExecArray | null;

  while ((tm = topicRe.exec(text)) !== null) {
    const topicName = normalize(tm[1]);
    const body = tm[2];
    for (const block of allBlocks(body, "category")) {
      const cat = parseCategoryBlock(block, topicName);
      if (cat) categories.push(cat);
    }
    consumed.push([tm.index, tm.index + tm[0].length]);
  }

  // Categorías fuera de cualquier topic.
  // Reconstruimos el texto sin los topics ya consumidos.
  let outside = text;
  for (let i = consumed.length - 1; i >= 0; i--) {
    const [s, e] = consumed[i];
    outside = outside.slice(0, s) + outside.slice(e);
  }
  for (const block of allBlocks(outside, "category")) {
    const cat = parseCategoryBlock(block, undefined);
    if (cat) categories.push(cat);
  }

  return categories;
}

function parseCategoryBlock(
  block: string,
  topic: string | undefined
): AimlCategory | null {
  const patternRaw = innerXml(block, "pattern");
  const templateRaw = innerXml(block, "template");
  if (patternRaw === null || templateRaw === null) return null;

  // <that> puede aparecer como hermano de <pattern>.
  const thatRaw = innerXml(block, "that");

  return {
    pattern: normalize(stripTags(patternRaw)),
    template: templateRaw.trim(),
    that: thatRaw ? normalize(stripTags(thatRaw)) : undefined,
    topic,
  };
}

/** Quita etiquetas dejando solo texto (para patrones). Conserva '*' y '_'. */
function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
