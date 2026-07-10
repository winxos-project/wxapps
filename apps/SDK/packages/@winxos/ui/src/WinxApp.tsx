// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// WinxApp — el AppShell/Provider que envuelve TODA app .wxapp. Una sola línea
// da: tema MUI homogéneo, CssBaseline, estilos Glass y dark/light según el SO.
//
//   import { WinxApp } from "@winxos/ui";
//   createRoot(el).render(<WinxApp><App /></WinxApp>);

import { useEffect, useMemo, type ReactNode } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider, useColorScheme } from "@mui/material/styles";
import { WinxGlobalStyles } from "./GlobalStyles";
import { createWinxTheme, readOsTheme } from "./theme";
import { startA11ySync } from "./a11y";
import { I18nProvider, type Catalog, type Locale } from "./i18n";

/** Fuerza el esquema del SO cuando el runtime lo inyecta (compositor Glass). */
function OsSchemeSync({ scheme }: { scheme: "light" | "dark" }) {
  const { setMode } = useColorScheme();
  useEffect(() => {
    setMode(scheme);
  }, [scheme, setMode]);
  return null;
}

export interface WinxAppProps {
  children: ReactNode;
  /**
   * Modo por defecto cuando el SO NO inyecta tema (standalone/HUB).
   * **"dark"** por defecto: el escritorio WinX es oscuro y la HUB también, así que
   * sin un tema del SO las apps deben renderizar en oscuro (texto claro). Antes era
   * "system" (prefers-color-scheme) → en la HUB resolvía a claro y dejaba texto
   * oscuro sobre fondos oscuros (ilegible). El SO sigue pudiendo forzar claro al
   * inyectar su tema (OsSchemeSync).
   */
  defaultMode?: "light" | "dark" | "system";
  /** Alias de compatibilidad con @winxos/shell (`initialMode`). */
  initialMode?: "light" | "dark" | "system";
  /** Catálogo i18n de la app (se fusiona con el base). Habilita useI18n. */
  catalog?: Catalog;
  /** Locale inicial forzado. */
  initialLocale?: Locale;
  /** Aceptado por compat con @winxos/shell (paleta de comandos); no-op aquí. */
  commandPalette?: boolean;
}

export function WinxApp({ children, defaultMode = "dark", initialMode, catalog, initialLocale }: WinxAppProps) {
  const os = useMemo(() => readOsTheme(), []);
  const theme = useMemo(() => createWinxTheme({ os }), [os]);
  const mode = initialMode ?? defaultMode;

  useEffect(() => {
    if (!os) return;
    const root = document.documentElement;
    root.dataset.winxGlass = "on";
    root.dataset.winxScheme = os.colorScheme;
  }, [os]);

  // Accesibilidad (ADR-0066): aplica en vivo los ajustes a11y del tema compartido
  // (alto contraste, escala de UI, reduce-motion/transparency). No-op standalone.
  useEffect(() => startA11ySync(), []);

  return (
    <ThemeProvider theme={theme} defaultMode={mode}>
      <CssBaseline enableColorScheme />
      <WinxGlobalStyles />
      {os ? <OsSchemeSync scheme={os.colorScheme} /> : null}
      <I18nProvider catalog={catalog} initialLocale={initialLocale}>
        {children}
      </I18nProvider>
    </ThemeProvider>
  );
}
