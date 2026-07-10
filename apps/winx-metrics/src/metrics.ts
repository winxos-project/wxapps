// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure presentation helpers for the metrics bars (testable).

export type Level = "ok" | "warn" | "crit";

/** Threshold level for a 0–100 usage percentage. */
export function level(pct: number): Level {
  if (pct >= 90) return "crit";
  if (pct >= 70) return "warn";
  return "ok";
}

/** MUI LinearProgress colour for a usage percentage. */
export function barColor(pct: number): "success" | "warning" | "error" {
  const l = level(pct);
  return l === "crit" ? "error" : l === "warn" ? "warning" : "success";
}
