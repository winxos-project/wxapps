// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Barra de menús GLOBAL (ADR-0090): la app .wxapp NO dibuja su barra de menús
// dentro de la ventana; PUBLICA un modelo de menú serializable al topbar del
// escritorio (panel `AppMenuBar`, estilo macOS) vía el bridge. La invocación de
// un ítem la hace el compositor inyectando su ATAJO de teclado a la ventana
// enfocada — por eso cada ítem accionable debe llevar `shortcut`, y la app debe
// manejar ese atajo (como ya hace con su listener de teclado).
//
//   const model = useMemo<WinxMenuModel>(() => ({ menus: [
//     { label: "Ver", items: [{ id:"sci", label:"Científica", shortcut:"Ctrl+2",
//       checked: mode === "sci" }] } ] }), [mode]);
//   useWinxAppMenu(model);

import { useEffect } from "react";

/** Ítem de menú serializable (sin funciones: cruza procesos hacia el panel). */
export interface WinxMenuModelItem {
  /** id estable (para el canal de invocación de reserva; opcional si hay `shortcut`). */
  id?: string;
  label?: string;
  /** Atajo mostrado a la derecha y usado para invocar ("Ctrl+2", "F1", "Super+J"). */
  shortcut?: string;
  enabled?: boolean; // default true
  checked?: boolean; // ítems conmutables (✓)
  divider?: boolean;
}

export interface WinxMenuModelMenu {
  label: string;
  items: WinxMenuModelItem[];
}

export interface WinxMenuModel {
  menus: WinxMenuModelMenu[];
}

interface WinxBridgeLike {
  call?: (method: string, params: unknown) => unknown;
}
function bridge(): WinxBridgeLike | undefined {
  return (globalThis as { __winxBridge?: WinxBridgeLike }).__winxBridge;
}

/**
 * Publica el modelo de menú de la app al topbar (panel) cada vez que cambia.
 * En el host (winx-runtime) `window.setMenu` es no-op → la app no rompe.
 * No renderiza nada: la app deja de dibujar su propia barra de menús.
 */
export function useWinxAppMenu(model: WinxMenuModel): void {
  const key = JSON.stringify(model);
  useEffect(() => {
    try { bridge()?.call?.("window.setMenu", { menu: model }); }
    catch { /* sin bridge: nada que publicar */ }
    // Al desmontar, limpia el menú del topbar.
    return () => { try { bridge()?.call?.("window.setMenu", { menu: { menus: [] } }); } catch { /* */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Menú "Ayuda" estándar como MODELO (idéntico en todas las apps, ADR-0090 §2).
 * El panel también lo ofrece como fallback; aquí lo exponemos para que una app
 * pueda incluirlo en su modelo publicado. Todos los ítems llevan atajo para que
 * la invocación por inyección de atajo funcione.
 */
export function winxHelpMenuModel(appName: string): WinxMenuModelMenu {
  return {
    label: "Ayuda",
    items: [
      { id: "help.docs", label: "Documentación", shortcut: "F1" },
      { id: "help.shortcuts", label: "Atajos de teclado", shortcut: "Ctrl+/" },
      { divider: true },
      { id: "help.jarwinx", label: "Preguntar a JarWinX", shortcut: "Super+J" },
      { id: "help.about", label: `Acerca de ${appName}`, shortcut: "Ctrl+Shift+A" },
    ],
  };
}
