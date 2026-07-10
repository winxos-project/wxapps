// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Embebe xterm.js — base del terminal (ADR-0059) y de paneles de consola.
import { GLASS_BG, GLASS_FG } from "./index";

export interface XtermOptions {
  fontSize?: number;
  onData?: (data: string) => void;
}
export interface XtermHandle {
  write(data: string): void;
  fit(): void;
  dispose(): void;
}

/** Carga perezosa de xterm y monta una terminal con tema Glass. */
export async function mountXterm(el: HTMLElement, opts: XtermOptions = {}): Promise<XtermHandle> {
  const spec = "xterm";
  const mod: any = await import(/* @vite-ignore */ spec);
  const Term = mod.Terminal;
  const term = new Term({
    fontSize: opts.fontSize ?? 13,
    theme: { background: GLASS_BG, foreground: GLASS_FG },
    cursorBlink: true,
  });
  term.open(el);
  if (opts.onData) term.onData(opts.onData);
  return {
    write: (d: string) => term.write(d),
    fit: () => { try { term.resize(term.cols, term.rows); } catch { /* noop */ } },
    dispose: () => term.dispose(),
  };
}
