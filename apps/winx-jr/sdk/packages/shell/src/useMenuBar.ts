// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useEffect } from "react";

// ── Types ──────────────────────────────────────────────────────────────────

export interface MenuBarAction {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  action: () => void;
}

export interface MenuBarMenu {
  label: string;
  items: MenuBarAction[];
}

// ── Hook ───────────────────────────────────────────────────────────────────

/**
 * Declara los menús de la barra superior global para la app activa.
 *
 * Diseño forward-compatible: cuando la app corre dentro de un WPE WebView y
 * el bridge de WinX esté disponible, este hook notificará al `WinxTopBar` del
 * panel vía IPC (`menuBar.setMenus`). Por ahora es un stub que establece la
 * API pública — los apps pueden adoptarlo desde ya sin cambios futuros.
 *
 * Roadmap:
 *   Phase 13 — conectar al bridge: `__winxBridge.notify("menuBar.setMenus", menus)`
 *   Phase 14 — menús nativos vía wlr-layer-shell protocol extension.
 *
 * @param menus  Lista de menús que la app quiere mostrar en la barra global.
 *               Llama `setMenus([])` (o deja de montar el componente que usa
 *               el hook) para limpiar los menús al destruir la vista.
 *
 * @example
 * ```tsx
 * useMenuBar([
 *   {
 *     label: t("menu.file"),
 *     items: [
 *       { label: t("menu.file.newFolder"), shortcut: "Ctrl+Shift+N", action: createFolder },
 *       { label: t("menu.file.close"),     shortcut: "Ctrl+W",       action: () => window.close() },
 *     ],
 *   },
 *   {
 *     label: t("menu.view"),
 *     items: [
 *       { label: t("menu.view.icons"),  action: () => setView("icons") },
 *       { label: t("menu.view.list"),   action: () => setView("list")  },
 *     ],
 *   },
 * ]);
 * ```
 */
export function useMenuBar(menus: MenuBarMenu[]): void {
  useEffect(() => {
    // Stub: notify global top bar when bridge becomes available.
    const bridge = (globalThis as Record<string, unknown>)["__winxBridge"] as
      | { notify?: (method: string, params: unknown) => void }
      | undefined;

    bridge?.notify?.("menuBar.setMenus", { menus });

    return () => {
      // Clear menus when the component unmounts (app loses focus / closes).
      bridge?.notify?.("menuBar.setMenus", { menus: [] });
    };
    // menus is intentionally NOT in deps — apps should memo the array themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
