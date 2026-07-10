// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Capa de compatibilidad: expone bajo @winxos/ui los componentes Fluent/Glass que
// las apps usaban de @winxos/ui (TitleBar, StatusBar, GlassButton, GlassCard,
// NavigationView…), mapeados al WinX Glass Design System. Permite unificar TODAS
// las apps en @winxos/ui (ADR-0090) con un import-swap mecánico.
//
// CLAVE: `TitleBar` ya NO dibuja cabecera de ventana — solo fija `document.title`
// (que el chrome inyectado por winx-jr/winx-runtime muestra) y renderiza null. Así
// se elimina la DOBLE CABECERA. El menú de app va al topbar (useWinxAppMenu) y las
// operaciones de ventana al icono del chrome.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Typography from "@mui/material/Typography";
import MuiButton, { type ButtonProps as MuiButtonProps } from "@mui/material/Button";
import MuiDialog, { type DialogProps as MuiDialogProps } from "@mui/material/Dialog";
import MuiTooltip, { type TooltipProps as MuiTooltipProps } from "@mui/material/Tooltip";
import MuiMenu, { type MenuProps as MuiMenuProps } from "@mui/material/Menu";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Select, { type SelectProps } from "@mui/material/Select";
import Switch, { type SwitchProps } from "@mui/material/Switch";
import { useTheme, alpha, useColorScheme } from "@mui/material/styles";
import { stripProductPrefix } from "./naming";
import { WinxApp } from "./WinxApp";

function useGlass() {
  const t = useTheme();
  // Con cssVariables `t.palette.mode` no refleja el esquema ACTIVO → usar el modo
  // real (useColorScheme). Fallback a "dark" (el escritorio WinX es oscuro).
  const { mode, systemMode } = useColorScheme();
  const isDark = (mode === "system" ? systemMode : mode) !== "light";
  const white = t.palette.common.white;
  const black = t.palette.common.black;
  const base = isDark ? white : black;
  return {
    isDark,
    // Surfaces más sólidas y un punto más claras en dark para que los recuadros
    // (GlassCard/Panel) se distingan del fondo casi-negro y el texto tenga
    // respaldo de contraste consistente sobre cualquier wallpaper (2026-06-30).
    panel: isDark ? "hsla(222,29%,12%,0.82)" : "hsla(220,20%,100%,0.82)",
    chrome: isDark ? "hsla(222,29%,13%,0.92)" : "hsla(220,20%,98%,0.92)",
    window: isDark ? "hsla(222,29%,8%,0.97)" : "hsla(220,20%,100%,0.97)",
    border: alpha(base, 0.08),
    inset: alpha(base, isDark ? 0.05 : 0.04),
    blur: "blur(20px)",
    blurStrong: "blur(28px)",
    accent: t.palette.primary.main,
  };
}

// ── Tema (compat) ───────────────────────────────────────────────────────────

/** Compat de @winxos/ui: devuelve el estado de tema. El provider real es WinxApp. */
export function useWinXTheme(): { isDark: boolean; accent: string; setTheme: (m: "light" | "dark" | "system") => void } {
  const t = useTheme();
  return { isDark: t.palette.mode === "dark", accent: t.palette.primary.main, setTheme: () => {} };
}

/** Compat de @winxos/ui WinXThemeProvider → el provider real @winxos/ui WinxApp
 *  (tema + i18n). Para apps que aún montan WinXThemeProvider directamente. */
export function WinXThemeProvider({ defaultMode = "dark", children }: { defaultMode?: "light" | "dark" | "system"; children: ReactNode }): JSX.Element {
  return <WinxApp defaultMode={defaultMode}>{children}</WinxApp>;
}

// ── TitleBar (neutralizado: sin cabecera in-window) ──────────────────────────

export interface WindowControls {
  hideMinimize?: boolean;
  hideMaximize?: boolean;
  isMaximized?: boolean;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}
export interface TitleBarProps {
  title: string;
  icon?: string;
  actions?: ReactNode;
  controls?: WindowControls;
}

/** La barra de TÍTULO la dibuja el CHROME INYECTADO; aquí propagamos el título a
 *  `document.title` (el chrome lo observa). Si la app aporta `actions`, se muestran
 *  en una barra fina del cuerpo (sin título → sin doble cabecera). Antes se perdían
 *  al renderizar null (regresión: botones de cabecera invisibles en muchas apps). */
export function TitleBar({ title, actions }: TitleBarProps): JSX.Element | null {
  useEffect(() => {
    // Nombre EXPUESTO sin prefijo de producto ("WinX Vault" → "Vault").
    if (title && typeof document !== "undefined") document.title = stripProductPrefix(title);
  }, [title]);
  if (!actions) return null;
  return (
    <Box
      sx={{
        display: "flex", alignItems: "center", justifyContent: "flex-end",
        gap: 1, px: 1.5, py: 1, flexWrap: "wrap",
        borderBottom: "1px solid var(--mui-palette-divider, rgba(255,255,255,0.08))",
      }}
    >
      {actions}
    </Box>
  );
}

