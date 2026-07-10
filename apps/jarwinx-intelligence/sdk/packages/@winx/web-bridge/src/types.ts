// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/** Tokens CSS del tema WinX activo (sincronizados con el escritorio). */
export interface WinXThemeTokens {
  colorScheme: "light" | "dark";
  colorPrimary: string;
  colorSecondary: string;
  colorBackground: string;
  colorSurface: string;
  colorOnPrimary: string;
  colorError: string;
  fontFamily: string;
  borderRadius: number;
  /**
   * URL del fondo de escritorio activo (M0.8).
   * Se aplica como `background-image` en `Drawer`/`Paper` cuando está presente.
   * Puede ser una URL `file://`, una ruta servida por JarWinX-serverd
   * (`/api/wallpaper/...`) o `undefined` si el usuario no ha definido fondo.
   */
  wallpaperUrl?: string;
  /**
   * Habilita el efecto Acrylic/Mica (`backdrop-filter: blur(...)`) sobre
   * superficies translucidas (M0.8). Si es `false`, las superficies usan
   * el color sólido del tema.
   */
  blurEnabled?: boolean;
  [cssToken: string]: string | number | boolean | undefined;
}

/** Respuesta del endpoint GET /api/theme de JarWinX-serverd. */
export type ThemeApiResponse = WinXThemeTokens;
