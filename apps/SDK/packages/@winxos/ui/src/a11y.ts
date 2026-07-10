// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Accesibilidad (ADR-0066) — aplica los ajustes a11y del tema compartido a la
// raíz del documento. Un único helper sirve para TODAS las apps .wxapp y para el
// panel (cada cog es un proceso distinto, así que cada uno aplica los suyos).
//
//   import { startA11ySync } from "@winxos/ui";
//   useEffect(() => startA11ySync(), []);            // apps (escala incluida)
//   useEffect(() => startA11ySync({ scale: false })) // panel (sin zoom de chrome)
//
// Mecanismo (host-doable, sin compositor):
//  - reduce-motion       → CSS global que neutraliza animaciones/transiciones.
//  - reduce-transparency → CSS global que elimina blur/acrílico (backdrop-filter).
//  - alto contraste      → sobrescribe las CSS vars de MUI (apps con cssVariables)
//                          + foco amarillo grueso; implica sin-transparencia.
//  - uiScale             → `zoom` en la raíz (escala layout+fuentes). Solo apps.
//
// AT-SPI2/Orca (lector de pantalla), sticky/slow/bounce keys y el magnificador
// son de nivel compositor/entrada y se cablean aparte (no en el host del DOM).

export interface A11ySettings {
  uiScale: number;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  highContrast: boolean;
}

const STYLE_ID = "winx-a11y-global";

const A11Y_CSS = `
:root { --winx-ui-scale: 1; }

/* Reduce motion (ADR-0066): neutraliza animaciones y transiciones. */
:root[data-winx-reduce-motion="true"] *,
:root[data-winx-reduce-motion="true"] *::before,
:root[data-winx-reduce-motion="true"] *::after {
  animation-duration: 1ms !important;
  animation-delay: -1ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 1ms !important;
  transition-delay: 0ms !important;
  scroll-behavior: auto !important;
}

/* Reduce transparency (ADR-0066): elimina blur/acrílico del Glass. */
:root[data-winx-reduce-transparency="true"] * {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* Alto contraste (ADR-0066): paleta WCAG negro/blanco/amarillo. Sobrescribe las
   CSS vars de MUI (apps con cssVariables) Y, de forma robusta, las clases de
   superficie MUI (algunas vars de paleta quedan bajo el selector de esquema y no
   se alcanzan por var; el panel además reconstruye el tema con
   winxTheme("highContrast")). Todo monocromo blanco/amarillo sobre negro. */
:root[data-winx-high-contrast="true"] {
  --mui-palette-background-default: #000000;
  --mui-palette-background-paper: #000000;
  --mui-palette-text-primary: #ffffff;
  --mui-palette-text-secondary: #ffffff;
  --mui-palette-divider: #ffffff;
  --mui-palette-primary-main: #ffff00;
  --mui-palette-primary-contrastText: #000000;
  --mui-palette-secondary-main: #ffff00;
  --mui-palette-action-active: #ffffff;
  --mui-palette-action-hover: rgba(255, 255, 255, 0.22);
  --mui-palette-action-selected: rgba(255, 255, 0, 0.35);
  --mui-palette-Tooltip-bg: #ffffff;
}
:root[data-winx-high-contrast="true"] body { background: #000 !important; color: #fff !important; }
:root[data-winx-high-contrast="true"] .MuiPaper-root,
:root[data-winx-high-contrast="true"] .MuiDrawer-paper,
:root[data-winx-high-contrast="true"] .MuiAppBar-root,
:root[data-winx-high-contrast="true"] .MuiCard-root,
:root[data-winx-high-contrast="true"] .MuiMenu-paper,
:root[data-winx-high-contrast="true"] .MuiPopover-paper,
:root[data-winx-high-contrast="true"] .MuiDialog-paper,
:root[data-winx-high-contrast="true"] .MuiAlert-root {
  background-color: #000 !important;
  background-image: none !important;
  color: #fff !important;
  border: 1px solid #fff !important;
}
:root[data-winx-high-contrast="true"] .MuiTypography-root,
:root[data-winx-high-contrast="true"] .MuiListItemText-primary,
:root[data-winx-high-contrast="true"] .MuiListItemIcon-root,
:root[data-winx-high-contrast="true"] .MuiSvgIcon-root,
:root[data-winx-high-contrast="true"] .MuiInputBase-input,
:root[data-winx-high-contrast="true"] .MuiButton-root {
  color: #fff !important;
}
:root[data-winx-high-contrast="true"] .MuiListItemText-secondary,
:root[data-winx-high-contrast="true"] a {
  color: #ffff00 !important;
}
:root[data-winx-high-contrast="true"] .MuiButton-root,
:root[data-winx-high-contrast="true"] .MuiChip-root {
  border: 1px solid #fff !important;
}
:root[data-winx-high-contrast="true"] .MuiDivider-root { border-color: #fff !important; }
/* Chrome del panel (topbar/dock) — usa tokens Glass directos, no paleta MUI. */
:root[data-winx-high-contrast="true"] [data-winx-topbar],
:root[data-winx-high-contrast="true"] [data-winx-dock] {
  background: #000 !important;
  background-color: #000 !important;
  border: 1px solid #fff !important;
}
:root[data-winx-high-contrast="true"] :focus-visible {
  outline: 3px solid #ffff00 !important;
  outline-offset: 2px !important;
}
`;

