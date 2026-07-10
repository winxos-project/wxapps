// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// AppHeader — barra superior estándar de una app .wxapp: marca + título +
// acciones + ModeToggle. Garantiza altura, espaciado y aspecto homogéneos.
//
//   <AppHeader title="WinX MCP" icon={<Icons.hub color="primary" />}
//             actions={<IconButton><Icons.settings /></IconButton>} />

import type { ReactNode } from "react";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import { ModeToggle } from "./ModeToggle";
import { WinxLogo } from "./BrandMark";

export interface AppHeaderProps {
  title: string;
  /** Icono a la izquierda del título. Por defecto, la marca WinX. */
  icon?: ReactNode;
  /** Acciones a la derecha (IconButton, Chip, Button…). */
  actions?: ReactNode;
  /** Muestra el botón claro/oscuro (true por defecto). */
  showModeToggle?: boolean;
  /** Slot a la izquierda del todo (p. ej. botón de menú en móvil). */
  leading?: ReactNode;
}

export function AppHeader({
  title,
  icon,
  actions,
  showModeToggle = true,
  leading,
}: AppHeaderProps) {
  return (
    <AppBar>
      <Toolbar sx={{ gap: 1 }}>
        {leading}
        {icon ?? <WinxLogo color="primary" />}
        <Typography variant="h6" sx={{ flexGrow: 1, ml: 0.5 }} noWrap>
          {title}
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center">
          {actions}
          {showModeToggle ? <ModeToggle /> : null}
        </Stack>
      </Toolbar>
    </AppBar>
  );
}
