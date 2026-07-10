// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Detecta si la app corre en WinX OS JR nativo o en un navegador web.
 *
 * - "native" → escritorio WinX OS JR: winx-jr inyecta `globalThis.__winxBridge`
 *   en cada página (cog/WPE). La identidad la gestiona el SO (login del greeter)
 *   → NO se pide login del "JarWinX Server". Antes solo miraba
 *   `process.winxRuntime`, que no existe en el webview WPE → siempre "web" →
 *   login espurio en el escritorio (rc12).
 * - "web"    → navegador (JarWinX Server remoto o dev local).
 */
function detectRuntime(): "native" | "web" {
  if (
    typeof globalThis !== "undefined" &&
    (globalThis as { __winxBridge?: unknown }).__winxBridge
  ) {
    return "native";
  }
  if (typeof process !== "undefined" && "winxRuntime" in process) {
    return "native";
  }
  return "web";
}

export const runtime: "native" | "web" = detectRuntime();
