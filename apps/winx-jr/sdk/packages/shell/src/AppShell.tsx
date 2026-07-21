// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useEffect, type ReactNode } from "react";
import { Box } from "@mui/material";
import { glass } from "@winxos/theme";
import type { TitleBarProps } from "./TitleBar.tsx";

export interface AppShellProps {
  /** Props para la barra de título. Si se omite no se renderiza la barra. */
  titleBar?: TitleBarProps;
  /** Contenido principal (área scrollable). */
  children: ReactNode;
  /** Barra de estado inferior opcional. */
  statusBar?: ReactNode;
  /**
   * Barra de herramientas/comandos opcional bajo el título.
   * Recibe nodos React directamente (botones, campos, etc.).
   */
  commandBar?: ReactNode;
}

/**
 * Layout estándar de ventana WinX Tier 2 — ADR-0033.
 *
 * Estructura:
 *   ┌─ TitleBar (glass chrome, 38 px) ──────────────────┐
 *   │  CommandBar (glass toolbar, opcional)              │
 *   │  ── main content ─────────────────────────────────│
 *   │  StatusBar (glass footer, 24 px, opcional)         │
 *   └───────────────────────────────────────────────────┘
 *
 * El fondo del contenido es sólido (`glass.window`) para máxima legibilidad;
 * sólo el chrome (título, commandBar, statusBar) usa el efecto blur.
 */
export function AppShell({
  titleBar,
  children,
  statusBar,
  commandBar,
}: AppShellProps): JSX.Element {
  // ADR-0090: la barra de título de la VENTANA la dibuja el chrome inyectado
  // (winx-jr/winx-runtime). AppShell ya NO renderiza su propia TitleBar (evita la
  // doble cabecera); solo propaga el título a `document.title`, que el chrome
  // observa. CommandBar/StatusBar SÍ se conservan (son contenido de la app).
  useEffect(() => {
    // Nombre EXPUESTO sin prefijo de producto (winx/jarwinx/winxos).
    if (titleBar?.title && typeof document !== "undefined")
      document.title = titleBar.title.replace(/^(winxos|winx|jarwinx)[-\s]+/i, "").trim();
  }, [titleBar?.title]);

  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        bgcolor: glass.window,
        color: "text.primary",
      }}
    >

      {commandBar && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 0.5,
            px: 1.25,
            py: "5px",
            bgcolor: glass.chrome,
            backdropFilter: glass.blur,
            WebkitBackdropFilter: glass.blur,
            borderBottom: `0.5px solid ${glass.border}`,
            flexShrink: 0,
          }}
        >
          {commandBar}
        </Box>
      )}

      <Box
        component="main"
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          bgcolor: "background.default",
        }}
      >
        {children}
      </Box>

      {statusBar && (
        <Box
          component="footer"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            px: 1.5,
            height: 24,
            fontSize: "0.72rem",
            color: "text.secondary",
            bgcolor: glass.chrome,
            backdropFilter: glass.blur,
            WebkitBackdropFilter: glass.blur,
            borderTop: `0.5px solid ${glass.border}`,
            flexShrink: 0,
          }}
        >
          {statusBar}
        </Box>
      )}
    </Box>
  );
}
