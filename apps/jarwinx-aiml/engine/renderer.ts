// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * renderer.ts — Renderizado de plantillas AIML
 * Resuelve las etiquetas dentro de <template>:
 *   <star/> <star index="n"/>   → capturas del wildcard
 *   <bot name="..."/>           → predicados del bot
 *   <get name="..."/>           → variables de sesión
 *   <set name="...">..</set>    → asigna variable de sesión
 *   <random><li>..</li></random>→ elige una opción al azar
 *   <srai>..</srai>             → recursión simbólica (re-consulta)
 *   <uppercase> <lowercase> <sentence> <formal>
 *   <person> <person2> <gender> → intercambios de pronombre/género (es)
 *   <input/>                    → input del usuario del turno actual
 *   <oob><tool name="..">JSON</tool></oob> → intención de tool (se extrae)
 *
 * El renderizado de <srai> requiere una función de re-resolución que
 * inyecta el propio motor (evita dependencia circular).
 */

import { ToolIntent } from "./types";

export interface RenderContext {
  stars: string[];
  bot: Record<string, string>;
  session: Map<string, string>;
  /** Input normalizado del turno actual (para <input/>). */
  input?: string;
  /** Re-resuelve un input (para <srai>). Devuelve texto plano. */
  resolveSrai: (input: string) => string;
}

export interface RenderOutput {
  text: string;
  intents: ToolIntent[];
}

