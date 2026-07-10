// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * `BuddyPanel` (M8.5) — panel lateral colapsable del modo Buddy.
 *
 * Muestra actividades (eventos clasificados Fact/Opportunity/Issue/Pulse), salud
 * y sugerencias pendientes. Solo se renderiza si el Buddy está activado
 * (feature-flag); cuando está OFF, el componente devuelve null → 0 huella visual.
 */

import { useState } from "react";
import {
  Box,
  Drawer,
  Typography,
  Chip,
  List,
  ListItem,
  ListItemText,
  Button,
  Divider,
  IconButton,
  Tooltip,
} from "@mui/material";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import CloseIcon from "@mui/icons-material/Close";
import type { BuddyEvent, BuddyDraft, BuddyClass } from "../agent/buddy/types";

const CLASS_COLOR: Record<BuddyClass, "default" | "success" | "warning" | "info"> = {
  Fact: "default",
  Opportunity: "success",
  Issue: "warning",
  Pulse: "info",
};

export interface BuddyPanelProps {
  enabled: boolean;
  events: BuddyEvent[];
  drafts: BuddyDraft[];
  onAcceptDraft?: (id: string) => void;
  onDismissDraft?: (id: string) => void;
  open?: boolean;
  onClose?: () => void;
}

export function BuddyPanel({
  enabled,
  events,
  drafts,
  onAcceptDraft,
  onDismissDraft,
  open = true,
  onClose,
}: BuddyPanelProps): JSX.Element | null {
  const [tab, setTab] = useState<"activity" | "suggestions">("activity");

  // Feature-flag OFF → sin huella visual.
  if (!enabled) return null;

  const pending = drafts.filter((d) => !d.accepted && !d.dismissed);

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      variant="persistent"
      PaperProps={{ sx: { width: 340, p: 2 } }}
      role="complementary"
      aria-label="Panel del Buddy"
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
        <SmartToyIcon color="primary" />
        <Typography variant="h6" sx={{ flex: 1 }}>
          Buddy
        </Typography>
        {onClose && (
          <Tooltip title="Cerrar">
            <IconButton size="small" onClick={onClose} aria-label="Cerrar panel">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
        <Button
          size="small"
          variant={tab === "activity" ? "contained" : "outlined"}
          onClick={() => setTab("activity")}
        >
          Actividad ({events.length})
        </Button>
        <Button
          size="small"
          variant={tab === "suggestions" ? "contained" : "outlined"}
          onClick={() => setTab("suggestions")}
        >
          Sugerencias ({pending.length})
        </Button>
      </Box>
      <Divider sx={{ mb: 1 }} />

      {tab === "activity" && (
        <List dense aria-live="polite">
          {events.length === 0 && (
            <Typography variant="caption" color="text.secondary">
              Sin actividad todavía.
            </Typography>
          )}
          {events
            .slice()
            .reverse()
            .map((e) => (
              <ListItem key={e.id} alignItems="flex-start" disableGutters>
                <Box sx={{ width: "100%" }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Chip size="small" color={CLASS_COLOR[e.classification]} label={e.classification} />
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {e.title}
                    </Typography>
                  </Box>
                  {e.detail && (
                    <Typography variant="caption" color="text.secondary">
                      {e.detail}
                    </Typography>
                  )}
                </Box>
              </ListItem>
            ))}
        </List>
      )}

      {tab === "suggestions" && (
        <List dense>
          {pending.length === 0 && (
            <Typography variant="caption" color="text.secondary">
              No hay sugerencias pendientes.
            </Typography>
          )}
          {pending.map((d) => (
            <ListItem key={d.id} disableGutters alignItems="flex-start">
              <Box sx={{ width: "100%" }}>
                <ListItemText primary={d.text} secondary={d.source} />
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Button size="small" variant="contained" onClick={() => onAcceptDraft?.(d.id)}>
                    Aceptar
                  </Button>
                  <Button size="small" onClick={() => onDismissDraft?.(d.id)}>
                    Descartar
                  </Button>
                </Box>
              </Box>
            </ListItem>
          ))}
        </List>
      )}
    </Drawer>
  );
}

export default BuddyPanel;
