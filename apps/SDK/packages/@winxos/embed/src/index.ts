// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Patron P2 (ADR-0078/0052): embeber MOTORES web (no reescribirlos) en winx-jr en
// lugar de Electron. Cada loader importa su motor de forma perezosa con un
// specifier en variable (evita que el bundler lo resuelva en build; el motor es
// peer-dep opcional, igual que el patron @noble en NOTAS-INGENIERIA.md §11).
export { mountMonaco, type MonacoHandle, type MonacoOptions } from "./monaco";
export { mountXterm, type XtermHandle, type XtermOptions } from "./xterm";
export { mountPdf, type PdfHandle, type PdfOptions } from "./pdf";

/** Tokens Glass compartidos por los motores embebidos (fondo WinX oscuro). */
export const GLASS_BG = "hsla(222,29%,8%,0.96)";
export const GLASS_FG = "#e7ebf3";
export const GLASS_ACCENT = "#4c8dff";
