// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Utilidades de accesibilidad (WCAG 2.1).
 *
 * Estas funciones son puras (sin DOM) y se usan tanto en tests
 * como potencialmente en validación en tiempo de diseño.
 */

/** Convierte un canal sRGB [0-1] a valor lineal para el cálculo de luminancia. */
export function toLinearChannel(c: number): number {
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Calcula la luminancia relativa de un color según WCAG 2.1 §1.4.3. */
export function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * toLinearChannel(r) +
    0.7152 * toLinearChannel(g) +
    0.0722 * toLinearChannel(b)
  );
}

/**
 * Parsea un color hex `#RRGGBB` en canales [0-1].
 * Lanza si el formato no es válido.
 */
export function hexToNormalizedRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Color hex no válido: "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

/**
 * Calcula la relación de contraste entre dos colores hex (WCAG).
 *
 * Resultado ∈ [1, 21]. Más alto = mayor contraste.
 * - WCAG AA texto normal: ≥ 4.5
 * - WCAG AA texto grande / UI: ≥ 3.0
 * - WCAG AAA texto normal: ≥ 7.0
 */
export function contrastRatio(hex1: string, hex2: string): number {
  const [r1, g1, b1] = hexToNormalizedRgb(hex1);
  const [r2, g2, b2] = hexToNormalizedRgb(hex2);
  const l1 = relativeLuminance(r1, g1, b1);
  const l2 = relativeLuminance(r2, g2, b2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** WCAG AA para texto normal (≥ 4.5:1). */
export function passesWcagAA(hex1: string, hex2: string): boolean {
  return contrastRatio(hex1, hex2) >= 4.5;
}

/** WCAG AA para texto grande / componentes UI (≥ 3:1). */
export function passesWcagAALarge(hex1: string, hex2: string): boolean {
  return contrastRatio(hex1, hex2) >= 3.0;
}