// ── StatusBar (barra de estado, sí es contenido de la app) ───────────────────

export interface StatusBarProps {
  message?: string;
  children?: ReactNode;
}
export function StatusBar({ message, children }: StatusBarProps): JSX.Element {
  const g = useGlass();
  return (
    <Box component="footer" sx={{
      px: 1.5, height: 24, display: "flex", alignItems: "center", gap: 1.5,
      fontSize: "0.72rem", color: "text.secondary",
      bgcolor: g.chrome, backdropFilter: g.blur, borderTop: `0.5px solid ${g.border}`, flexShrink: 0,
    }}>
      {message ?? children}
    </Box>
  );
}

// ── AppShell (layout de ventana; SIN cabecera in-window) ─────────────────────

export interface AppShellProps {
  titleBar?: TitleBarProps;
  children: ReactNode;
  statusBar?: ReactNode;
  commandBar?: ReactNode;
}

/** Layout estándar de ventana (ADR-0090): NO dibuja barra de título (la aporta el
 *  chrome inyectado); solo propaga el título a `document.title` (sin prefijo) y
 *  conserva CommandBar/contenido/StatusBar. */
export function AppShell({ titleBar, children, statusBar, commandBar }: AppShellProps): JSX.Element {
  const g = useGlass();
  useEffect(() => {
    if (titleBar?.title && typeof document !== "undefined") document.title = stripProductPrefix(titleBar.title);
  }, [titleBar?.title]);
  return (
    // top usa --winx-chrome-h (definida por el chrome inyectado de winx-jr): al
    // ser position:fixed, el padding-top de body NO desplaza este layout y la
    // barra de 32px taparía el CommandBar (p.ej. el buscador de Files). En
    // host/panel (sin chrome) la variable no existe → 0px.
    <Box sx={{ position: "fixed", top: "var(--winx-chrome-h, 0px)", left: 0, right: 0, bottom: 0, display: "flex", flexDirection: "column", bgcolor: g.window, color: "text.primary" }}>
      {commandBar ? <CommandBar>{commandBar}</CommandBar> : null}
      <Box component="main" sx={{ flex: 1, minHeight: 0, overflow: "auto", bgcolor: "background.default" }}>{children}</Box>
      {statusBar ? <StatusBar>{statusBar}</StatusBar> : null}
    </Box>
  );
}

// ── NavigationView / NavigationItem ──────────────────────────────────────────

export interface NavigationViewProps { pane: ReactNode; children: ReactNode; paneWidth?: number; }
export function NavigationView({ pane, children, paneWidth = 240 }: NavigationViewProps): JSX.Element {
  const g = useGlass();
  return (
    <Box display="flex" minHeight={0} flexGrow={1}>
      <Box sx={{ width: paneWidth, flexShrink: 0, borderRight: `0.5px solid ${g.border}`,
        overflowY: "auto", bgcolor: g.chrome, backdropFilter: g.blur }}>{pane}</Box>
      <Box flexGrow={1} overflow="auto" sx={{ bgcolor: "background.default" }}>{children}</Box>
    </Box>
  );
}

export interface NavigationItemProps { icon?: ReactNode; label: string; selected?: boolean; onClick?: () => void; trailing?: ReactNode; }
export function NavigationItem({ icon, label, selected, onClick, trailing }: NavigationItemProps): JSX.Element {
  return (
    <Box onClick={onClick} sx={{
      display: "flex", alignItems: "center", gap: 1, px: 2, py: 0.875, cursor: "pointer",
      borderRadius: "8px", mx: 0.5,
      bgcolor: (t) => (selected ? alpha(t.palette.primary.main, 0.18) : "transparent"),
      color: selected ? "primary.main" : "text.secondary",
      "&:hover": { bgcolor: (t) => (selected ? alpha(t.palette.primary.main, 0.22) : alpha(t.palette.common.white, 0.07)) },
      transition: "background-color 0.14s ease",
    }}>
      {icon}
      <Typography variant="body2" sx={{ fontWeight: selected ? 600 : 400, flex: 1 }}>{label}</Typography>
      {trailing}
    </Box>
  );
}

// ── CommandBar / Pivot / Acrylic ─────────────────────────────────────────────

export function CommandBar({ children }: { children: ReactNode }): JSX.Element {
  const g = useGlass();
  return (
    <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.5, px: 1.25, py: "5px",
      bgcolor: g.chrome, backdropFilter: g.blur, borderBottom: `0.5px solid ${g.border}`, flexShrink: 0 }}>
      {children}
    </Box>
  );
}
export { default as CommandBarButton } from "@mui/material/Button";

