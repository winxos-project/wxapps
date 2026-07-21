// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useMemo, type ReactNode } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { winxTheme, type WinxMode } from "@winxos/theme";
import { ModeProvider, useMode } from "./mode.tsx";
import { I18nProvider, useI18n, type Catalog, type Locale } from "./i18n.tsx";
import { CommandPaletteProvider } from "./command-palette.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

export interface WinxAppProps {
  children: ReactNode;
  /** Catálogo i18n específico de la app (se fusiona con el base del shell). */
  catalog?: Catalog;
  initialMode?: WinxMode;
  initialLocale?: Locale;
  /** Si false, no monta la paleta de comandos (Ctrl+Shift+P). Por defecto true. */
  commandPalette?: boolean;
}

function ThemedTree({
  children,
  commandPalette,
}: {
  children: ReactNode;
  commandPalette: boolean;
}): JSX.Element {
  const { mode } = useMode();
  const { t } = useI18n();
  const theme = useMemo(() => winxTheme(mode), [mode]);

  const tree = (
    <ErrorBoundary labels={{ title: t("error.title"), reload: t("error.reload") }}>
      {children}
    </ErrorBoundary>
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {commandPalette ? <CommandPaletteProvider>{tree}</CommandPaletteProvider> : tree}
    </ThemeProvider>
  );
}

/**
 * Raíz estándar de toda app WinX Tier 2. Provee, en orden:
 * modo de color (claro/oscuro/alto contraste) → i18n (es_ES/en_US) →
 * tema MUI canónico → CssBaseline → paleta de comandos → ErrorBoundary.
 *
 * Sustituye al `ThemeProvider`/`theme.ts` local que cada app montaba a mano,
 * garantizando cromática, tipografía y comportamiento idénticos.
 */
export function WinxApp({
  children,
  catalog,
  initialMode,
  initialLocale,
  commandPalette = true,
}: WinxAppProps): JSX.Element {
  return (
    <ModeProvider initialMode={initialMode}>
      <I18nProvider catalog={catalog} initialLocale={initialLocale}>
        <ThemedTree commandPalette={commandPalette}>{children}</ThemedTree>
      </I18nProvider>
    </ModeProvider>
  );
}
