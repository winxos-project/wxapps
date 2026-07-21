// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { ReactNode } from "react";
import { Box, IconButton, Stack, Typography, Tooltip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { glass } from "@winxos/theme";
import { useI18n } from "./i18n.tsx";

export interface AppletShellProps {
  /** Título del applet (mostrado en la barra de cabecera, si se provee). */
  title?: string;
  /** Icono a la izquierda del título. */
  icon?: ReactNode;
  /** Ancho máximo del popup. Por defecto 360 px. */
  maxWidth?: number | string;
  /** Callback al cerrar. Si no se provee, no se muestra el botón de cerrar. */
  onClose?: () => void;
  children: ReactNode;
}

/**
 * Shell para applets / widgets flotantes (calendario, volumen, red, etc.).
 *
 * Diseño: cápsula de cristal con `backdrop-filter: blur(28px)`, sin barra de
 * título del compositor (el applet es un overlay layer-shell). Coherente con
 * el dock y el top-bar en estética (ADR-0033 §2 Applets).
 *
 * Uso:
 * ```tsx
 * <AppletShell title="Calendario" onClose={() => window.close()}>
 *   <CalendarView />
 * </AppletShell>
 * ```
 */
export function AppletShell({
  title,
  icon,
  maxWidth = 360,
  onClose,
  children,
}: AppletShellProps): JSX.Element {
  const { t } = useI18n();

  return (
    <Box
      sx={{
        m: 1,
        maxWidth,
        minWidth: 280,
        bgcolor: glass.panel,
        backdropFilter: glass.blurStrong,
        WebkitBackdropFilter: glass.blurStrong,
        borderRadius: "16px",
        border: `0.5px solid ${glass.border}`,
        boxShadow: `0 16px 60px rgba(0,0,0,0.75), inset 0 0 0 0.5px ${glass.inset}`,
        overflow: "hidden",
      }}
    >
      {/* Header — sólo si hay título o cierre */}
      {(title || onClose) && (
        <Stack
          direction="row"
          alignItems="center"
          sx={{
            px: 1.5,
            py: "7px",
            borderBottom: `0.5px solid ${glass.border}`,
          }}
        >
          {icon && <Box sx={{ mr: 1, display: "flex", opacity: 0.8 }}>{icon}</Box>}
          {title && (
            <Typography
              sx={{
                flex: 1,
                fontSize: "0.78rem",
                fontWeight: 600,
                letterSpacing: "0.01em",
                color: "rgba(255,255,255,0.85)",
              }}
            >
              {title}
            </Typography>
          )}
          {onClose && (
            <Tooltip title={t("window.close")} disableInteractive>
              <IconButton
                size="small"
                onClick={onClose}
                aria-label={t("window.close")}
                sx={{
                  width: 22,
                  height: 22,
                  color: "rgba(255,255,255,0.5)",
                  "&:hover": { color: "#fff", bgcolor: "rgba(255,95,87,0.7)" },
                }}
              >
                <CloseIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      )}

      {/* Content */}
      <Box sx={{ p: 1.5 }}>{children}</Box>
    </Box>
  );
}