export interface PivotProps { value: string; onChange: (v: string) => void; children: ReactNode; }
export function Pivot({ value, onChange, children }: PivotProps): JSX.Element {
  return <Tabs value={value} onChange={(_, v) => onChange(String(v))}>{children}</Tabs>;
}
export interface PivotItemProps { value: string; label: string; }
export function PivotItem({ value, label }: PivotItemProps): JSX.Element { return <Tab value={value} label={label} />; }

export function Acrylic({ children, intensity = 0.8 }: { children: ReactNode; intensity?: number }): JSX.Element {
  const g = useGlass();
  const blurPx = Math.round((g.isDark ? 20 : 8) * intensity);
  return (
    <Box sx={{ backdropFilter: `blur(${blurPx}px) saturate(1.6)`, bgcolor: g.panel,
      border: `0.5px solid ${g.border}`, borderRadius: "10px" }}>{children}</Box>
  );
}

// ── Cards ────────────────────────────────────────────────────────────────────

function glassPaper(g: ReturnType<typeof useGlass>, shadow: string) {
  return { p: 2, borderRadius: "12px", bgcolor: g.panel, backdropFilter: g.blur,
    border: `0.5px solid ${g.border}`, boxShadow: `${shadow}, inset 0 0 0 0.5px ${g.inset}` };
}
export function FluentCard({ children }: { children: ReactNode }): JSX.Element {
  const g = useGlass();
  return <Paper elevation={0} sx={glassPaper(g, g.isDark ? "0 4px 24px rgba(0,0,0,0.4)" : "0 4px 24px rgba(0,0,0,0.08)")}>{children}</Paper>;
}
export interface GlassCardProps { children: ReactNode; elevation?: "low" | "medium" | "high"; }
export function GlassCard({ children, elevation = "medium" }: GlassCardProps): JSX.Element {
  const g = useGlass();
  const shadow = { low: "0 2px 12px rgba(0,0,0,0.3)", medium: "0 4px 24px rgba(0,0,0,0.4)",
    high: "0 24px 80px rgba(0,0,0,0.80)" }[elevation];
  return <Paper elevation={0} sx={glassPaper(g, shadow)}>{children}</Paper>;
}

// ── Glass inputs / dialogs ────────────────────────────────────────────────────

export interface GlassButtonProps extends MuiButtonProps { glass?: boolean; }
export function GlassButton({ glass = false, sx, ...props }: GlassButtonProps): JSX.Element {
  const g = useGlass();
  return (
    <MuiButton {...props} sx={{
      ...(glass ? { background: g.panel, backdropFilter: g.blur, border: `0.5px solid ${g.border}`,
        color: "inherit", "&:hover": { background: g.chrome } } : {}),
      ...sx,
    }} />
  );
}
export function GlassDialog({ PaperProps, ...props }: MuiDialogProps): JSX.Element {
  const g = useGlass();
  return <MuiDialog {...props} PaperProps={{ ...PaperProps, sx: { background: g.window, backdropFilter: g.blurStrong,
    border: `0.5px solid ${g.border}`, borderRadius: "14px", ...(PaperProps?.sx ?? {}) } }} />;
}
export function GlassTooltip(props: MuiTooltipProps): JSX.Element {
  const g = useGlass();
  return <MuiTooltip {...props} componentsProps={{ tooltip: { sx: { background: g.chrome, backdropFilter: g.blur,
    border: `0.5px solid ${g.border}`, borderRadius: "8px", fontSize: "0.75rem", px: 1.5, py: 0.75 } }, ...(props.componentsProps ?? {}) }} />;
}
export function GlassDropdown({ PaperProps, ...props }: MuiMenuProps): JSX.Element {
  const g = useGlass();
  return <MuiMenu {...props} PaperProps={{ ...PaperProps, sx: { background: g.panel, backdropFilter: g.blurStrong,
    border: `0.5px solid ${g.border}`, borderRadius: "12px", ...(PaperProps?.sx ?? {}) } }} />;
}

/** Inputs Glass: finos wrappers sobre MUI (la apariencia la da el tema WinX). */
export function GlassTextField(props: TextFieldProps): JSX.Element { return <TextField size="small" {...props} />; }
export function GlassSelect(props: SelectProps): JSX.Element { return <Select size="small" {...props} />; }
export function GlassSwitch(props: SwitchProps): JSX.Element { return <Switch {...props} />; }

// ── Modo de color (compat de @winxos/shell useMode) ────────────────────────────

