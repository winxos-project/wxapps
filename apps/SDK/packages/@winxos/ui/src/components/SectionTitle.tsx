// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// SectionTitle — encabezado de sección uniforme (título + descripción + acción
// opcional a la derecha). Mantiene la jerarquía tipográfica consistente.

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

export interface SectionTitleProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}

export function SectionTitle({ title, description, action }: SectionTitleProps) {
  return (
    <Stack
      direction="row"
      alignItems="flex-start"
      justifyContent="space-between"
      spacing={2}
      sx={{ mb: 1.5 }}
    >
      <Box>
        <Typography variant="h5" gutterBottom={!!description}>
          {title}
        </Typography>
        {description ? (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        ) : null}
      </Box>
      {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
    </Stack>
  );
}
