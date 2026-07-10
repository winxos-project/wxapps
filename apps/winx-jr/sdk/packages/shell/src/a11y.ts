// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Accesibilidad (ADR-0066 §EXP-7): ajustes de alto contraste, escala de fuente,
// reduce-motion/transparency, cursor grande y filtros de daltonismo. El árbol
// AT-SPI2 y Orca son del host; aquí vive el modelo de ajustes, su lectura desde
// org.freedesktop.appearance y su traducción a efectos glass / variables CSS. Puro.

export type ColorFilter = "none" | "protanopia" | "deuteranopia" | "tritanopia";

export interface A11ySettings {
  highContrast: boolean;
  /** Escala de fuente/UI 1.0..2.0. */
  fontScale: number;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  largeCursor: boolean;
  colorFilter: ColorFilter;
}

export const DEFAULT_A11Y: A11ySettings = {
  highContrast: false,
  fontScale: 1,
  reduceMotion: false,
  reduceTransparency: false,
  largeCursor: false,
  colorFilter: "none",
};

export const MIN_SCALE = 1;
export const MAX_SCALE = 2;

export function clampScale(scale: number): number {
  if (Number.isNaN(scale)) return 1;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Pistas del portal org.freedesktop.appearance. */
export interface AppearanceHints {
  /** 0 normal, 1 alto contraste (igual que el portal). */
  contrast?: number;
  "reduce-motion"?: boolean;
  "reduce-transparency"?: boolean;
}

/** Deriva ajustes parciales desde el portal de apariencia (no fuerza el resto). */
export function fromAppearance(hints: AppearanceHints): Partial<A11ySettings> {
  const out: Partial<A11ySettings> = {};
  if (hints.contrast !== undefined) out.highContrast = hints.contrast >= 1;
  if (hints["reduce-motion"] !== undefined) out.reduceMotion = hints["reduce-motion"];
  if (hints["reduce-transparency"] !== undefined) out.reduceTransparency = hints["reduce-transparency"];
  return out;
}

export interface GlassEffects {
  blur: boolean;
  animations: boolean;
  transparency: boolean;
}

/** Efectos glass efectivos: alto contraste y reduce-* desactivan blur/transparencia/animación. */
export function glassEffects(a: A11ySettings): GlassEffects {
  const transparency = !a.reduceTransparency && !a.highContrast;
  return {
    animations: !a.reduceMotion,
    transparency,
    blur: transparency && !a.reduceMotion,
  };
}

/** Variables CSS derivadas para aplicar en :root (panel + apps). */
export function cssVars(a: A11ySettings): Record<string, string> {
  const fx = glassEffects(a);
  return {
    "--winx-font-scale": String(clampScale(a.fontScale)),
    "--winx-blur": fx.blur ? "12px" : "0px",
    "--winx-surface-alpha": fx.transparency ? "0.72" : "1",
    "--winx-motion": fx.animations ? "1" : "0",
    "--winx-contrast": a.highContrast ? "high" : "normal",
    "--winx-cursor-scale": a.largeCursor ? "1.6" : "1",
    "--winx-color-filter": a.colorFilter,
  };
}
