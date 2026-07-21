// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { WinxMode } from "@winxos/theme";

interface ModeContextValue {
  mode: WinxMode;
  setMode: (m: WinxMode) => void;
  /** Alterna claro ↔ oscuro (alto contraste se conserva como estado explícito). */
  toggle: () => void;
}

const ModeContext = createContext<ModeContextValue | null>(null);

const STORAGE_KEY = "winx.mode";

/** Detecta el modo preferido del sistema (cae a oscuro, estética WinX por defecto). */
export function detectMode(): WinxMode {
  if (typeof matchMedia !== "undefined") {
    if (matchMedia("(prefers-contrast: more)").matches) return "highContrast";
    if (matchMedia("(prefers-color-scheme: light)").matches) return "light";
  }
  return "dark";
}

export interface ModeProviderProps {
  initialMode?: WinxMode;
  children: ReactNode;
}

export function ModeProvider({ initialMode, children }: ModeProviderProps): JSX.Element {
  const [mode, setModeState] = useState<WinxMode>(() => {
    if (initialMode) return initialMode;
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY) as WinxMode | null;
      if (saved === "light" || saved === "dark" || saved === "highContrast") return saved;
    }
    return detectMode();
  });

  const setMode = useCallback((m: WinxMode) => {
    setModeState(m);
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, m);
  }, []);

  const toggle = useCallback(() => {
    setModeState((prev) => {
      const next: WinxMode = prev === "light" ? "dark" : "light";
      if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.winxMode = mode;
    }
  }, [mode]);

  const value = useMemo<ModeContextValue>(() => ({ mode, setMode, toggle }), [mode, setMode, toggle]);

  return <ModeContext.Provider value={value}>{children}</ModeContext.Provider>;
}

/** Hook del modo de color. Fuera de provider devuelve modo oscuro fijo. */
export function useMode(): ModeContextValue {
  const ctx = useContext(ModeContext);
  if (!ctx) {
    return { mode: "dark", setMode: () => undefined, toggle: () => undefined };
  }
  return ctx;
}
