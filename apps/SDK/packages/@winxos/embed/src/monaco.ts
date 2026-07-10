// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Embebe el editor Monaco (motor de VSCodium) — base de `winx-code`.
import { GLASS_BG, GLASS_FG } from "./index";

export interface MonacoOptions {
  value?: string;
  language?: string;
  readOnly?: boolean;
}
export interface MonacoHandle {
  getValue(): string;
  setValue(v: string): void;
  dispose(): void;
}

/** Carga perezosa de monaco-editor y monta un editor con tema Glass. */
export async function mountMonaco(el: HTMLElement, opts: MonacoOptions = {}): Promise<MonacoHandle> {
  const spec = "monaco-editor";
  const monaco: any = await import(/* @vite-ignore */ spec);
  monaco.editor.defineTheme("winx-glass", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: { "editor.background": GLASS_BG, "editor.foreground": GLASS_FG },
  });
  const ed = monaco.editor.create(el, {
    value: opts.value ?? "",
    language: opts.language ?? "plaintext",
    readOnly: opts.readOnly ?? false,
    theme: "winx-glass",
    automaticLayout: true,
    minimap: { enabled: false },
  });
  return {
    getValue: () => ed.getValue(),
    setValue: (v: string) => ed.setValue(v),
    dispose: () => ed.dispose(),
  };
}
