// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * i18n (M7.4) — internacionalización ligera con **español por defecto** (R0).
 *
 * Evita la dependencia pesada de `react-i18next` en el bundle base: un diccionario
 * tipado + `t(key, vars)` cubren la UI. Idiomas: ES (default forzado), EN, FR.
 * El fallback siempre es ES si una clave falta en otro idioma.
 */

export type Locale = "es" | "en" | "fr";

export const DEFAULT_LOCALE: Locale = "es";
export const SUPPORTED_LOCALES: readonly Locale[] = ["es", "en", "fr"] as const;

/** Claves de traducción de la UI (extensible). */
export type TranslationKey =
  | "app.title"
  | "chat.placeholder"
  | "chat.send"
  | "tools.title"
  | "tools.approve"
  | "tools.reject"
  | "audio.upload"
  | "tasks.title"
  | "governance.title"
  | "metrics.title"
  | "confirm.l3.warning";

type Dict = Record<TranslationKey, string>;

const es: Dict = {
  "app.title": "Intelligence",
  "chat.placeholder": "Escribe un mensaje…",
  "chat.send": "Enviar",
  "tools.title": "Herramientas",
  "tools.approve": "Aprobar",
  "tools.reject": "Rechazar",
  "audio.upload": "Subir audio de reunión",
  "tasks.title": "Tareas",
  "governance.title": "Gobernanza",
  "metrics.title": "Métricas",
  "confirm.l3.warning": "Acción irreversible. ¿Confirmas?",
};

const en: Partial<Dict> = {
  "app.title": "Intelligence",
  "chat.placeholder": "Type a message…",
  "chat.send": "Send",
  "tools.title": "Tools",
  "tools.approve": "Approve",
  "tools.reject": "Reject",
  "audio.upload": "Upload meeting audio",
  "tasks.title": "Tasks",
  "governance.title": "Governance",
  "metrics.title": "Metrics",
  "confirm.l3.warning": "Irreversible action. Confirm?",
};

const fr: Partial<Dict> = {
  "app.title": "Intelligence",
  "chat.placeholder": "Écrivez un message…",
  "chat.send": "Envoyer",
  "tools.title": "Outils",
  "tools.approve": "Approuver",
  "tools.reject": "Rejeter",
  "audio.upload": "Téléverser l'audio de la réunion",
  "tasks.title": "Tâches",
  "governance.title": "Gouvernance",
  "metrics.title": "Métriques",
  "confirm.l3.warning": "Action irréversible. Confirmer ?",
};

const DICTS: Record<Locale, Partial<Dict>> = { es, en, fr };

/** Normaliza un código de idioma del navegador a un `Locale` soportado. */
export function resolveLocale(input?: string): Locale {
  if (!input) return DEFAULT_LOCALE;
  const base = input.toLowerCase().split("-")[0] as Locale;
  return SUPPORTED_LOCALES.includes(base) ? base : DEFAULT_LOCALE;
}

/** Crea un traductor para un locale (fallback a ES por R0). */
export function createTranslator(locale: Locale = DEFAULT_LOCALE) {
  return function t(key: TranslationKey, vars?: Record<string, string | number>): string {
    const fromLocale = DICTS[locale]?.[key];
    const template = fromLocale ?? es[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (_, k: string) =>
      k in vars ? String(vars[k]) : `{${k}}`,
    );
  };
}

/** Traductor por defecto (ES). */
export const t = createTranslator(DEFAULT_LOCALE);
