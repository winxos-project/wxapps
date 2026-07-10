// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// StatusChip — chip semántico con color coherente por estado. Evita que cada
// app elija colores distintos para "activo", "nuevo", "obsoleto", etc.

import Chip, { type ChipProps } from "@mui/material/Chip";

export type Status =
  | "active"
  | "inactive"
  | "new"
  | "deprecated"
  | "success"
  | "warning"
  | "error"
  | "info"
  | "neutral";

const MAP: Record<Status, { color: ChipProps["color"]; variant: ChipProps["variant"] }> = {
  active: { color: "primary", variant: "filled" },
  inactive: { color: "default", variant: "outlined" },
  new: { color: "secondary", variant: "filled" },
  deprecated: { color: "warning", variant: "outlined" },
  success: { color: "success", variant: "outlined" },
  warning: { color: "warning", variant: "outlined" },
  error: { color: "error", variant: "outlined" },
  info: { color: "info", variant: "outlined" },
  neutral: { color: "default", variant: "outlined" },
};

export interface StatusChipProps extends Omit<ChipProps, "color" | "variant"> {
  status: Status;
}

export function StatusChip({ status, size = "small", ...rest }: StatusChipProps) {
  const { color, variant } = MAP[status];
  return <Chip color={color} variant={variant} size={size} {...rest} />;
}
