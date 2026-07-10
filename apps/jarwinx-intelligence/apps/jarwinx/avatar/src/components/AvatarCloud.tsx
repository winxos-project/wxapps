// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useRef } from "react";
import { Box, Tooltip } from "@mui/material";
import { useParticleCloud } from "../hooks/useParticleCloud";
import type { AvatarCloudProps, AvatarState } from "../types";

/** Etiqueta accesible para cada estado. */
const STATE_LABELS: Record<AvatarState, string> = {
  idle:          "Avatar inactivo — en espera",
  thinking:      "Avatar pensando — procesando",
  communicating: "Avatar comunicando — respondiendo",
  correcting:    "Avatar corrigiendo — refinando",
};

/** Descripción breve visible en el tooltip. */
const STATE_DESCRIPTIONS: Record<AvatarState, string> = {
  idle:          "Inactivo",
  thinking:      "Pensando…",
  communicating: "Respondiendo…",
  correcting:    "Corrigiendo…",
};

/**
 * Nube densa de partículas circulares animadas.
 *
 * La animación se gestiona en un <canvas> mediante requestAnimationFrame.
 * El hook useParticleCloud mantiene el estado de cada partícula y el
 * bucle de renderizado.
 *
 * Colores por estado:
 *  · idle          → blancos / plata
 *  · thinking      → rojos (mayoría)
 *  · communicating → verdes (mayoría)
 *  · correcting    → azules (mayoría)
 */
export function AvatarCloud({
  state,
  size = 120,
  particleCount = 90,
}: AvatarCloudProps): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useParticleCloud({ canvasRef, state, size, particleCount });

  return (
    <Tooltip
      title={STATE_DESCRIPTIONS[state]}
      placement="left"
      arrow
      disableInteractive
    >
      <Box
        component="canvas"
        ref={canvasRef}
        sx={{
          width: size,
          height: size,
          borderRadius: "50%",
          display: "block",
          cursor: "grab",
          userSelect: "none",
          // Efecto de profundidad: sombra suave de color según estado
          filter: state === "thinking"
            ? "drop-shadow(0 0 8px rgba(220,40,50,0.5))"
            : state === "communicating"
              ? "drop-shadow(0 0 8px rgba(40,200,80,0.5))"
              : state === "correcting"
                ? "drop-shadow(0 0 8px rgba(40,100,220,0.5))"
                : "drop-shadow(0 0 6px rgba(200,200,255,0.3))",
          transition: "filter 0.6s ease",
        }}
        aria-label={STATE_LABELS[state]}
        role="img"
      />
    </Tooltip>
  );
}
