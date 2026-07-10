// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// @winx/shell — shell de aplicación compartido para apps Tier 2/3 (React + MUI).
// Centraliza cromática glass, i18n, controles de ventana, paleta de comandos y a11y
// para que todas las apps WinX se vean y se comporten igual. Ver ADR-0032/0033/0066.

export { WinxApp, type WinxAppProps } from "./WinxApp.tsx";
export { AppShell, type AppShellProps } from "./AppShell.tsx";
export { AppletShell, type AppletShellProps } from "./AppletShell.tsx";
export { TitleBar, type TitleBarProps } from "./TitleBar.tsx";
export {
  I18nProvider,
  useI18n,
  detectLocale,
  localeFromLang,
  localeTag,
  translate,
  LOCALES,
  FALLBACK_LOCALE,
  type Locale,
  type Catalog,
  type Messages,
  type TranslateFn,
} from "./i18n.tsx";
export { formatDate, formatTime, formatNumber } from "./format.ts";
export {
  DEFAULT_A11Y,
  clampScale,
  fromAppearance,
  glassEffects,
  cssVars,
  MIN_SCALE,
  MAX_SCALE,
  type A11ySettings,
  type ColorFilter,
  type AppearanceHints,
  type GlassEffects,
} from "./a11y.ts";
export { ModeProvider, useMode, detectMode } from "./mode.tsx";
export {
  CommandPaletteProvider,
  useCommands,
  useCommandPalette,
  type Command,
} from "./command-palette.tsx";
export { ErrorBoundary } from "./ErrorBoundary.tsx";
export {
  useMenuBar,
  type MenuBarMenu,
  type MenuBarAction,
} from "./useMenuBar.ts";
