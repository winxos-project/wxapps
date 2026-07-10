// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createTheme, type Theme } from "@mui/material/styles";
import { palette, radius, typography, motion } from "./tokens.ts";

export type WinxMode = "light" | "dark" | "highContrast";

export function winxTheme(mode: WinxMode = "dark"): Theme {
  const surface = palette[mode];
  const isDark = mode !== "light";
  return createTheme({
    palette: {
      mode: isDark ? "dark" : "light",
      primary: { main: palette.accent.primary },
      secondary: { main: palette.accent.secondary },
      error: { main: palette.accent.danger },
      warning: { main: palette.accent.warning },
      info: { main: palette.accent.info },
      background: { default: surface.background, paper: surface.paper },
      divider: surface.border,
      text: { primary: surface.textPrimary, secondary: surface.textSecondary },
    },
    typography: {
      fontFamily: typography.fontFamily,
      fontSize: typography.sizeBase,
    },
    shape: { borderRadius: radius.md },
    transitions: {
      duration: {
        shortest: motion.fast,
        shorter: motion.fast,
        short: motion.base,
        standard: motion.base,
        complex: motion.slow,
      },
    },
  });
}

export { palette, radius, spacing, elevation, typography, motion, glass, glassLight } from "./tokens.ts";
