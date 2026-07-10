// SPDX-License-Identifier: MIT
// theme.* — tema/apariencia compartido entre procesos (panel, wallpaper, apps).
//
// El bus inter-app es in-process (no cruza procesos winx-jr separados), así que
// el tema se comparte vía un archivo JSON en el host. Cada consumidor (panel,
// wallpaper) llama theme.get() periódicamente; Settings llama theme.set(parcial).

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const THEME_PATH = "/var/lib/winx/theme.json";

export interface WinxTheme {
  accent: string;        // color de acento (hex)
  mode: "dark" | "light" | "highContrast";
  wallpaperBase: string; // color base del fondo (hex)
  wallpaperDeep: string; // color profundo del fondo (hex)
  wallpaper: string;     // ruta de la imagen de fondo (p.ej. /usr/share/backgrounds/winx/default.png)
  // Accesibilidad (ADR-0066) — propagadas a panel + apps vía applyA11y() del SDK.
  uiScale: number;             // factor de escala de UI (1.0 = 100%, rango 0.8–2.0)
  reduceMotion: boolean;       // desactiva animaciones/transiciones
  reduceTransparency: boolean; // desactiva blur/glass (backdrop-filter)
  // Iconografía (docs/13b §6) — tema de iconos activo (modern/classic/dark/matrix/neon).
  iconTheme: string;
  // Fecha y hora (ADR-0061) — fuente de verdad para el FORMATO del reloj/calendario
  // del panel. Se propaga en vivo por sondeo (onChange), evitando el caché de zona
  // de glibc en procesos ya arrancados. La hora del SISTEMA (apps nativas, logs) la
  // fija aparte Settings vía `timedatectl set-timezone`.
  timezone: string;    // IANA tz (p.ej. "Europe/Madrid"); "" = zona del runtime
  dateLocale: string;  // BCP-47 para nombres de día/mes (p.ej. "es-ES")
  clockFormat: "12h" | "24h";
}

const DEFAULT_THEME: WinxTheme = {
  accent: "#1f6feb",
  mode: "dark",
  wallpaperBase: "#0a0f1c",
  wallpaperDeep: "#060a14",
  wallpaper: "/usr/share/backgrounds/winx/default.png",
  uiScale: 1,
  reduceMotion: false,
  reduceTransparency: false,
  iconTheme: "modern",
  timezone: "Europe/Madrid",
  dateLocale: "es-ES",
  clockFormat: "24h",
};

async function readTheme(): Promise<WinxTheme> {
  try {
    const f = Bun.file(THEME_PATH);
    if (!(await f.exists())) return { ...DEFAULT_THEME };
    const raw = JSON.parse(await f.text());
    return { ...DEFAULT_THEME, ...(raw as Partial<WinxTheme>) };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

async function writeTheme(next: WinxTheme): Promise<void> {
  try {
    mkdirSync(dirname(THEME_PATH), { recursive: true });
  } catch { /* ya existe */ }
  await Bun.write(THEME_PATH, JSON.stringify(next, null, 2));
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "get":
      return readTheme();
    case "set": {
      const cur = await readTheme();
      const patch = params as Partial<WinxTheme>;
      const next: WinxTheme = {
        accent: typeof patch.accent === "string" ? patch.accent : cur.accent,
        mode: patch.mode ?? cur.mode,
        wallpaperBase:
          typeof patch.wallpaperBase === "string" ? patch.wallpaperBase : cur.wallpaperBase,
        wallpaperDeep:
          typeof patch.wallpaperDeep === "string" ? patch.wallpaperDeep : cur.wallpaperDeep,
        wallpaper:
          typeof patch.wallpaper === "string" ? patch.wallpaper : cur.wallpaper,
        uiScale:
          typeof patch.uiScale === "number" && Number.isFinite(patch.uiScale)
            ? Math.min(2, Math.max(0.8, patch.uiScale))
            : cur.uiScale,
        reduceMotion:
          typeof patch.reduceMotion === "boolean" ? patch.reduceMotion : cur.reduceMotion,
        reduceTransparency:
          typeof patch.reduceTransparency === "boolean"
            ? patch.reduceTransparency
            : cur.reduceTransparency,
        iconTheme: typeof patch.iconTheme === "string" ? patch.iconTheme : cur.iconTheme,
        timezone: typeof patch.timezone === "string" ? patch.timezone : cur.timezone,
        dateLocale: typeof patch.dateLocale === "string" ? patch.dateLocale : cur.dateLocale,
        clockFormat:
          patch.clockFormat === "12h" || patch.clockFormat === "24h"
            ? patch.clockFormat
            : cur.clockFormat,
      };
      await writeTheme(next);
      return next;
    }
    default:
      throw new Error(`Unknown theme method: theme.${fn}`);
  }
}
