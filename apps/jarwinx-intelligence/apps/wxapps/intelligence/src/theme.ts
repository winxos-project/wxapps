// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// ADR-0056 alignment: when bridge tokens are not available, fall back to the
// WinX v1.1 glass design system defaults instead of arbitrary values.

import { createTheme, type Theme } from "@mui/material/styles";
import type { WinXThemeTokens } from "@winx/web-bridge";

// Glass defaults — mirrors @winx/theme tokens.ts (ADR-0056).
const GLASS_DEFAULTS = {
  colorPrimary:    "#0A84FF",
  colorSecondary:  "#30D158",
  colorBackground: "#0F1115",
  colorSurface:    "hsla(222,29%,10%,0.88)",
  colorError:      "#FF453A",
  fontFamily:      "'Inter','Segoe UI Variable','Segoe UI',system-ui,sans-serif",
  borderRadius:    10,
  blurEnabled:     true,
  wallpaperUrl:    "",
  colorScheme:     "dark" as const,
};

export function buildMuiTheme(tokens: Partial<WinXThemeTokens>): Theme {
  const t = { ...GLASS_DEFAULTS, ...tokens };
  const mode = t.colorScheme;

  // ── M0.8: superficies con wallpaper + blur (Acrylic/Mica) ──────────────
  // Si el tema WinX OS expone `wallpaperUrl`, lo aplicamos como
  // `background-image` en `Drawer`/`Paper`. Si además `blurEnabled` es
  // `true`, las superficies translucidas reciben `backdrop-filter: blur()`.
  const wallpaper = t.wallpaperUrl;
  const blur = t.blurEnabled === true;
  const blurFilter = blur ? "blur(20px) saturate(160%)" : "none";
  const surfaceAlpha = blur ? 0.72 : 1;
  const drawerBg = wallpaper
    ? `linear-gradient(${t.colorSurface}${blur ? "b8" : "ff"}, ${t.colorSurface}${blur ? "b8" : "ff"}), url(${wallpaper})`
    : t.colorSurface;

  return createTheme({
    palette: {
      mode,
      primary:   { main: t.colorPrimary },
      secondary: { main: t.colorSecondary },
      background: {
        default: t.colorBackground,
        paper:   t.colorSurface,
      },
      error: { main: t.colorError },
    },
    typography: {
      fontFamily: t.fontFamily,
      fontSize: 14,
    },
    shape: {
      borderRadius: t.borderRadius,
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { textTransform: "none", fontWeight: 600 },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: "none",
            ...(blur && {
              backgroundColor: `${t.colorSurface}${Math.round(surfaceAlpha * 255).toString(16).padStart(2, "0")}`,
              backdropFilter: blurFilter,
              WebkitBackdropFilter: blurFilter,
            }),
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            background: drawerBg,
            backgroundSize: "cover",
            backgroundPosition: "center",
            ...(blur && {
              backdropFilter: blurFilter,
              WebkitBackdropFilter: blurFilter,
            }),
          },
        },
      },
    },
  });
}
