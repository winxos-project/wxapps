// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// i18n del SDK @winxos/ui (portado de @winxos/shell, ADR-0067). Provee I18nProvider
// + useI18n + catálogo base; cada app aporta su `catalog` y se fusiona. Permite que
// las apps usen el provider de @winxos/ui (WinxApp) sin depender del SDK viejo.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Locales con catálogo PROPIO (ADR-0067): es_ES (R0 por defecto), es_CA (català),
 * en_US, fr_FR, de_DE. Idiomas SIN catálogo (chino/árabe/japonés…) tienen
 * **cobertura por fallback**: se detectan y se sirven en el locale de respaldo más
 * cercano (en_US para CJK/árabe; es_ES para el resto), sin romper la UI.
 */
export type Locale = "es_ES" | "es_CA" | "en_US" | "fr_FR" | "de_DE";
export const LOCALES: Locale[] = ["es_ES", "es_CA", "en_US", "fr_FR", "de_DE"];
/** Idioma de respaldo último (R0). Toda clave ausente cae a español (ADR-0067). */
export const FALLBACK_LOCALE: Locale = "es_ES";
/** Idiomas reconocidos sin catálogo propio → fallback a en_US (CJK/árabe). */
export const FALLBACK_LANGS = ["zh", "ar", "ja", "ja_JP", "zh_CN", "zh_TW"] as const;

export type Messages = Record<string, string>;
/** Catálogo: locale → diccionario. Una app aporta el suyo y se fusiona con el base. */
export type Catalog = Partial<Record<Locale, Messages>>;

export function localeTag(locale: Locale): string {
  return locale.replace("_", "-");
}

const baseCatalog: Record<Locale, Messages> = {
  es_ES: {
    "window.minimize": "Minimizar", "window.maximize": "Maximizar",
    "window.restore": "Restaurar", "window.close": "Cerrar",
    "action.ok": "Aceptar", "action.cancel": "Cancelar", "action.apply": "Aplicar",
    "action.search": "Buscar", "action.retry": "Reintentar",
    "palette.title": "Paleta de comandos", "palette.placeholder": "Escribe un comando…",
    "palette.empty": "Sin resultados", "mode.toggle": "Cambiar tema claro/oscuro",
    "error.title": "Algo ha fallado", "error.reload": "Recargar",
  },
  en_US: {
    "window.minimize": "Minimize", "window.maximize": "Maximize",
    "window.restore": "Restore", "window.close": "Close",
    "action.ok": "OK", "action.cancel": "Cancel", "action.apply": "Apply",
    "action.search": "Search", "action.retry": "Retry",
    "palette.title": "Command palette", "palette.placeholder": "Type a command…",
    "palette.empty": "No results", "mode.toggle": "Toggle light/dark theme",
    "error.title": "Something went wrong", "error.reload": "Reload",
  },
  fr_FR: {
    "window.minimize": "Réduire", "window.maximize": "Agrandir",
    "window.restore": "Restaurer", "window.close": "Fermer",
    "action.ok": "OK", "action.cancel": "Annuler", "action.apply": "Appliquer",
    "action.search": "Rechercher", "action.retry": "Réessayer",
    "palette.title": "Palette de commandes", "palette.placeholder": "Tapez une commande…",
    "palette.empty": "Aucun résultat", "mode.toggle": "Basculer le thème clair/sombre",
    "error.title": "Une erreur s'est produite", "error.reload": "Recharger",
  },
  es_CA: {
    "window.minimize": "Minimitza", "window.maximize": "Maximitza",
    "window.restore": "Restaura", "window.close": "Tanca",
    "action.ok": "D'acord", "action.cancel": "Cancel·la", "action.apply": "Aplica",
    "action.search": "Cerca", "action.retry": "Reintenta",
    "palette.title": "Paleta d'ordres", "palette.placeholder": "Escriu una ordre…",
    "palette.empty": "Sense resultats", "mode.toggle": "Canvia el tema clar/fosc",
    "error.title": "Alguna cosa ha fallat", "error.reload": "Torna a carregar",
  },
  de_DE: {
    "window.minimize": "Minimieren", "window.maximize": "Maximieren",
    "window.restore": "Wiederherstellen", "window.close": "Schließen",
    "action.ok": "OK", "action.cancel": "Abbrechen", "action.apply": "Anwenden",
    "action.search": "Suchen", "action.retry": "Wiederholen",
    "palette.title": "Befehlspalette", "palette.placeholder": "Befehl eingeben…",
    "palette.empty": "Keine Ergebnisse", "mode.toggle": "Hell/Dunkel-Thema umschalten",
    "error.title": "Etwas ist schiefgelaufen", "error.reload": "Neu laden",
  },
};

export function localeFromLang(lang: string | undefined): Locale {
  const l = (lang ?? "").toLowerCase().replace("-", "_");
  // Catalán antes que español genérico (ca, ca_ES, es_CA).
  if (l.startsWith("ca") || l === "es_ca" || l.startsWith("es_ca")) return "es_CA";
  if (l.startsWith("de") || l.startsWith("ge")) return "de_DE"; // de_DE (alias "ge")
  if (l.startsWith("fr")) return "fr_FR";
  if (l.startsWith("es")) return "es_ES";
  if (l.startsWith("en")) return "en_US";
  // Idiomas reconocidos sin catálogo propio → fallback internacional (en_US).
  if (FALLBACK_LANGS.some((p) => l.startsWith(p))) return "en_US";
  return FALLBACK_LOCALE;
}

export function detectLocale(env?: Record<string, string | undefined>): Locale {
  if (typeof navigator !== "undefined" && navigator.language) return localeFromLang(navigator.language);
  const fromEnv = env?.["LC_ALL"] || env?.["LC_MESSAGES"] || env?.["LANG"];
  if (fromEnv) return localeFromLang(fromEnv);
  return FALLBACK_LOCALE;
}

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

interface I18nContextValue { locale: Locale; setLocale: (l: Locale) => void; t: TranslateFn; }
const I18nContext = createContext<I18nContextValue | null>(null);
const STORAGE_KEY = "winx.locale";

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function translate(merged: Record<Locale, Messages>, locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const template = merged[locale]?.[key] ?? merged[FALLBACK_LOCALE]?.[key] ?? key;
  return interpolate(template, vars);
}

export interface I18nProviderProps { catalog?: Catalog; initialLocale?: Locale; children: ReactNode; }

export function I18nProvider({ catalog, initialLocale, children }: I18nProviderProps): JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (initialLocale) return initialLocale;
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved && LOCALES.includes(saved)) return saved;
    }
    return detectLocale();
  });

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, l);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = localeTag(locale).split("-")[0]!;
  }, [locale]);

  const merged = useMemo<Record<Locale, Messages>>(() => {
    const out = {} as Record<Locale, Messages>;
    for (const l of LOCALES) out[l] = { ...baseCatalog[l], ...(catalog?.[l] ?? {}) };
    return out;
  }, [catalog]);

  const t = useCallback<TranslateFn>((key, vars) => translate(merged, locale, key, vars), [merged, locale]);
  const value = useMemo<I18nContextValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Hook de traducción. Fuera de provider devuelve un t() identidad (no rompe). */
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) return { locale: FALLBACK_LOCALE, setLocale: () => undefined, t: (key, vars) => interpolate(key, vars) };
  return ctx;
}
