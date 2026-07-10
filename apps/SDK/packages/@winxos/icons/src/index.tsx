// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Font Awesome 7 Free (CC BY 4.0) wrapper.
// Apps MUST NOT import @mui/icons-material; only this component is allowed.
// Brand icons (FA "brands" family) are EXCLUDED from WinX builds.
//
// Rendering: emits a canonical Font Awesome `<i class="fa-solid fa-house">`
// element. At runtime WinX ships the FA7 Free CSS + webfont (regular/solid
// only) so the glyph resolves natively; the `data-winx-icon*` attributes let
// the optional system sprite renderer swap in an inline <svg> when present.

import type { CSSProperties } from "react";
import { Box } from "@mui/material";
import { ICON_CATALOG, type IconName, type IconStyle } from "./catalog";

export interface FaIconProps {
  name: IconName;
  style?: IconStyle; // "solid" | "regular" — default "regular"
  size?: number;
  /** MUI color token (e.g. "primary.main") or CSS color */
  color?: string;
  title?: string;
  sx?: CSSProperties;
}

export function FaIcon({ name, style = "regular", size = 16, color, title, sx }: FaIconProps) {
  if (!ICON_CATALOG.has(name)) {
    if (typeof console !== "undefined") {
      console.warn(`[@winxos/icons] Unknown icon "${name}". Check src/catalog.ts.`);
    }
  }
  const decorative = title === undefined;
  return (
    <Box
      component="i"
      className={`fa-${style} fa-${name}`}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        fontSize: size,
        lineHeight: 1,
        color,
        // CSS var consumed by the optional system sprite renderer.
        ["--winx-icon" as never]: `var(--fa-${style}-${name})`,
        ...sx,
      }}
      data-winx-icon={name}
      data-winx-icon-style={style}
    />
  );
}

export { ICON_CATALOG, type IconName, type IconStyle };
