// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// @winxos/ui — WinX Glass Design System.
// Punto de entrada único: tema, provider, tokens, iconos y componentes.

// Provider / AppShell (envuelve toda app .wxapp)
export { WinxApp, type WinxAppProps } from "./WinxApp";

// Tema y estilos
export {
  createWinxTheme,
  readOsTheme,
  winxTheme,
  type WinxThemeOptions,
} from "./theme";
export { WinxGlobalStyles } from "./GlobalStyles";

// Accesibilidad (ADR-0066): aplica los ajustes a11y del tema compartido al DOM.
export { applyA11y, startA11ySync, type A11ySettings, type ApplyA11yOptions } from "./a11y";

// Resolutor de iconos del shell/Files (docs/13b_Iconografia.md §7): app/carpeta/mime.
export {
  createIconResolver,
  useWinxIcons,
  useWinxAppearance,
  iconUrl,
  iconPrefix,
  fileExt,
  type IconResolver,
  type IconResult,
  type IconIndex,
  type IconOpts,
  type WinxAppearance,
} from "./iconResolver";

// Tokens (única fuente de verdad de colores/tamaños/espaciado)
export * from "./tokens";

// Iconografía semántica
export { Icons, type IconName } from "./icons";

// Componentes del Design System
export * from "./components";

// Regla de nombres expuestos (sin prefijo winx/jarwinx/winxos).
export { appDisplayName, stripProductPrefix } from "./naming";

// i18n (ADR-0067): provider integrado en WinxApp + hook useI18n + tipos.
export {
  I18nProvider,
  useI18n,
  LOCALES,
  FALLBACK_LOCALE,
  localeFromLang,
  detectLocale,
  localeTag,
  translate,
  type Locale,
  type Messages,
  type Catalog,
  type TranslateFn,
} from "./i18n";

// Barra de menús global (ADR-0090): modelo serializable + hook de publicación.
export {
  useWinxAppMenu,
  winxHelpMenuModel,
  type WinxMenuModel,
  type WinxMenuModelMenu,
  type WinxMenuModelItem,
} from "./appMenu";

// Primitivas MUI re-exportadas (catálogo acotado)
export * from "./primitives";

// Capa de compatibilidad: componentes Fluent/Glass de @winxos/ui mapeados al Glass
// Design System (TitleBar neutralizado, StatusBar, GlassButton, NavigationView…),
// para unificar TODAS las apps en @winxos/ui (ADR-0090).
export * from "./compat";

// Re-export de utilidades MUI de uso frecuente en las apps
export { useColorScheme, useTheme, alpha, styled } from "@mui/material/styles";
export type { Theme, SxProps } from "@mui/material/styles";
