// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// ModeToggle — alterna claro/oscuro. En standalone permite al usuario cambiar
// el modo; bajo WinX OS el esquema lo marca el SO (WinxApp lo fuerza), pero el
// botón sigue disponible como anulación manual.

import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { useColorScheme } from "@mui/material/styles";
import { Icons } from "../icons";

export function ModeToggle() {
  const { mode, systemMode, setMode } = useColorScheme();
  const resolved = mode === "system" ? systemMode : mode;
  const isDark = resolved === "dark";

  return (
    <Tooltip title={isDark ? "Modo claro" : "Modo oscuro"} arrow>
      <IconButton
        color="inherit"
        onClick={() => setMode(isDark ? "light" : "dark")}
        aria-label="Alternar modo de color"
      >
        {isDark ? <Icons.light /> : <Icons.dark />}
      </IconButton>
    </Tooltip>
  );
}
