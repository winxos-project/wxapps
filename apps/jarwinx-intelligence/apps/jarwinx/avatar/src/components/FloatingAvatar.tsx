// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useState, useCallback } from "react";
import { Box, Chip } from "@mui/material";
import { AvatarCloud } from "./AvatarCloud";
import { ContextMenu } from "./ContextMenu";
import { useDrag } from "../hooks/useDrag";
import { useAvatarState } from "../hooks/useAvatarState";
import type { AvatarState } from "../types";

/** Etiqueta compacta de estado visible bajo el avatar. */
const STATE_CHIP_COLORS: Record<
  AvatarState,
  "default" | "primary" | "secondary" | "error" | "success" | "info" | "warning"
> = {
  idle:          "default",
  perceiving:    "info",
  thinking:      "error",
  working:       "warning",
  communicating: "success",
  correcting:    "info",
  asking:        "secondary",
  paused:        "default",
};

const STATE_CHIP_LABELS: Record<AvatarState, string> = {
  idle:          "Inactivo",
  perceiving:    "Observando",
  thinking:      "Pensando",
  working:       "Trabajando",
  communicating: "Respondiendo",
  correcting:    "Corrigiendo",
  asking:        "Preguntando",
  paused:        "En pausa",
};

/**
 * Avatar flotante completo.
 *
 * Combina:
 *  · AvatarCloud — nube de partículas animadas
 *  · useDrag — arrastre libre por la pantalla
 *  · useAvatarState — suscripción al estado de Intelligence
 *  · ContextMenu — menú de clic derecho con accesos directos
 */
export function FloatingAvatar(): React.ReactElement {
  const { state, message } = useAvatarState();
  const { dragRef, position, isDragging } = useDrag({ x: 24, y: 24 });

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; left: number } | null>(null);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuAnchor({ top: e.clientY, left: e.clientX });
    setMenuOpen(true);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuOpen(false);
    setMenuAnchor(null);
  }, []);

  const handleLaunchApp = useCallback((appId: string) => {
    // En modo nativo: lanzar app vía InterWinX.
    // En modo web: abrir en una nueva pestaña del JarWinX Web Shell.
    const serverUrl = process.env["JARWINX_SERVER_URL"] ?? "";
    if (serverUrl) {
      window.open(`${serverUrl}/apps/${appId}/`, "_blank", "noopener,noreferrer");
    } else {
      // Fallback nativo: publicar evento de lanzamiento
      void (async () => {
        try {
          const { InterwinxOS } = await import("@winxos/interwinxos" as string);
          const bus = new InterwinxOS("org.winx.jarwinx.avatar");
          await bus.publish("app.launch", { appId });
        } catch {
          // No hay InterWinX disponible
        }
      })();
    }
  }, []);

  const handleQuit = useCallback(() => {
    // En modo web, simplemente se oculta; en nativo, cierra la ventana.
    void (async () => {
      try {
        const { Window } = await import("@winx/desktop");
        const win = Window.current();
        await win?.close();
      } catch {
        // Modo web: no se puede cerrar la ventana del navegador programáticamente
      }
    })();
  }, []);

  return (
    <>
      <Box
        ref={dragRef}
        onContextMenu={handleContextMenu}
        sx={{
          position: "fixed",
          left: position.x,
          top: position.y,
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 0.5,
          cursor: isDragging ? "grabbing" : "grab",
          userSelect: "none",
          // Área de toque/click ligeramente más grande que la nube visual
          p: 0.5,
          borderRadius: "50%",
          transition: isDragging ? "none" : "left 0.1s ease, top 0.1s ease",
        }}
        aria-label="JarWinX Avatar — asistente de sistema"
        role="complementary"
      >
        <AvatarCloud state={state} size={120} particleCount={90} />

        {/* Chip de estado — se muestra solo cuando no es idle */}
        {state !== "idle" && (
          <Chip
            label={message || STATE_CHIP_LABELS[state]}
            color={STATE_CHIP_COLORS[state]}
            size="small"
            sx={{
              fontSize: "0.65rem",
              height: 18,
              maxWidth: 110,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              opacity: 0.92,
              pointerEvents: "none",
            }}
          />
        )}
      </Box>

      <ContextMenu
        open={menuOpen}
        anchorPosition={menuAnchor}
        onClose={handleMenuClose}
        onLaunchApp={handleLaunchApp}
        onQuit={handleQuit}
      />
    </>
  );
}
