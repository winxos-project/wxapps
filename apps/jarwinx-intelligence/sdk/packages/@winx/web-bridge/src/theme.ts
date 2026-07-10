// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useState, useEffect } from "react";
import { runtime } from "./runtime";
import type { WinXThemeTokens } from "./types";

/** Tema por defecto (modo claro, paleta WinX estándar). */
const DEFAULT_THEME: WinXThemeTokens = {
  colorScheme: "light",
  colorPrimary: "#0078D4",
  colorSecondary: "#605E5C",
  colorBackground: "#F3F3F3",
  colorSurface: "#FFFFFF",
  colorOnPrimary: "#FFFFFF",
  colorError: "#D32F2F",
  fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  borderRadius: 6,
};

/**
 * Hook React que devuelve los tokens del tema WinX activo.
 *
 * - En modo nativo: lee el tema del compositor WinX localmente.
 * - En modo web: GET /api/theme y se suscribe a actualizaciones vía WebSocket.
 * - En desarrollo (WINX_DEV_MOCK=1 o sin servidor): devuelve DEFAULT_THEME.
 */
export function useWinXTheme(): WinXThemeTokens {
  const [theme, setTheme] = useState<WinXThemeTokens>(DEFAULT_THEME);

  useEffect(() => {
    if (runtime === "native") {
      // En nativo el runtime inyecta los tokens directamente.
      // Por ahora usamos el default (se reemplaza con el hook nativo real).
      return;
    }

    // Modo web: intentar obtener el tema del servidor JarWinX.
    const jarwinxUrl =
      typeof process !== "undefined"
        ? (process.env as Record<string, string | undefined>)["JARWINX_SERVER_URL"] ?? ""
        : "";

    if (!jarwinxUrl && !isDev()) {
      return;
    }

    const base = jarwinxUrl || "https://localhost:18443";

    let ws: WebSocket | null = null;
    let aborted = false;

    async function fetchTheme(): Promise<void> {
      try {
        const res = await fetch(`${base}/api/theme`);
        if (!res.ok) return;
        const data = (await res.json()) as WinXThemeTokens;
        if (!aborted) setTheme(data);
      } catch {
        // Servidor no disponible → mantener tema por defecto
      }
    }

    function subscribeEvents(): void {
      const wsUrl = base.replace(/^http/, "ws") + "/api/events";
      ws = new WebSocket(wsUrl);

      ws.onmessage = (event: MessageEvent<string>) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            payload?: WinXThemeTokens;
          };
          if (msg.type === "theme.changed" && msg.payload) {
            setTheme(msg.payload);
          }
        } catch {
          // mensaje malformado, ignorar
        }
      };

      ws.onerror = () => {
        ws = null;
      };
    }

    void fetchTheme();
    subscribeEvents();

    return () => {
      aborted = true;
      ws?.close();
    };
  }, []);

  return theme;
}

function isDev(): boolean {
  if (typeof process === "undefined") return false;
  const env = process.env as Record<string, string | undefined>;
  return env["WINX_DEV_MOCK"] === "1" || env["NODE_ENV"] === "development";
}
