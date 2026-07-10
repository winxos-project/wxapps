// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Implementación mock de @winx/desktop para desarrollo en navegador.
 * En WinX OS JR nativo el runtime inyecta la implementación real.
 */

import type {
  WindowOptions,
  WinXWindow,
  MenuItemTemplate,
  WinXMenu,
  OpenDialogOptions,
  OpenDialogResult,
} from "./index";

class MockWindow implements WinXWindow {
  container: HTMLElement;

  constructor(private options: WindowOptions) {
    // En modo web, usar el div#root existente o crear uno
    const existing = document.getElementById("root");
    if (existing) {
      this.container = existing;
    } else {
      const div = document.createElement("div");
      div.id = "root";
      document.body.appendChild(div);
      this.container = div;
    }
    document.title = options.title;
    console.log(`[DESKTOP MOCK] Window.create → "${options.title}" ${options.width}×${options.height}`);
  }

  setTitle(title: string): void {
    document.title = title;
  }

  setMenu(_menu: WinXMenu): void {
    // No-op en modo web
  }

  close(): void {
    console.log("[DESKTOP MOCK] Window.close()");
  }
}

class MockMenu implements WinXMenu {
  items: MenuItemTemplate[];

  private constructor(items: MenuItemTemplate[]) {
    this.items = items;
  }

  static fromTemplate(template: MenuItemTemplate[]): MockMenu {
    return new MockMenu(template);
  }
}

class MockTray {
  constructor(icon: string) {
    console.log(`[DESKTOP MOCK] Tray creado con icono: ${icon}`);
  }

  setToolTip(tooltip: string): void {
    console.log(`[DESKTOP MOCK] Tray tooltip: ${tooltip}`);
  }

  setContextMenu(_menu: WinXMenu): void {
    // No-op en modo web
  }
}

class MockDialog {
  static async showOpenDialog(
    _options: OpenDialogOptions
  ): Promise<OpenDialogResult> {
    console.log("[DESKTOP MOCK] Dialog.showOpenDialog (mock → cancelado)");
    return { canceled: true, filePaths: [] };
  }

  static async showSaveDialog(): Promise<{ canceled: boolean; filePath?: string }> {
    console.log("[DESKTOP MOCK] Dialog.showSaveDialog (mock → cancelado)");
    return { canceled: true };
  }
}

export const Window = {
  create: async (options: WindowOptions): Promise<MockWindow> => {
    return new MockWindow(options);
  },
};

export const Menu = MockMenu;
export const Tray = MockTray;
export const Dialog = MockDialog;
