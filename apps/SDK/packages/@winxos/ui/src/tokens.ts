// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Design tokens — ÚNICA fuente de verdad del aspecto de las apps .wxapp.
// El tema MUI (theme.ts), los estilos globales (GlobalStyles.tsx) y los
// componentes leen de aquí. No hardcodees colores/tamaños en las apps: usa
// estos tokens (o el tema que los expone) para mantener el aspecto homogéneo.
//
// Valores consolidados a partir de los temas previos divergentes
// (winx-mcp · winx-terminal · winx-crea) y del Glass Design System (ADR-0033).

/** Paletas por esquema. El acento se sobreescribe con el del SO si lo inyecta. */
export const palette = {
  light: {
    primary: "#5b54e6",
    secondary: "#0fb5a8",
    background: "#f5f6fa",
    paper: "#ffffff",
    text: "#1a1d27",
    textSecondary: "#5a6072",
    divider: "rgba(20, 23, 35, 0.12)",
    tooltipBg: "rgba(33, 35, 45, 0.95)",
    success: "#2e9e6b",
    warning: "#c77b1c",
    error: "#d3503e",
    info: "#3b74d6",
  },
  dark: {
    primary: "#8b85ff",
    secondary: "#3ad6c8",
    background: "#0f1117",
    paper: "#171a22",
    text: "#f2f3f8",
    textSecondary: "#c4cad8",
    divider: "rgba(255, 255, 255, 0.12)",
    tooltipBg: "rgba(48, 52, 66, 0.96)",
    success: "#4fc98a",
    warning: "#e0a24a",
    error: "#f0715f",
    info: "#5d92ef",
  },
} as const;

/**
 * Acento de respaldo del SDK (web-bridge) por si una app no usa estas paletas.
 * Es informativo: el tema usa `palette.{light,dark}.primary` por defecto.
 */
export const fallbackAccent = "#7c4dff";

/** Tipografía: una sola familia y una escala de tamaños fija y consistente. */
export const typography = {
  fontFamily:
    '"Inter", "Segoe UI Variable", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Helvetica Neue", Arial, sans-serif',
  fontFamilyMono:
    '"Cascadia Code", "JetBrains Mono", "SF Mono", Consolas, "Courier New", monospace',
  // Base 14px (htmlFontSize 16): punto medio entre el 13 nativo y el 16 web.
  baseSize: 14,
  // Escala en rem (relativa a 16px). No inventes tamaños fuera de esta escala.
  scale: {
    h1: { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.2 }, // 28
    h2: { fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25 }, // 24
    h3: { fontSize: "1.25rem", fontWeight: 700, lineHeight: 1.3 }, // 20
    h4: { fontSize: "1.125rem", fontWeight: 600, lineHeight: 1.35 }, // 18
    h5: { fontSize: "1rem", fontWeight: 600, lineHeight: 1.4 }, // 16
    h6: { fontSize: "0.9375rem", fontWeight: 700, lineHeight: 1.4 }, // 15
    subtitle1: { fontSize: "0.9375rem", fontWeight: 600, lineHeight: 1.45 }, // 15
    subtitle2: { fontSize: "0.8125rem", fontWeight: 600, lineHeight: 1.45 }, // 13
    body1: { fontSize: "0.875rem", lineHeight: 1.5 }, // 14
    body2: { fontSize: "0.8125rem", lineHeight: 1.5 }, // 13
    button: { fontSize: "0.875rem", fontWeight: 600 }, // 14
    caption: { fontSize: "0.75rem", lineHeight: 1.4 }, // 12
    overline: {
      fontSize: "0.6875rem", // 11
      fontWeight: 700,
      letterSpacing: "0.08em",
      lineHeight: 1.4,
    },
  },
} as const;

/** Radios de esquina. `md` es el radio por defecto del tema (cajas/cards). */
export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

/** Unidad base de espaciado (MUI `spacing`): 8px. Usa múltiplos (0.5, 1, 2…). */
export const spacingUnit = 8;

/** Tratamiento Glass (chrome translúcido, ADR-0033). Gated por data-winx-glass. */
export const glass = {
  blur: 20,
  blurChrome: 8,
  saturate: 150,
  surfaceAlphaLight: 0.72,
  surfaceAlphaDark: 0.62,
  borderAlphaLight: 0.18,
  borderAlphaDark: 0.14,
} as const;

/** Movimiento: duraciones y curva estándar (coherente con MUI). */
export const motion = {
  short: 150,
  standard: 200,
  easing: "cubic-bezier(0.4, 0, 0.2, 1)",
} as const;

/**
 * Tooltips: aparición consistente con una breve pausa de cortesía.
 * `enterDelay: 300` → espera antes del primer tooltip (evita parpadeo al barrer).
 * `enterNextDelay: 0` → al moverte entre botones de una barra, instantáneo a partir del 2º.
 */
export const tooltip = {
  enterDelay: 300,
  enterNextDelay: 0,
  leaveDelay: 0,
  transition: 120,
  maxWidth: 280,
} as const;

/** Anillo de foco/selección reutilizable (usa la variable CSS del tema). */
export const focusRing = "0 0 0 1px var(--mui-palette-primary-main)";

export type ColorScheme = "light" | "dark";
