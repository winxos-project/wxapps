// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Asociaciones por MIME al estilo FreeDesktop (ADR-0062 §EXP-4.1). En lugar del
// mapa JS de file-associations.ts (que se mantiene como tabla base de iconos),
// la asociación real usa tipos MIME (shared-mime-info) y el fichero del usuario
// mimeapps.list ([Default Applications] mime/type=app.desktop). Lógica pura y
// testeable; el `xdg-mime`/`xdg-open` reales los ejecuta el host.

import { extensionOf, type AppId } from "./file-associations.ts";

/** Mapa mínimo extensión → tipo MIME (shared-mime-info abreviado). */
const EXT_MIME: Readonly<Record<string, string>> = {
  txt: "text/plain", log: "text/plain", md: "text/markdown",
  json: "application/json", yaml: "application/yaml", yml: "application/yaml",
  toml: "application/toml", csv: "text/csv",
  sh: "application/x-shellscript",
  ts: "text/typescript", tsx: "text/typescript", js: "text/javascript",
  jsx: "text/javascript", css: "text/css", html: "text/html",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
  webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif",
  pdf: "application/pdf",
};

/** Resuelve el tipo MIME de un nombre de fichero por su extensión. */
export function mimeTypeOf(filename: string): string | undefined {
  const ext = extensionOf(filename);
  return ext ? EXT_MIME[ext] : undefined;
}

/** Modelo de mimeapps.list: por tipo MIME, la app por defecto (sin .desktop). */
export interface MimeApps {
  defaults: Record<string, AppId>;
}

const SECTION = "[Default Applications]";

/** Parsea un mimeapps.list (INI). Tolerante: ignora otras secciones/comentarios. */
export function parseMimeApps(text: string): MimeApps {
  const defaults: Record<string, AppId> = {};
  let inSection = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      inSection = line === SECTION;
      continue;
    }
    if (!inSection) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const mime = line.slice(0, eq).trim();
    const app = line.slice(eq + 1).trim().split(";")[0]!.replace(/\.desktop$/, "");
    if (mime && app) defaults[mime] = app;
  }
  return { defaults };
}

/** Serializa de vuelta a formato mimeapps.list (orden estable). */
export function serializeMimeApps(m: MimeApps): string {
  const lines = [SECTION];
  for (const mime of Object.keys(m.defaults).sort()) {
    lines.push(`${mime}=${m.defaults[mime]}.desktop`);
  }
  return `${lines.join("\n")}\n`;
}

/** App por defecto para un tipo MIME (override del usuario). */
export function defaultAppFor(m: MimeApps, mimeType: string): AppId | undefined {
  return m.defaults[mimeType];
}

/** Devuelve un nuevo MimeApps con la asociación cambiada ("Abrir con…"). */
export function setDefaultApp(m: MimeApps, mimeType: string, app: AppId): MimeApps {
  return { defaults: { ...m.defaults, [mimeType]: app } };
}
