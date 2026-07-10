// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// WinxMenuBar — barra de menús de aplicación estándar (Archivo / Edición / Ver /
// Herramientas / Ventana / Ayuda) compartida por todas las apps .wxapp. Basada en
// MUI Menu + MenuItem. Cada ítem lleva icono semántico (registro `Icons`), atajo
// alineado a la derecha, y separadores. Spec: WinXOS-UX-Mejoras-Menus-Iconos-Ventanas
// (PARTE 2). Altura 28px, fondo Glass sutil.
//
//   <WinxMenuBar menus={[
//     { label: "Ver", items: [{ label: "Científica", icon: Icons.functions,
//       shortcut: "Ctrl+2", onClick: () => setMode("sci") }] },
//     winxHelpMenu("WinX Calc", { onAskJarWinX: askJarWinX }),
//   ]} />

import { useState, type ElementType, type MouseEvent } from "react";
import Box from "@mui/material/Box";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { Icons } from "../icons";

/** Un ítem de menú. Un ítem con `divider:true` y sin `label` se renderiza como separador. */
export interface WinxMenuItem {
  label?: string;
  /** Icono del registro semántico (`Icons.copy`, …) o cualquier SvgIcon MUI. */
  icon?: ElementType;
  /** Atajo mostrado a la derecha ("Ctrl+C"). */
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Renderiza un separador (ignora label/icon/onClick). */
  divider?: boolean;
}

export interface WinxMenu {
  label: string;
  items: WinxMenuItem[];
}

export interface WinxMenuBarProps {
  menus: WinxMenu[];
}

export function WinxMenuBar({ menus }: WinxMenuBarProps) {
  const [open, setOpen] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const openMenu = (i: number) => (e: MouseEvent<HTMLElement>) => {
    setAnchor(e.currentTarget);
    setOpen(i);
  };
  // Al estar un menú abierto, pasar el ratón sobre otro encabezado lo abre (UX de barra).
  const hoverMenu = (i: number) => (e: MouseEvent<HTMLElement>) => {
    if (open !== null && open !== i) {
      setAnchor(e.currentTarget);
      setOpen(i);
    }
  };
  const close = () => {
    setOpen(null);
    setAnchor(null);
  };

  return (
    <Box
      role="menubar"
      sx={{
        display: "flex",
        alignItems: "stretch",
        height: 28,
        minHeight: 28,
        flexShrink: 0,
        px: 0.5,
        bgcolor: (t) => alpha(t.palette.common.white, 0.04),
        borderBottom: (t) => `1px solid ${alpha(t.palette.common.white, 0.06)}`,
        userSelect: "none",
      }}
    >
      {menus.map((menu, i) => (
        <Box
          key={menu.label}
          role="menuitem"
          onClick={openMenu(i)}
          onMouseEnter={hoverMenu(i)}
          sx={{
            display: "flex",
            alignItems: "center",
            px: 1.25,
            fontSize: 13,
            lineHeight: 1,
            cursor: "default",
            borderRadius: 1,
            color: "text.primary",
            bgcolor: (t) => (open === i ? alpha(t.palette.common.white, 0.08) : "transparent"),
            "&:hover": { bgcolor: (t) => alpha(t.palette.common.white, 0.07) },
          }}
        >
          {menu.label}
        </Box>
      ))}

      {open !== null && (
        <Menu
          open
          anchorEl={anchor}
          onClose={close}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          transformOrigin={{ vertical: "top", horizontal: "left" }}
          slotProps={{ paper: { sx: { minWidth: 220, mt: 0.5 } } }}
        >
          {menus[open].items.map((item, j) =>
            item.divider ? (
              <Divider key={`d${j}`} sx={{ my: 0.5 }} />
            ) : (
              <MenuItem
                key={item.label ?? j}
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onClick?.();
                }}
                sx={{ fontSize: 13, gap: 1 }}
              >
                <ListItemIcon sx={{ minWidth: 28 }}>
                  {item.icon ? <item.icon fontSize="small" /> : null}
                </ListItemIcon>
                <ListItemText primaryTypographyProps={{ fontSize: 13 }}>{item.label}</ListItemText>
                {item.shortcut ? (
                  <Typography variant="caption" sx={{ ml: 3, color: "text.secondary" }}>
                    {item.shortcut}
                  </Typography>
                ) : null}
              </MenuItem>
            ),
          )}
        </Menu>
      )}
    </Box>
  );
}

/** Acciones del menú Ayuda estándar (spec PARTE 2). Todas opcionales: si no se
 *  pasa el manejador, el ítem queda deshabilitado salvo "Acerca de". */
export interface WinxHelpHandlers {
  onDocs?: () => void;
  onShortcuts?: () => void;
  onReport?: () => void;
  onAskJarWinX?: () => void;
  onAbout?: () => void;
}

/** Construye el menú "Ayuda" estándar idéntico en todas las apps, con el ítem
 *  destacado "Preguntar a JarWinX". */
export function winxHelpMenu(appName: string, h: WinxHelpHandlers = {}): WinxMenu {
  return {
    label: "Ayuda",
    items: [
      { label: "Documentación", icon: Icons.help, shortcut: "F1", onClick: h.onDocs, disabled: !h.onDocs },
      { label: "Atajos de teclado", icon: Icons.keyboard, shortcut: "Ctrl+/", onClick: h.onShortcuts, disabled: !h.onShortcuts },
      { label: "Reportar un problema", icon: Icons.bug, onClick: h.onReport, disabled: !h.onReport },
      { divider: true },
      { label: "Preguntar a JarWinX", icon: Icons.robot, shortcut: "Super+J", onClick: h.onAskJarWinX, disabled: !h.onAskJarWinX },
      { label: `Acerca de ${appName}`, icon: Icons.info, onClick: h.onAbout },
    ],
  };
}