function ensureGlobalStyle(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = A11Y_CSS;
  document.head.appendChild(el);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function setFlag(root: HTMLElement, key: string, on: boolean): void {
  root.setAttribute(key, on ? "true" : "false");
}

export interface ApplyA11yOptions {
  /** Aplica el zoom de escala de UI. El panel pasa `false` (rompería el hit-test
   *  del orbe y el reporte de zonas, calculados con constantes CSS). */
  scale?: boolean;
}

/** Aplica los ajustes a11y indicados a la raíz del documento (idempotente). */
export function applyA11y(s: Partial<A11ySettings>, opts: ApplyA11yOptions = {}): void {
  if (typeof document === "undefined") return;
  ensureGlobalStyle();
  const root = document.documentElement;
  const withScale = opts.scale ?? true;

  if (typeof s.uiScale === "number" && Number.isFinite(s.uiScale)) {
    const scale = clamp(s.uiScale, 0.8, 2);
    root.style.setProperty("--winx-ui-scale", String(scale));
    if (withScale) {
      // `zoom` escala layout+fuentes; soportado por Chromium/WebKit (cog/WPE).
      (root.style as CSSStyleDeclaration & { zoom: string }).zoom =
        scale === 1 ? "" : String(scale);
    }
  }
  if (s.highContrast !== undefined) setFlag(root, "data-winx-high-contrast", s.highContrast);
  if (s.reduceMotion !== undefined) setFlag(root, "data-winx-reduce-motion", s.reduceMotion);
  // El alto contraste implica sin-transparencia para legibilidad.
  if (s.reduceTransparency !== undefined || s.highContrast !== undefined) {
    setFlag(root, "data-winx-reduce-transparency", !!s.reduceTransparency || !!s.highContrast);
  }
}

let syncing = false;

interface SharedThemeShape {
  uiScale?: unknown;
  reduceMotion?: unknown;
  reduceTransparency?: unknown;
  mode?: unknown;
}

/**
 * Sondea el tema compartido (theme.get vía el bridge del host) y aplica los
 * ajustes a11y en vivo. Idempotente por proceso. Devuelve un cancelador.
 * Sin bridge (standalone) es un no-op silencioso.
 */
export function startA11ySync(opts: ApplyA11yOptions = {}, intervalMs = 2000): () => void {
  if (typeof window === "undefined") return () => {};
  if (syncing) return () => {};
  syncing = true;
  let alive = true;
  let last = "";
  const bridge = (globalThis as { __winxBridge?: { call: (m: string, p?: unknown) => Promise<unknown> } })
    .__winxBridge;

  async function tick(): Promise<void> {
    if (!alive || !bridge) return;
    try {
      const t = (await bridge.call("theme.get")) as SharedThemeShape;
      const sig = `${String(t.uiScale)}|${String(t.reduceMotion)}|${String(t.reduceTransparency)}|${String(t.mode)}`;
      if (sig === last) return;
      last = sig;
      applyA11y(
        {
          uiScale: typeof t.uiScale === "number" ? t.uiScale : 1,
          reduceMotion: t.reduceMotion === true,
          reduceTransparency: t.reduceTransparency === true,
          highContrast: t.mode === "highContrast",
        },
        opts,
      );
    } catch {
      /* host sin tema / sin bridge todavía */
    }
  }

  void tick();
  const h = setInterval(() => void tick(), intervalMs);
  return () => {
    alive = false;
    syncing = false;
    clearInterval(h);
  };
}
