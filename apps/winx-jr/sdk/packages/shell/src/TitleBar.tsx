// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useState, type ReactNode } from "react";
import { Box, ButtonBase, Tooltip, Typography, Stack } from "@mui/material";
import { glass } from "@winxos/theme";
import { useI18n } from "./i18n.tsx";

// ── Traffic-light window controls ─────────────────────────────────────────
// WinX hybrid: Windows layout (controls RIGHT) + macOS color language on hover.

function ControlDot({
  label,
  hoverColor,
  glyph,
  onClick,
}: {
  label: string;
  hoverColor: string;
  glyph: ReactNode;
  onClick: () => void;
}): JSX.Element {
  const [hover, setHover] = useState(false);
  return (
    <Tooltip title={label} enterDelay={600} disableInteractive>
      <ButtonBase
        aria-label={label}
        onClick={onClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        sx={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: hover ? hoverColor : "rgba(255,255,255,0.14)",
          border: "0.5px solid",
          borderColor: hover ? "transparent" : "rgba(255,255,255,0.08)",
          transition: "background-color 0.15s ease, border-color 0.15s ease",
          color: hover ? "rgba(0,0,0,0.6)" : "transparent",
          "&:focus-visible": {
            outline: `2px solid ${hoverColor}`,
            outlineOffset: 1,
          },
        }}
      >
        <Box sx={{ display: "flex", opacity: hover ? 1 : 0, transition: "opacity 0.1s" }}>
          {glyph}
        </Box>
      </ButtonBase>
    </Tooltip>
  );
}

// Minimal SVG glyphs — visible only when control is hovered.
const GlyphClose = () => (
  <svg width="6" height="6" viewBox="0 0 6 6" aria-hidden>
    <line x1="0.5" y1="0.5" x2="5.5" y2="5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="5.5" y1="0.5" x2="0.5" y2="5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);
const GlyphMinimize = () => (
  <svg width="6" height="6" viewBox="0 0 6 6" aria-hidden>
    <line x1="0.5" y1="3" x2="5.5" y2="3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);
const GlyphMaximize = () => (
  <svg width="6" height="6" viewBox="0 0 6 6" aria-hidden>
    <rect x="0.75" y="0.75" width="4.5" height="4.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);
const GlyphRestore = () => (
  <svg width="6" height="6" viewBox="0 0 6 6" aria-hidden>
    <rect x="0.75" y="1.75" width="3.25" height="3.25" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    <path d="M2.25 1.75 V0.75 H5.25 V3.75 H4.25" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

// ── Public API ─────────────────────────────────────────────────────────────

export interface TitleBarProps {
  title: string;
  /** Icon rendered to the left of the title (16×16 ideally). */
  icon?: ReactNode;
  /** Extra actions injected by the app between the title and the controls. */
  actions?: ReactNode;
  /** If false, hide minimize & maximize (close is always present). */
  showMinMax?: boolean;
  onMinimize?: () => void;
  onToggleMaximize?: () => void;
  onClose?: () => void;
  maximized?: boolean;
}

/**
 * Barra de título estándar WinX — glassmorphism + controles traffic-light.
 * Altura 38 px, fondo semitransparente con blur, controles a la DERECHA
 * (convención Windows) con color macOS en hover (ADR-0033 §1.3).
 */
export function TitleBar({
  title,
  icon,
  actions,
  showMinMax = true,
  onMinimize,
  onToggleMaximize,
  onClose,
  maximized = false,
}: TitleBarProps): JSX.Element {
  const { t } = useI18n();
  const [isMax, setIsMax] = useState(maximized);

  const handleMinimize = () => (onMinimize ?? (() => undefined))();
  const handleMaximize = () => {
    setIsMax((m) => !m);
    (onToggleMaximize ?? (() => undefined))();
  };
  const handleClose = () => {
    if (onClose) onClose();
    else if (typeof window !== "undefined") window.close();
  };

  return (
    <Box
      component="header"
      // data-drag: the host/compositor uses this to detect the drag region
      data-winx-drag-region="true"
      sx={{
        display: "flex",
        alignItems: "center",
        height: 38,
        px: 1.25,
        gap: 1,
        bgcolor: glass.chrome,
        backdropFilter: glass.blur,
        WebkitBackdropFilter: glass.blur,
        borderBottom: `0.5px solid ${glass.border}`,
        userSelect: "none",
        WebkitAppRegion: "drag", // Electron-compatible hint; WPE host reads data attr
        flexShrink: 0,
      }}
    >
      {/* Left: icon + title */}
      {icon && (
        <Box sx={{ display: "flex", flexShrink: 0, WebkitAppRegion: "no-drag" }}>
          {icon}
        </Box>
      )}
      <Typography
        noWrap
        sx={{
          flex: 1,
          fontSize: "0.8rem",
          fontWeight: 600,
          letterSpacing: "0.01em",
          color: "rgba(255,255,255,0.88)",
          WebkitAppRegion: "drag",
        }}
      >
        {title}
      </Typography>

      {/* Right: app-injected actions + window controls */}
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ flexShrink: 0, WebkitAppRegion: "no-drag" }}
      >
        {actions}
        {/* Window control dots — gap between them */}
        <Stack direction="row" spacing="6px" alignItems="center">
          {showMinMax && (
            <>
              <ControlDot
                label={t("window.minimize")}
                hoverColor={glass.controlMinimize}
                glyph={<GlyphMinimize />}
                onClick={handleMinimize}
              />
              <ControlDot
                label={t(isMax ? "window.restore" : "window.maximize")}
                hoverColor={glass.controlMaximize}
                glyph={isMax ? <GlyphRestore /> : <GlyphMaximize />}
                onClick={handleMaximize}
              />
            </>
          )}
          <ControlDot
            label={t("window.close")}
            hoverColor={glass.controlClose}
            glyph={<GlyphClose />}
            onClick={handleClose}
          />
        </Stack>
      </Stack>
    </Box>
  );
}
