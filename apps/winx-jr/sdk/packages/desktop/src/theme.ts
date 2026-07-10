// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// theme.* — tema/apariencia compartido entre procesos (panel, wallpaper, apps).
// El host persiste el tema en un archivo JSON; el bus inter-app no cruza
// procesos, así que la sincronización en vivo se hace por sondeo (onChange).

import { call } from "./_bridge.ts";

export interface WinxTheme {
  accent: string;
  mode: "dark" | "light" | "highContrast";
  wallpaperBase: string;
  wallpaperDeep: string;
  wallpaper: string; // ruta de la imagen de fondo (/usr/share/backgrounds/winx/*.png)
  // Accesibilidad (ADR-0066) — aplicadas por applyA11y() de @winxos/ui.
  uiScale: number;             // factor de escala de UI (1.0 = 100%, rango 0.8–2.0)
  reduceMotion: boolean;       // desactiva animaciones/transiciones
  reduceTransparency: boolean; // desactiva blur/glass (backdrop-filter)
  // Iconografía (docs/13b §6) — tema de iconos (modern/classic/dark/matrix/neon).
  iconTheme: string;
  // Fecha y hora (ADR-0061) — formato del reloj/calendario del panel.
  timezone: string;    // IANA tz (p.ej. "Europe/Madrid"); "" = zona del runtime
  dateLocale: string;  // BCP-47 (p.ej. "es-ES")
  clockFormat: "12h" | "24h";
}

export async function get(): Promise<WinxTheme> {
  return call<WinxTheme>("theme.get");
}

export async function set(patch: Partial<WinxTheme>): Promise<WinxTheme> {
  return call<WinxTheme>("theme.set", patch);
}

/**
 * Observa cambios de tema por sondeo (el bus es in-process). Llama `cb` con el
 * tema inicial y cada vez que cambie. Devuelve una función para cancelar.
 */
export function onChange(cb: (t: WinxTheme) => void, intervalMs = 2000): () => void {
  let last = "";
  let alive = true;
  async function tick(): Promise<void> {
    if (!alive) return;
    try {
      const t = await get();
      const sig = JSON.stringify(t);
      if (sig !== last) {
        last = sig;
        cb(t);
      }
    } catch {
      /* host sin tema todavía */
    }
  }
  void tick();
  const h = setInterval(() => void tick(), intervalMs);
  return () => {
    alive = false;
    clearInterval(h);
  };
}
