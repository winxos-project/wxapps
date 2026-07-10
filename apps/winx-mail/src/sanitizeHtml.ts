// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Saneo del HTML de correo (ADR-0068/ADR-0003 §EXP-9.1.3). Bloquea recursos
// remotos (anti-tracking: pixeles espía, imágenes externas), scripts y vectores
// activos. Sin DOM (regex sobre el markup); el render va en sandbox. Puro.

export interface SanitizeResult {
  html: string;
  /** Nº de recursos remotos bloqueados (para el aviso "mostrar imágenes"). */
  blocked: number;
}

const REMOTE = /\b(src|background)\s*=\s*(["'])(https?:|\/\/)[^"']*\2/gi;
const SCRIPTS = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const ACTIVE_TAGS = /<(iframe|object|embed|link|meta|base)\b[^>]*>/gi;
const ON_ATTRS = /\son[a-z]+\s*=\s*(["'])[\s\S]*?\1/gi;
const JS_URLS = /\b(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi;

/**
 * Sanea HTML de correo. Por defecto NO carga recursos remotos (opt-in mediante
 * `allowRemote`). Cuenta los recursos bloqueados.
 */
export function sanitizeEmailHtml(html: string, opts: { allowRemote?: boolean } = {}): SanitizeResult {
  let blocked = 0;
  let out = html
    .replace(SCRIPTS, "")
    .replace(ACTIVE_TAGS, "")
    .replace(ON_ATTRS, "")
    .replace(JS_URLS, "");

  if (!opts.allowRemote) {
    out = out.replace(REMOTE, (_m, attr: string) => {
      blocked++;
      return `data-blocked-${attr.toLowerCase()}="1"`;
    });
  }
  return { html: out, blocked };
}
