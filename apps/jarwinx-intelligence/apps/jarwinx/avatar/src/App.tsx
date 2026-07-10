// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

// DEPRECATED (ADR-0055, 2026-06-04): this floating avatar component is
// superseded by the JarWinX IA Orb in winx-panel (apps/winx-panel/src/components/orb/).
// Keep for compatibility with intelligence/wxapps builds until v2.0 removes it.
import React from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { useWinXTheme } from "@winx/web-bridge";
import { buildAvatarTheme } from "./theme";
import { FloatingAvatar } from "./components/FloatingAvatar";

/**
 * Componente raíz del JarWinX Avatar.
 *
 * Proporciona el ThemeProvider y monta el FloatingAvatar.
 * Compatible con modo nativo (WinX OS JR) y modo web (JarWinX Server).
 */
export function App(): React.ReactElement {
  const themeTokens = useWinXTheme();
  const muiTheme = buildAvatarTheme(themeTokens);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <FloatingAvatar />
    </ThemeProvider>
  );
}
