// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useCallback } from "react";
import {
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Typography,
} from "@mui/material";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import TerminalIcon from "@mui/icons-material/Terminal";
import SettingsIcon from "@mui/icons-material/Settings";
import AppsIcon from "@mui/icons-material/Apps";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CloseIcon from "@mui/icons-material/Close";
import type { ContextMenuItem } from "../types";

interface ContextMenuProps {
  open: boolean;
  anchorPosition: { top: number; left: number } | null;
  onClose: () => void;
  onLaunchApp: (appId: string) => void;
  onQuit: () => void;
}

/** Iconos disponibles por nombre. */
const ICON_MAP: Record<string, React.ReactElement> = {
  SmartToy:    <SmartToyIcon fontSize="small" />,
  Terminal:    <TerminalIcon fontSize="small" />,
  Settings:    <SettingsIcon fontSize="small" />,
  Apps:        <AppsIcon fontSize="small" />,
  InfoOutlined:<InfoOutlinedIcon fontSize="small" />,
  Close:       <CloseIcon fontSize="small" />,
};

/**
 * Menú contextual del avatar (clic derecho).
 *
 * Proporciona acceso rápido a las aplicaciones JarWinX relacionadas:
 * Intelligence, Shell, Settings y otras.
 */
export function ContextMenu({
  open,
  anchorPosition,
  onClose,
  onLaunchApp,
  onQuit,
}: ContextMenuProps): React.ReactElement {
  const items: ContextMenuItem[] = [
    {
      id: "intelligence",
      label: "Abrir Intelligence",
      icon: "SmartToy",
      action: () => onLaunchApp("org.winx.intelligence"),
    },
    {
      id: "shell",
      label: "Abrir JarWinX Shell",
      icon: "Terminal",
      action: () => onLaunchApp("org.winx.jarwinx.shell"),
    },
    {
      id: "apps",
      label: "Todas las apps JarWinX",
      icon: "Apps",
      action: () => onLaunchApp("org.winx.jarwinx.launcher"),
    },
    {
      id: "settings",
      label: "Ajustes del sistema",
      icon: "Settings",
      divider: true,
      action: () => onLaunchApp("org.winx.settings"),
    },
    {
      id: "about",
      label: "Acerca del Avatar",
      icon: "InfoOutlined",
      action: () => onLaunchApp("org.winx.jarwinx.avatar.about"),
    },
    {
      id: "quit",
      label: "Cerrar avatar",
      icon: "Close",
      divider: true,
      action: onQuit,
    },
  ];

  const handleItemClick = useCallback(
    (item: ContextMenuItem) => {
      onClose();
      item.action();
    },
    [onClose],
  );

  return (
    <Menu
      open={open}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={anchorPosition ?? undefined}
      slotProps={{
        paper: {
          elevation: 3,
          sx: {
            minWidth: 220,
            borderRadius: 2,
            "& .MuiList-root": { py: 0.5 },
          },
        },
      }}
    >
      <MenuItem disabled sx={{ opacity: "1 !important", pb: 0 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          JarWinX Avatar
        </Typography>
      </MenuItem>

      {items.map((item) => (
        <React.Fragment key={item.id}>
          {item.divider && <Divider sx={{ my: 0.5 }} />}
          <MenuItem
            onClick={() => handleItemClick(item)}
            disabled={item.disabled}
            dense
            sx={{
              borderRadius: 1,
              mx: 0.5,
              "&:hover": { bgcolor: "action.hover" },
            }}
          >
            {item.icon && (
              <ListItemIcon sx={{ minWidth: 32 }}>
                {ICON_MAP[item.icon] ?? null}
              </ListItemIcon>
            )}
            <ListItemText
              primary={item.label}
              slotProps={{ primary: { variant: "body2" } }}
            />
          </MenuItem>
        </React.Fragment>
      ))}
    </Menu>
  );
}
