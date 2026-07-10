// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Panel — la "caja" base del Design System. Un Paper con padding, radio e
// interlineado consistentes. Úsalo en vez de <Box> con estilos sueltos para
// agrupar contenido. Variante `glass` para chrome translúcido (ADR-0033).

import Paper, { type PaperProps } from "@mui/material/Paper";
import { radii } from "../tokens";

export interface PanelProps extends PaperProps {
  /** Activa el tratamiento Glass cuando el SO lo permite (data-winx-glass). */
  glass?: boolean;
  /** Resalta el borde al pasar el ratón (paneles clicables). */
  interactive?: boolean;
  /** Padding interno en unidades de spacing (8px). Por defecto 2 (16px). */
  padding?: number;
}

export function Panel({
  glass = false,
  interactive = false,
  padding = 2,
  variant = "outlined",
  className,
  sx,
  ...rest
}: PanelProps) {
  return (
    <Paper
      variant={variant}
      className={[glass ? "winx-glass" : "", className].filter(Boolean).join(" ") || undefined}
      sx={[
        {
          p: padding,
          borderRadius: `${radii.md}px`,
          backgroundColor: glass
            ? "rgba(var(--mui-palette-background-paperChannel) / 0.7)"
            : "background.paper",
          transition: "border-color .15s ease, box-shadow .15s ease",
          ...(interactive && {
            cursor: "pointer",
            "&:hover": { borderColor: "primary.main" },
          }),
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...rest}
    />
  );
}
