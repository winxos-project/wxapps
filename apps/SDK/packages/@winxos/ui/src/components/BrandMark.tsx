// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// WinxLogo — marca "W" de WinX OS como SvgIcon (hereda tamaño y `color`).
// Placeholder geométrico: una app puede sustituirlo por su propio icono de
// 256px en `icons/` (wxapp.toml). Para el chrome común, usa esta marca.

import SvgIcon, { type SvgIconProps } from "@mui/material/SvgIcon";

export function WinxLogo(props: SvgIconProps) {
  return (
    <SvgIcon viewBox="0 0 24 24" {...props}>
      <path
        fill="currentColor"
        d="M2 4h3.1l2.85 10.3L11 4h2l3.05 10.3L18.9 4H22l-4.5 16h-3l-2.5-8.7L7.5 20h-3L2 4Z"
      />
    </SvgIcon>
  );
}