/** Renderiza una plantilla cruda a texto + intenciones de tool. */
export function render(template: string, ctx: RenderContext): RenderOutput {
  const intents: ToolIntent[] = [];

  // 1. Extraer y registrar los bloques <oob>...</oob> antes de nada.
  let work = template.replace(
    /<oob>([\s\S]*?)<\/oob>/gi,
    (_full, inner: string) => {
      extractTools(inner, ctx, intents);
      return ""; // el oob no produce texto hablado
    }
  );

  // 1b. <think>..</think> — ejecuta su contenido (p.ej. <set>) SIN producir
  //     texto hablado. Se renderiza recursivamente para aplicar efectos y se
  //     descarta la salida.
  work = work.replace(/<think>([\s\S]*?)<\/think>/gi, (_full, inner: string) => {
    render(inner, ctx); // efectos secundarios (set de sesión); salida descartada
    return "";
  });

  // 1c. <condition> — ramas según una variable de sesión/bot.
  //     Forma A: <condition name="x" value="y">texto</condition>
  //     Forma B: <condition name="x"><li value="y">..</li><li>default</li></condition>
  work = resolveConditions(work, ctx);

  // 2. Resolver <srai> (recursivo) — primero, porque puede contener todo.
  work = resolveSraiTags(work, ctx);

  // 2b. <sr/> ≡ <srai><star/></srai> — re-consulta el primer wildcard.
  work = work.replace(/<sr\s*\/>/gi, () => ctx.resolveSrai(ctx.stars[0] ?? ""));

  // 3. <random><li>..</li></random>
  work = work.replace(
    /<random>([\s\S]*?)<\/random>/gi,
    (_full, inner: string) => {
      const items = [...inner.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map((m) => m[1]);
      if (items.length === 0) return "";
      return items[Math.floor(Math.random() * items.length)];
    }
  );

  // 4. <star/> y <star index="n"/>
  work = work.replace(/<star\s*\/>/gi, () => ctx.stars[0] ?? "");
  work = work.replace(/<star\s+index\s*=\s*["'](\d+)["']\s*\/>/gi, (_f, n: string) => {
    return ctx.stars[parseInt(n, 10) - 1] ?? "";
  });

  // 5. <bot name="..."/>
  work = work.replace(/<bot\s+name\s*=\s*["']([^"']+)["']\s*\/>/gi, (_f, name: string) => {
    return ctx.bot[name] ?? "";
  });

  // 6. <set name="..">value</set> y <get name=".."/>
  work = work.replace(
    /<set\s+name\s*=\s*["']([^"']+)["']\s*>([\s\S]*?)<\/set>/gi,
    (_f, name: string, val: string) => {
      const clean = stripTags(val).trim();
      ctx.session.set(name, clean);
      return clean;
    }
  );
  work = work.replace(/<get\s+name\s*=\s*["']([^"']+)["']\s*\/>/gi, (_f, name: string) => {
    return ctx.session.get(name) ?? "";
  });

  // 6b. <person>..</person> — intercambia pronombres 1ª/2ª persona (es).
  work = work.replace(/<person>([\s\S]*?)<\/person>/gi, (_f, s: string) => swapPerson(s));

  // 6b-2. <person2>..</person2> — intercambia 1ª/3ª persona (es).
  work = work.replace(/<person2>([\s\S]*?)<\/person2>/gi, (_f, s: string) => swapPerson2(s));

  // 6b-3. <gender>..</gender> — intercambia género gramatical 3ª persona (es).
  work = work.replace(/<gender>([\s\S]*?)<\/gender>/gi, (_f, s: string) => swapGender(s));

  // 6b-4. <input/> y <input index="n"/> — el input del usuario de este turno.
  //       (Solo se soporta el turno actual; el histórico no se conserva.)
  work = work.replace(/<input(\s[^/>]*)?\/>/gi, () => ctx.input ?? "");

  // 6c. <date/> — fecha actual (locale es-ES). <date format="..."/> se ignora
  //     (formato libre no soportado) y cae al formato largo por defecto.
  work = work.replace(/<date(\s[^/>]*)?\/>/gi, () =>
    new Date().toLocaleDateString("es-ES", { weekday: "long", year: "numeric", month: "long", day: "numeric" })
  );

  // 7. Formato de texto.
  work = work.replace(/<uppercase>([\s\S]*?)<\/uppercase>/gi, (_f, s: string) => s.toUpperCase());
  work = work.replace(/<lowercase>([\s\S]*?)<\/lowercase>/gi, (_f, s: string) => s.toLowerCase());
  work = work.replace(/<sentence>([\s\S]*?)<\/sentence>/gi, (_f, s: string) => sentenceCase(s));
  work = work.replace(/<formal>([\s\S]*?)<\/formal>/gi, (_f, s: string) => titleCase(s));

  // 8. Limpiar etiquetas restantes y normalizar espacios.
  const text = decodeEntities(stripTags(work)).replace(/\s+/g, " ").trim();

  return { text, intents };
}

/** Resuelve <srai>..</srai> de dentro hacia fuera. */
function resolveSraiTags(input: string, ctx: RenderContext): string {
  const re = /<srai>([\s\S]*?)<\/srai>/i;
  let out = input;
  let guard = 0;
  while (re.test(out) && guard < 20) {
    out = out.replace(re, (_f, inner: string) => {
      const flat = render(inner, { ...ctx, resolveSrai: ctx.resolveSrai }).text;
      return ctx.resolveSrai(flat);
    });
    guard++;
  }
  return out;
}

/** Extrae <tool name="..">JSON</tool> de un bloque oob. */
function extractTools(inner: string, ctx: RenderContext, out: ToolIntent[]): void {
  const re = /<tool\s+name\s*=\s*["']([^"']+)["']\s*>([\s\S]*?)<\/tool>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    const tool = m[1];
    let jsonRaw = m[2];
    jsonRaw = jsonRaw.replace(/<star\s*\/>/gi, () => ctx.stars[0] ?? "");
    jsonRaw = jsonRaw.replace(/<star\s+index\s*=\s*["'](\d+)["']\s*\/>/gi, (_f, n: string) =>
      ctx.stars[parseInt(n, 10) - 1] ?? ""
    );
    jsonRaw = jsonRaw.replace(/<bot\s+name\s*=\s*["']([^"']+)["']\s*\/>/gi, (_f, name: string) =>
      ctx.bot[name] ?? ""
    );
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(jsonRaw.trim() || "{}");
    } catch {
      args = { _raw: jsonRaw.trim() };
    }
    out.push({ tool, args });
  }
}

/** Extrae el valor de un atributo de una cadena de atributos; null si falta. */
function attrAttr(attrs: string, key: string): string | null {
  const m = attrs.match(new RegExp(`${key}\\s*=\\s*["']([^"']*)["']`, "i"));
  return m ? m[1] : null;
}

