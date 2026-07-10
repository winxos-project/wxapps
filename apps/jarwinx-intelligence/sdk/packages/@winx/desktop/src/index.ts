// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tipos para @winx/desktop — gestión de ventanas WinX nativas.
 * En modo web estas llamadas son no-ops silenciosas.
 */

export interface WindowOptions {
  title: string;
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  icon?: string;
}

export interface WinXWindow {
  /** Elemento DOM raíz donde montar el árbol React. */
  container: HTMLElement;
  setTitle(title: string): void;
  setMenu(menu: WinXMenu): void;
  close(): void;
}

export interface MenuItemTemplate {
  label?: string;
  type?: "separator";
  role?: "quit" | "copy" | "paste" | "undo" | "redo";
  accelerator?: string;
  click?: () => void;
  submenu?: MenuItemTemplate[];
}

export interface WinXMenu {
  readonly items: MenuItemTemplate[];
}

export interface OpenDialogOptions {
  filters?: Array<{ name: string; extensions: string[] }>;
  properties?: Array<"openFile" | "openDirectory" | "multiSelections">;
}

export interface OpenDialogResult {
  canceled: boolean;
  filePaths: string[];
}

export interface TrayOptions {
  tooltip?: string;
  contextMenu?: WinXMenu;
}

export { Window, Menu, Tray, Dialog } from "./mock";
