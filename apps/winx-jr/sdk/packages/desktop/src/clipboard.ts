// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Portapapeles del sistema (ADR-0062). El compositor implementa wl_data_device
// + primary-selection; estas APIs llegan al host por el puente. El historial y
// la política de privacidad viven en el panel (winx-panel/clipboard).

import { call } from "./_bridge.ts";

export type ClipboardKind = "text" | "image" | "files";

export interface ClipboardContent {
  kind: ClipboardKind;
  /** Texto (kind="text"). */
  text?: string;
  /** Imagen PNG en base64 (kind="image"). */
  imageBase64?: string;
  /** Rutas (kind="files"). */
  files?: string[];
}

export async function readText(): Promise<string> {
  return call<string>("clipboard.readText");
}

export async function writeText(text: string): Promise<void> {
  await call("clipboard.writeText", { text });
}

/** Lee el contenido actual del portapapeles con su tipo (texto/imagen/archivos). */
export async function read(): Promise<ClipboardContent> {
  return call<ClipboardContent>("clipboard.read");
}

/** Escribe una imagen PNG (base64) en el portapapeles. */
export async function writeImage(imageBase64: string): Promise<void> {
  await call("clipboard.writeImage", { imageBase64 });
}

/** Escribe una lista de rutas de archivo (para pegar/DnD). */
export async function writeFiles(files: string[]): Promise<void> {
  await call("clipboard.writeFiles", { files });
}