/** Resuelve <condition> (formas A: name+value en el tag; B: ramas <li value=..>
 *  + <li> por defecto). El valor se busca en la sesión y, si no, en el bot. */
function resolveConditions(input: string, ctx: RenderContext): string {
  const re = /<condition\b([^>]*)>([\s\S]*?)<\/condition>/i;
  const lookup = (n: string) => ctx.session.get(n) ?? ctx.bot[n] ?? "";
  let out = input;
  let guard = 0;
  while (re.test(out) && guard < 20) {
    out = out.replace(re, (_f, attrs: string, inner: string) => {
      const name = attrAttr(attrs, "name");
      const value = attrAttr(attrs, "value");
      if (name && value !== null) return lookup(name) === value ? inner : "";
      const lis = [...inner.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)];
      let def: string | null = null;
      for (const li of lis) {
        const liName = attrAttr(li[1], "name") ?? name;
        const liValue = attrAttr(li[1], "value");
        if (liValue === null) { def = li[2]; continue; }
        if (liName && lookup(liName) === liValue) return li[2];
      }
      return def ?? "";
    });
    guard++;
  }
  return out;
}

/** Intercambia pronombres de 1ª/2ª persona (es-ES) para <person>. */
function swapPerson(s: string): string {
  const pairs: [string, string][] = [
    ["yo", "tú"], ["mí", "ti"], ["me", "te"], ["mi", "tu"], ["mis", "tus"],
    ["mío", "tuyo"], ["mía", "tuya"], ["conmigo", "contigo"],
    ["soy", "eres"], ["estoy", "estás"], ["tengo", "tienes"],
  ];
  return applyWordMap(s, pairs);
}

/** Intercambia 1ª↔3ª persona (es-ES) para <person2> (conservador). */
function swapPerson2(s: string): string {
  const pairs: [string, string][] = [
    ["yo", "él"], ["mí", "sí"], ["me", "se"], ["mi", "su"], ["mis", "sus"],
    ["mío", "suyo"], ["mía", "suya"], ["conmigo", "consigo"],
    ["soy", "es"], ["estoy", "está"], ["tengo", "tiene"], ["hago", "hace"],
  ];
  return applyWordMap(s, pairs);
}

/** Intercambia género gramatical de 3ª persona (es-ES) para <gender>.
 *  Conjunto conservador de palabras flexionadas; no toca artículos sueltos
 *  (la/el) para evitar corromper texto general. */
function swapGender(s: string): string {
  const pairs: [string, string][] = [
    ["él", "ella"], ["ellos", "ellas"],
    ["suyo", "suya"], ["suyos", "suyas"],
    ["hombre", "mujer"], ["chico", "chica"], ["chicos", "chicas"],
    ["niño", "niña"], ["niños", "niñas"], ["señor", "señora"], ["señores", "señoras"],
    ["novio", "novia"], ["novios", "novias"], ["esposo", "esposa"], ["marido", "mujer"],
    ["hijo", "hija"], ["hijos", "hijas"], ["hermano", "hermana"], ["hermanos", "hermanas"],
    ["amigo", "amiga"], ["amigos", "amigas"], ["padre", "madre"], ["padres", "madres"],
    ["abuelo", "abuela"], ["tío", "tía"], ["primo", "prima"], ["rey", "reina"],
  ];
  return applyWordMap(s, pairs);
}

/** Aplica un mapa bidireccional de palabras preservando mayúscula inicial. */
function applyWordMap(s: string, pairs: [string, string][]): string {
  const map = new Map<string, string>();
  for (const [a, b] of pairs) { map.set(a, b); map.set(b, a); }
  return s.replace(/[\wáéíóúñü]+/giu, (w) => {
    const rep = map.get(w.toLowerCase());
    if (!rep) return w;
    return w[0] === w[0].toUpperCase() ? rep.charAt(0).toUpperCase() + rep.slice(1) : rep;
  });
}

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, " ");
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x2019;/g, "’")
    .replace(/&#x201C;/g, "“")
    .replace(/&#x201D;/g, "”");
}

function sentenceCase(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

function titleCase(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
