// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/** Locales soportados (ADR-0067): es_ES (R0 por defecto) + en_US + fr_FR. */
export type Locale = "es_ES" | "en_US" | "fr_FR";

export const LOCALES: Locale[] = ["es_ES", "en_US", "fr_FR"];

/** Idioma de respaldo (R0). Toda clave ausente cae a español (ADR-0067). */
export const FALLBACK_LOCALE: Locale = "es_ES";

/** Diccionario plano clave → texto. */
export type Messages = Record<string, string>;

/** Catálogo: locale → diccionario. Una app aporta el suyo y se fusiona con el base. */
export type Catalog = Partial<Record<Locale, Messages>>;

/** Etiqueta BCP-47 para Intl (es_ES → "es-ES"). */
export function localeTag(locale: Locale): string {
  return locale.replace("_", "-");
}

/** Cadenas comunes del shell (botones de ventana, acciones genéricas, paleta). */
const baseCatalog: Record<Locale, Messages> = {
  es_ES: {
    "window.minimize": "Minimizar",
    "window.maximize": "Maximizar",
    "window.restore": "Restaurar",
    "window.close": "Cerrar",
    "action.ok": "Aceptar",
    "action.cancel": "Cancelar",
    "action.apply": "Aplicar",
    "action.search": "Buscar",
    "action.retry": "Reintentar",
    "palette.title": "Paleta de comandos",
    "palette.placeholder": "Escribe un comando…",
    "palette.empty": "Sin resultados",
    "mode.toggle": "Cambiar tema claro/oscuro",
    "error.title": "Algo ha fallado",
    "error.reload": "Recargar",
  },
  en_US: {
    "window.minimize": "Minimize",
    "window.maximize": "Maximize",
    "window.restore": "Restore",
    "window.close": "Close",
    "action.ok": "OK",
    "action.cancel": "Cancel",
    "action.apply": "Apply",
    "action.search": "Search",
    "action.retry": "Retry",
    "palette.title": "Command palette",
    "palette.placeholder": "Type a command…",
    "palette.empty": "No results",
    "mode.toggle": "Toggle light/dark theme",
    "error.title": "Something went wrong",
    "error.reload": "Reload",
  },
  fr_FR: {
    "window.minimize": "Réduire",
    "window.maximize": "Agrandir",
    "window.restore": "Restaurer",
    "window.close": "Fermer",
    "action.ok": "OK",
    "action.cancel": "Annuler",
    "action.apply": "Appliquer",
    "action.search": "Rechercher",
    "action.retry": "Réessayer",
    "palette.title": "Palette de commandes",
    "palette.placeholder": "Tapez une commande…",
    "palette.empty": "Aucun résultat",
    "mode.toggle": "Basculer le thème clair/sombre",
    "error.title": "Une erreur s'est produite",
    "error.reload": "Recharger",
  },
};

/** Mapea una etiqueta de idioma (navigator.language / LANG) a un Locale soportado. */
export function localeFromLang(lang: string | undefined): Locale {
  const l = (lang ?? "").toLowerCase();
  if (l.startsWith("fr")) return "fr_FR";
  if (l.startsWith("en")) return "en_US";
  if (l.startsWith("es")) return "es_ES";
  return FALLBACK_LOCALE;
}

/** Detecta el locale preferido (navegador o variable de entorno); cae a es_ES. */
export function detectLocale(env?: Record<string, string | undefined>): Locale {
  if (typeof navigator !== "undefined" && navigator.language) {
    return localeFromLang(navigator.language);
  }
  const fromEnv = env?.["LC_ALL"] || env?.["LC_MESSAGES"] || env?.["LANG"];
  if (fromEnv) return localeFromLang(fromEnv);
  return FALLBACK_LOCALE;
}

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: TranslateFn;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "winx.locale";

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in vars ? String(vars[name]) : m,
  );
}

/** Resuelve una traducción con respaldo a es_ES y, por último, a la clave. */
export function translate(
  merged: Record<Locale, Messages>,
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const template = merged[locale]?.[key] ?? merged[FALLBACK_LOCALE]?.[key] ?? key;
  return interpolate(template, vars);
}

export interface I18nProviderProps {
  /** Catálogo específico de la app; se fusiona sobre el catálogo base del shell. */
  catalog?: Catalog;
  /** Locale inicial forzado (sobreescribe la detección/persistencia). */
  initialLocale?: Locale;
  children: ReactNode;
}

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
    if (typeof document !== "undefined") {
      document.documentElement.lang = localeTag(locale).split("-")[0]!;
    }
  }, [locale]);

  const merged = useMemo<Record<Locale, Messages>>(() => {
    const out = {} as Record<Locale, Messages>;
    for (const l of LOCALES) out[l] = { ...baseCatalog[l], ...(catalog?.[l] ?? {}) };
    return out;
  }, [catalog]);

  const t = useCallback<TranslateFn>(
    (key, vars) => translate(merged, locale, key, vars),
    [merged, locale],
  );

  const value = useMemo<I18nContextValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Hook de traducción. Fuera de provider devuelve un t() identidad (no rompe tests). */
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: FALLBACK_LOCALE,
      setLocale: () => undefined,
      t: (key, vars) => interpolate(key, vars),
    };
  }
  return ctx;
}
