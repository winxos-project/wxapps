// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Resolutor de iconos del shell/Files (docs/13b_Iconografia.md §7). Carga el
// manifiesto `icons/index.json` (generado por `icons/lib/build-index.mjs`) y
// resuelve, para una app / carpeta / archivo, la ruta del icono según el TEMA y el
// MODO, con fallback al default. PURO (lógica de strings) + un hook React que
// hace fetch del manifiesto una vez. Las rutas son relativas a la raíz del repo;
// `iconUrl()` les antepone el prefijo de assets servido (host: `/`; el SO puede
// fijarlo en `globalThis.__WINX_ICON_PREFIX`).

import { useEffect, useState } from "react";

export interface IconRecord {
  dir: string;
  themes: string[];
}
export interface IconIndex {
  default: string;
  modes: Record<string, string>;
  themeBase: Record<string, string>;
  themes: string[];
  apps: Record<string, IconRecord>;
  places: Record<string, IconRecord>;
  mimetypes: Record<string, IconRecord>;
  ext: Record<string, string>;
}

export interface IconResult {
  dir: string;
  png: string;
  svg: string;
  themed: boolean;
}
export interface IconOpts {
  theme?: string;
  mode?: string;
  size?: number;
}

export function fileExt(nameOrExt: string): string {
  const s = String(nameOrExt || "").toLowerCase().replace(/^\.+/, "");
  const i = s.lastIndexOf(".");
  return i >= 0 ? s.slice(i + 1) : s;
}

export interface IconResolver {
  mode: (m?: string) => string;
  app: (appId: string, opts?: IconOpts) => IconResult | null;
  place: (name: string, opts?: IconOpts) => IconResult | null;
  mime: (nameOrExt: string, opts?: IconOpts) => IconResult | null;
  extToCategory: (nameOrExt: string) => string;
}

export function createIconResolver(index: IconIndex): IconResolver {
  const DEFAULT = index.default;
  const toMode = (m?: string): string =>
    index.modes[m ?? ""] || (m === "high-contrast" ? "dark" : m || "standard");

  // Mapa por clave SANITIZADA (sin guiones/no-alfanum): el compositor entrega
  // app_id sin guiones (`jarwinxfiles`), pero el índice usa el dir (`jarwinx-files`).
  const sani = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const appBySani: Record<string, string> = {};
  for (const k of Object.keys(index.apps)) appBySani[sani(k)] = k;
  const resolveAppKey = (appId: string): string =>
    index.apps[appId] ? appId : appBySani[sani(appId)] ?? appId;

  function build(
    rec: IconRecord | undefined,
    kind: string,
    name: string,
    { theme, mode, size = 256 }: IconOpts = {},
  ): IconResult | null {
    if (!rec) return null;
    const mm = toMode(mode);
    const useTheme = !!theme && theme !== DEFAULT && rec.themes.includes(theme);
    const dir = useTheme ? `${index.themeBase[theme!]}/${kind}/${name}/${mm}` : `${rec.dir}/${mm}`;
    return { dir, png: `${dir}/${size}.png`, svg: `${dir}/icon.svg`, themed: useTheme };
  }

  const resolver: IconResolver = {
    mode: toMode,
    app(appId, opts) {
      const key = resolveAppKey(appId);
      return build(index.apps[key], "apps", key, opts);
    },
    place(name, opts) {
      return build(index.places[name], "places", name, opts);
    },
    extToCategory(nameOrExt) {
      return index.ext[fileExt(nameOrExt)] || "default";
    },
    mime(nameOrExt, opts) {
      const cat = resolver.extToCategory(nameOrExt);
      const has = !!index.mimetypes[cat];
      return build(index.mimetypes[cat] || index.mimetypes.default, "mimetypes", has ? cat : "default", opts);
    },
  };
  return resolver;
}

/** Prefijo de assets servidos. El runtime (winx-jr en el SO; winx-runtime en host)
 *  sirve los recursos del repo bajo `/usr/share/winx/` (mapea `icons/` y `apps/` a
 *  la raíz del repo). Sobreescribible con `globalThis.__WINX_ICON_PREFIX`. */
export function iconPrefix(): string {
  const p = (globalThis as { __WINX_ICON_PREFIX?: string }).__WINX_ICON_PREFIX;
  return typeof p === "string" ? p : "/usr/share/winx/";
}

/** Convierte una ruta del resolutor (relativa al repo) en URL servible. */
export function iconUrl(repoPath: string | undefined | null): string | null {
  if (!repoPath) return null;
  const base = iconPrefix();
  return `${base}${base.endsWith("/") ? "" : "/"}${repoPath}`.replace(/\/{2,}/g, "/");
}

let _cache: IconResolver | null = null;
let _loading: Promise<IconResolver | null> | null = null;

async function loadResolver(): Promise<IconResolver | null> {
  if (_cache) return _cache;
  if (_loading) return _loading;
  _loading = (async () => {
    try {
      const res = await fetch(iconUrl("icons/index.json") as string);
      if (!res.ok) return null;
      const index = (await res.json()) as IconIndex;
      _cache = createIconResolver(index);
      return _cache;
    } catch {
      return null;
    }
  })();
  return _loading;
}

export interface WinxAppearance {
  /** Tema de iconos activo (modern/classic/dark/matrix/neon). */
  iconTheme: string;
  /** Modo de icono efectivo (standard/light/dark) según el modo del tema. */
  iconMode: string;
}

/**
 * Hook: sigue el tema compartido (theme.get vía el bridge) y devuelve el tema de
 * iconos + el modo efectivo. Los consumidores (dock/Files) los pasan al resolutor
 * para reaccionar en vivo al cambio de iconografía. No-op fuera del runtime.
 */
export function useWinxAppearance(): WinxAppearance {
  const [st, setSt] = useState<WinxAppearance>({ iconTheme: "modern", iconMode: "standard" });
  useEffect(() => {
    const bridge = (globalThis as { __winxBridge?: { call: (m: string, p?: unknown) => Promise<unknown> } })
      .__winxBridge;
    if (!bridge) return;
    let alive = true;
    const tick = async (): Promise<void> => {
      try {
        const t = (await bridge.call("theme.get")) as { iconTheme?: unknown; mode?: unknown };
        if (!alive) return;
        const iconTheme = typeof t.iconTheme === "string" ? t.iconTheme : "modern";
        const iconMode =
          t.mode === "light" ? "light" : t.mode === "dark" || t.mode === "highContrast" ? "dark" : "standard";
        setSt((s) => (s.iconTheme === iconTheme && s.iconMode === iconMode ? s : { iconTheme, iconMode }));
      } catch {
        /* sin bridge/tema */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return st;
}

/**
 * Hook: carga `icons/index.json` una vez y devuelve el resolutor (o null hasta que
 * carga). Browser-safe; sin manifiesto (standalone) devuelve null y los consumidores
 * caen a su icono por defecto.
 */
export function useWinxIcons(): IconResolver | null {
  const [resolver, setResolver] = useState<IconResolver | null>(_cache);
  useEffect(() => {
    if (_cache) {
      setResolver(_cache);
      return;
    }
    let alive = true;
    void loadResolver().then((r) => {
      if (alive) setResolver(r);
    });
    return () => {
      alive = false;
    };
  }, []);
  return resolver;
}
