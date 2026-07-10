// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Design tokens shared across Tier 2 apps. Numeric units in px unless noted.

export const palette = {
  accent: {
    primary: "#0A84FF",
    secondary: "#30D158",
    danger: "#FF453A",
    warning: "#FFD60A",
    info: "#64D2FF",
  },
  dark: {
    background: "#0F1115",
    paper: "#171A21",
    border: "#2A2F3A",
    textPrimary: "#F2F4F8",
    textSecondary: "#A5ACBA",
  },
  light: {
    background: "#F7F8FA",
    paper: "#FFFFFF",
    border: "#E1E4EB",
    textPrimary: "#0E1116",
    textSecondary: "#5B6472",
  },
  highContrast: {
    background: "#000000",
    paper: "#0A0A0A",
    border: "#FFFFFF",
    textPrimary: "#FFFFFF",
    textSecondary: "#FFFFFF",
  },
} as const;

export const spacing = { base: 4 } as const; // MUI multiplier
export const radius = { sm: 6, md: 10, lg: 16, xl: 20, pill: 999 } as const;
export const elevation = { panel: 8, popover: 16, modal: 24 } as const;

/** Glass / frosted-glass design tokens (dark mode) — top bar, dock, windows. */
export const glass = {
  panel:  "hsla(222, 29%,  8%, 0.72)",
  chrome: "hsla(222, 29%, 10%, 0.88)",
  window: "hsla(222, 29%,  7%, 0.96)",
  border: "rgba(255, 255, 255, 0.08)",
  inset:  "rgba(255, 255, 255, 0.05)",
  blur:       "blur(20px)",
  blurStrong: "blur(28px)",
  shadowWindow: "0 24px 80px rgba(0,0,0,0.8), 0 0 0 0.5px rgba(255,255,255,0.06)",
  controlClose:    "#FF5F57",
  controlMinimize: "#FFBE2E",
  controlMaximize: "#28C840",
} as const;

/**
 * Light-mode glass tokens — frosted white surfaces (blur 8 px, opacity 0.85).
 * Reduced blur (8 px) avoids the washed-out look on bright backgrounds; higher
 * opacity (0.85) keeps text readable without heavy blur.
 */
export const glassLight = {
  panel:  "hsla(220, 20%, 100%, 0.72)",
  chrome: "hsla(220, 20%,  98%, 0.88)",
  window: "hsla(220, 20%, 100%, 0.96)",
  border: "rgba(0, 0, 0, 0.08)",
  inset:  "rgba(0, 0, 0, 0.04)",
  blur:       "blur(8px)",
  blurStrong: "blur(16px)",
  shadowWindow: "0 24px 80px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.06)",
  controlClose:    "#FF5F57",
  controlMinimize: "#FFBE2E",
  controlMaximize: "#28C840",
} as const;

// ADR-0024 motion — durations in ms.
export const motion = {
  fast: 120,
  base: 200,
  slow: 320,
  easing: {
    standard: "cubic-bezier(0.2, 0, 0, 1)",
    decelerate: "cubic-bezier(0, 0, 0, 1)",
    accelerate: "cubic-bezier(0.3, 0, 1, 1)",
  },
} as const;

export const typography = {
  fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
  fontFamilyMono: "'JetBrains Mono', 'Cascadia Code', ui-monospace, monospace",
  sizeBase: 14,
} as const;
