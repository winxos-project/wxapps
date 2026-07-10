// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// createWinxTheme() — tema MUI v6 ÚNICO para todas las apps .wxapp.
//
// Dark/light SEGÚN EL SO, SIEMPRE:
//  - cssVariables + colorSchemes.{light,dark} + defaultMode="system" hacen que,
//    en standalone, MUI siga `prefers-color-scheme` (el ajuste del SO/navegador).
//  - Si WinX OS inyecta window.__WINXOS_THEME__, WinxApp fuerza ese esquema y
//    sobreescribe el ACENTO (colorPrimary/colorSecondary) para encajar con el
//    compositor Glass (ADR-0033). El resto del aspecto se conserva idéntico.

import { createTheme, type Theme } from "@mui/material/styles";
import type { WinxosThemeTokens } from "@winxos/web-bridge";
import { glass, motion, palette, radii, tooltip, typography } from "./tokens";

export interface WinxThemeOptions {
  /** Tokens inyectados por el SO; si se omiten se usan los del SDK. */
  os?: WinxosThemeTokens | null;
}

/** Lee los tokens que el runtime de WinX OS inyecta (o null en standalone). */
export function readOsTheme(): WinxosThemeTokens | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { __WINXOS_THEME__?: WinxosThemeTokens }).__WINXOS_THEME__ ?? null
  );
}

const chromeBg = "rgba(var(--mui-palette-background-defaultChannel) / 0.8)";

export function createWinxTheme(options: WinxThemeOptions = {}): Theme {
  const os = options.os ?? null;
  // El acento del SO (si existe) se aplica a AMBOS esquemas; el resto de la
  // paleta es propia del SDK para que el aspecto sea reconocible y homogéneo.
  const primary = (mode: "light" | "dark") => os?.colorPrimary ?? palette[mode].primary;
  const secondary = (mode: "light" | "dark") => os?.colorSecondary ?? palette[mode].secondary;

  return createTheme({
    cssVariables: { colorSchemeSelector: "data" },
    colorSchemes: {
      light: {
        palette: {
          mode: "light",
          primary: { main: primary("light") },
          secondary: { main: secondary("light") },
          background: { default: palette.light.background, paper: palette.light.paper },
          text: { primary: palette.light.text, secondary: palette.light.textSecondary },
          divider: palette.light.divider,
          success: { main: palette.light.success },
          warning: { main: palette.light.warning },
          error: { main: palette.light.error },
          info: { main: palette.light.info },
        },
      },
      dark: {
        palette: {
          mode: "dark",
          primary: { main: primary("dark") },
          secondary: { main: secondary("dark") },
          background: { default: palette.dark.background, paper: palette.dark.paper },
          text: { primary: palette.dark.text, secondary: palette.dark.textSecondary },
          // Iconos/acciones legibles en oscuro: sin esto MUI usa rgba(255,255,255,0.56)
          // y los iconos de barras (Wordpad, toolbars) quedan apagados sobre fondo oscuro.
          action: {
            active: "rgba(242, 243, 248, 0.78)",
            disabled: "rgba(242, 243, 248, 0.38)",
            disabledBackground: "rgba(242, 243, 248, 0.12)",
          },
          divider: palette.dark.divider,
          success: { main: palette.dark.success },
          warning: { main: palette.dark.warning },
          error: { main: palette.dark.error },
          info: { main: palette.dark.info },
        },
      },
    },
    shape: { borderRadius: radii.md },
    spacing: 8,
    typography: {
      fontFamily: os?.fontFamily ?? typography.fontFamily,
      fontSize: typography.baseSize,
      ...typography.scale,
      button: { ...typography.scale.button, textTransform: "none" },
      overline: { ...typography.scale.overline, textTransform: "uppercase" },
    },
    transitions: { duration: { standard: motion.standard, short: motion.short } },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          "*::-webkit-scrollbar": { width: 10, height: 10 },
          "*::-webkit-scrollbar-thumb": {
            backgroundColor: "var(--mui-palette-divider)",
            borderRadius: 8,
          },
          "*::-webkit-scrollbar-thumb:hover": {
            backgroundColor: "var(--mui-palette-text-secondary)",
          },
        },
      },
      MuiAppBar: {
        defaultProps: { color: "default", elevation: 0, position: "sticky" },
        styleOverrides: {
          root: {
            borderBottom: "1px solid var(--mui-palette-divider)",
            backgroundColor: chromeBg,
            backdropFilter: `blur(${glass.blurChrome}px)`,
            WebkitBackdropFilter: `blur(${glass.blurChrome}px)`,
            backgroundImage: "none",
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { borderRadius: radii.sm, fontWeight: 600 } },
      },
      MuiCard: {
        defaultProps: { variant: "outlined" },
        styleOverrides: {
          root: {
            transition: `border-color ${motion.short}ms ${motion.easing}, box-shadow ${motion.short}ms ${motion.easing}`,
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none" } },
      },
      MuiTooltip: {
        defaultProps: {
          arrow: true,
          enterDelay: tooltip.enterDelay,
          enterNextDelay: tooltip.enterNextDelay,
          leaveDelay: tooltip.leaveDelay,
          slotProps: { transition: { timeout: tooltip.transition } },
        },
        styleOverrides: {
          tooltip: ({ theme }) => ({
            backgroundColor: palette.light.tooltipBg,
            color: "#f5f6fa",
            fontSize: "0.75rem",
            fontWeight: 500,
            lineHeight: 1.4,
            borderRadius: radii.sm,
            padding: "6px 10px",
            maxWidth: tooltip.maxWidth,
            boxShadow: "0 4px 14px rgba(0, 0, 0, 0.28)",
            ...theme.applyStyles("dark", { backgroundColor: palette.dark.tooltipBg }),
          }),
          arrow: ({ theme }) => ({
            color: palette.light.tooltipBg,
            ...theme.applyStyles("dark", { color: palette.dark.tooltipBg }),
          }),
        },
      },
      MuiTextField: { defaultProps: { size: "small" } },
      MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
      MuiIconButton: { styleOverrides: { root: { borderRadius: radii.sm } } },
      // Iconos de menú/lista visibles en ambos modos: siguen text.secondary (que
      // SÍ cambia por esquema) en vez de action.active (que sin `mode` quedaba oscuro
      // en dark → iconos invisibles). Ver Settings → opciones del menú lateral.
      MuiListItemIcon: { styleOverrides: { root: { color: "var(--mui-palette-text-secondary)", minWidth: 40 } } },
      MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600 } } },
      MuiToggleButton: { styleOverrides: { root: { textTransform: "none" } } },
    },
  });
}

/** Tema por defecto (lee el SO al importar). Usa createWinxTheme() si necesitas control. */
export const winxTheme = createWinxTheme({ os: readOsTheme() });