export type WinxMode = "light" | "dark" | "highContrast";
export function useMode(): { mode: WinxMode; setMode: (m: WinxMode) => void; toggle: () => void } {
  const cs = useColorScheme();
  const m: WinxMode = cs.mode === "light" ? "light" : "dark";
  const set = (x: WinxMode) => cs.setMode?.(x === "light" ? "light" : "dark");
  return { mode: m, setMode: set, toggle: () => set(m === "light" ? "dark" : "light") };
}

// ── Barra de menús de app (compat de @winxos/shell useMenuBar) ──────────────────
// ADR-0090: el menú va al TOPBAR. Publica el modelo best-effort (la invocación usa
// el atajo del ítem; los ítems sin atajo no se invocan desde el topbar).

export interface MenuBarAction { label?: string; shortcut?: string; disabled?: boolean; divider?: boolean; checked?: boolean; }
export interface MenuBarMenu { label: string; items?: ReadonlyArray<MenuBarAction>; actions?: ReadonlyArray<MenuBarAction>; }

// ── Controles de ventana (compat de @winxos/ui useWindowControls/WindowProvider) ──
// La barra de título real es el chrome inyectado; aquí los controles invocan el
// bridge window.* (ADR-0090). WindowProvider es no-op (no hace falta provider).

export interface WindowControls {
  hideMinimize?: boolean; hideMaximize?: boolean; isMaximized?: boolean;
  onMinimize?: () => void; onMaximize?: () => void; onClose?: () => void;
}
function bridgeCall(method: string): void {
  try { (globalThis as { __winxBridge?: { call?: (m: string, p: unknown) => unknown } }).__winxBridge?.call?.(method, {}); } catch { /* */ }
}
export function WindowProvider({ children }: { window?: unknown; children: ReactNode }): JSX.Element {
  return <>{children}</>;
}
export function useWindowControls(overrides?: Partial<WindowControls>): WindowControls & {
  minimize: () => void; maximize: () => void; close: () => void;
} {
  return {
    isMaximized: false,
    onMinimize: () => bridgeCall("window.minimize"),
    onMaximize: () => bridgeCall("window.maximize"),
    onClose: () => bridgeCall("window.close"),
    minimize: () => bridgeCall("window.minimize"),
    maximize: () => bridgeCall("window.maximize"),
    close: () => bridgeCall("window.close"),
    ...overrides,
  };
}

// ── Menú contextual (compat de @winxos/ui ContextMenu) ─────────────────────────

export interface ContextMenuItem {
  id: string; label?: string; icon?: string; shortcut?: string;
  separator?: boolean; disabled?: boolean; danger?: boolean; onSelect?: () => void;
}
export interface ContextMenuState {
  anchor: { top: number; left: number } | null;
  open: (e: { preventDefault: () => void; clientX: number; clientY: number }) => void;
  close: () => void; isOpen: boolean;
}
export function useContextMenu(): ContextMenuState {
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(null);
  const open = useCallback((e: { preventDefault: () => void; clientX: number; clientY: number }) => {
    e.preventDefault();
    setAnchor((prev) => (prev === null ? { top: e.clientY, left: e.clientX } : null));
  }, []);
  const close = useCallback(() => setAnchor(null), []);
  return { anchor, open, close, isOpen: anchor !== null };
}
export function ContextMenu({ state, items }: { state: ContextMenuState; items: ContextMenuItem[] }): JSX.Element {
  return (
    <MuiMenu open={state.isOpen} onClose={state.close} anchorReference="anchorPosition"
      anchorPosition={state.anchor ?? undefined} slotProps={{ paper: { sx: { minWidth: 200, borderRadius: 1.5 } } }}>
      {items.map((item) => item.separator ? (
        <Divider key={item.id} sx={{ my: 0.5 }} />
      ) : (
        <MenuItem key={item.id} dense disabled={item.disabled}
          onClick={() => { state.close(); item.onSelect?.(); }}
          sx={item.danger ? { color: "error.main" } : undefined}>
          <ListItemText primaryTypographyProps={{ variant: "body2" }}>{item.label}</ListItemText>
          {item.shortcut ? <Typography variant="caption" sx={{ ml: 3, color: "text.secondary" }}>{item.shortcut}</Typography> : null}
        </MenuItem>
      ))}
    </MuiMenu>
  );
}

export function useMenuBar(menus: ReadonlyArray<MenuBarMenu>): void {
  const key = JSON.stringify(menus);
  useEffect(() => {
    try {
      const model = {
        menus: (menus ?? []).map((m) => ({
          label: m.label,
          items: (m.items ?? m.actions ?? []).map((a) =>
            a.divider ? { divider: true } : { label: a.label, shortcut: a.shortcut, enabled: a.disabled !== true, checked: a.checked }),
        })),
      };
      (globalThis as { __winxBridge?: { call?: (m: string, p: unknown) => unknown } })
        .__winxBridge?.call?.("window.setMenu", { menu: model });
    } catch { /* */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
