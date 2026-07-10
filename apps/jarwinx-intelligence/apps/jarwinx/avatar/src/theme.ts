// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { createTheme, type Theme } from "@mui/material/styles";
import type { WinXThemeTokens } from "@winx/web-bridge";

/**
 * Tema MUI del avatar.
 *
 * El avatar opera sobre un fondo transparente/oscuro, por lo que
 * fuerza el modo oscuro como base y acepta los tokens del tema
 * activo del equipo WinX para colores de acento.
 */
// Glass design tokens aligned with ADR-0056 / @winx/theme
const G = {
  panel:  "hsla(222,29%,8%,0.72)",
  chrome: "hsla(222,29%,10%,0.88)",
  border: "rgba(255,255,255,0.08)",
  blur:   "blur(20px)",
} as const;

export function buildAvatarTheme(tokens: WinXThemeTokens | null): Theme {
  // Prefer OS-provided tokens; fall back to WinX v1.1 defaults (ADR-0056).
  const primary   = tokens?.colorPrimary   ?? "#0A84FF";
  const secondary = tokens?.colorSecondary ?? "#30D158";
  const fontFamily = tokens?.fontFamily    ?? "'Inter','Segoe UI Variable','Segoe UI',system-ui,sans-serif";

  return createTheme({
    palette: {
      mode: "dark",
      primary:   { main: primary },
      secondary: { main: secondary },
      background: {
        default: "transparent",
        paper:   G.chrome,
      },
      divider: G.border,
      text: {
        primary:   "rgba(255,255,255,0.92)",
        secondary: "rgba(255,255,255,0.55)",
      },
    },
    typography: { fontFamily, fontSize: 13 },
    shape: { borderRadius: 10 },
    components: {
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundImage: "none",
            background: G.chrome,
            backdropFilter: G.blur,
            WebkitBackdropFilter: G.blur,
            border: `0.5px solid ${G.border}`,
            borderRadius: "12px",
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: { root: { fontSize: "0.8rem" } },
      },
      MuiTooltip: {
        defaultProps: { arrow: true },
        styleOverrides: {
          tooltip: {
            fontSize: "0.72rem",
            background: "rgba(0,0,0,0.88)",
            backdropFilter: "blur(8px)",
          },
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600 } },
      },
    },
  });
}
