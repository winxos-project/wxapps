// SPDX-License-Identifier: MIT
// input.* bridge — keyboard layouts and touchpad / gesture settings.
// Reads xkb config for keyboard layouts; touchpad/gesture state is kept in
// ~/.config/winx/input.json and applied via sway-compatible IPC when available.

import { mkdir, readFile, writeFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";
import { compositorCall, compositorSend } from "./_rpc.ts";

const CFG_PATH = join(homedir(), ".config", "winx", "input.json");

// Reenvía un método al IPC del compositor (inyección del OSK: input-method-v2 /
// virtual-keyboard). Best-effort; en host (sin compositor) resuelve sin error.
function compositorRpc(method: string, params: Record<string, unknown>): Promise<void> {
  return compositorSend(method, params);
}

interface TouchpadConfig {
  enabled:       boolean;
  speed:         number;   // -1.0 … 1.0
  tapToClick:    boolean;
  naturalScroll: boolean;
  dwt:           boolean;  // disable while typing
}

interface GestureConfig {
  swipe3: string;
  swipe4: string;
}

interface InputStore {
  touchpad: TouchpadConfig;
  gestures: GestureConfig;
}

const DEFAULTS: InputStore = {
  touchpad: { enabled: true, speed: 0, tapToClick: true, naturalScroll: false, dwt: true },
  gestures: { swipe3: "expose", swipe4: "desktop" },
};

export async function handle(
  fn:     string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "activeLayouts":  return activeLayouts();
    case "touchpad":       return getTouchpad();
    case "gestures":       return getGestures();
    case "setTouchpad":    return setTouchpad(params as Partial<TouchpadConfig>);
    case "setGestures":    return setGestures(params as Partial<GestureConfig>);
    // OSK (ADR-0063): inyección en la app enfocada vía el compositor.
    case "type":           return injectText(typeof params.text === "string" ? params.text : "");
    case "key":            return injectKey(typeof params.key === "string" ? params.key : "");
    // Último botón de puntero pulsado (código evdev + edad ms). cog/WPE 2.48
    // entrega button=0 al DOM para todos los botones; inject.ts consulta esto
    // en cada pointerup para sintetizar click vs contextmenu.
    case "lastButton":     return (await compositorCall("input.lastButton", {}, 300)) ?? { code: 0 };
    // Inactividad (ms) desde el compositor — la usa useIdleDetector del panel
    // para el screensaver + auto-lock (ADR-0061 §10). SIN este case el poll del
    // panel lanzaba "input.idle not implemented" y el auto-lock quedaba muerto.
    case "idle":           return (await compositorCall("input.idle", {}, 500)) ?? { idleMs: 0 };
    default:               throw new Error(`input.${fn} not implemented`);
  }
}

// ─── keyboard layouts (from /etc/default/keyboard or xkb state) ──────────────

async function activeLayouts(): Promise<Array<{ name: string; variant: string }>> {
  // Try reading from /etc/default/keyboard (Debian way)
  try {
    const raw = await readFile("/etc/default/keyboard", "utf8");
    const xkbLayouts = raw.match(/XKBLAYOUT="([^"]+)"/)?.[1] ?? "us";
    const xkbVariants = raw.match(/XKBVARIANT="([^"]*)"/)?.[1] ?? "";
    const layouts  = xkbLayouts.split(",");
    const variants = xkbVariants.split(",");
    return layouts.map((name, i) => ({ name, variant: variants[i] ?? "" }));
  } catch { /* fallback */ }

  // Try xkblibinput-query or wlr-kbd-query (not standard, skip)
  return [{ name: "us", variant: "" }];
}

// ─── touchpad / gestures ─────────────────────────────────────────────────────

async function load(): Promise<InputStore> {
  try {
    const raw = await readFile(CFG_PATH, "utf8");
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<InputStore>) };
  } catch {
    return { ...DEFAULTS };
  }
}

async function save(data: InputStore): Promise<void> {
  await mkdir(join(homedir(), ".config", "winx"), { recursive: true });
  await writeFile(CFG_PATH, JSON.stringify(data, null, 2), "utf8");
}

async function getTouchpad(): Promise<TouchpadConfig> {
  return (await load()).touchpad;
}

async function getGestures(): Promise<GestureConfig> {
  return (await load()).gestures;
}

async function setTouchpad(patch: Partial<TouchpadConfig>): Promise<{}> {
  const store = await load();
  store.touchpad = { ...store.touchpad, ...patch };
  await save(store);
  return {};
}

async function setGestures(patch: Partial<GestureConfig>): Promise<{}> {
  const store = await load();
  store.gestures = { ...store.gestures, ...patch };
  await save(store);
  return {};
}

// ─── OSK injection (ADR-0063) ────────────────────────────────────────────────
// Texto → commit_string del input-method; teclas especiales (BackSpace/Return/
// Tab/Left/…) → evento de tecla del virtual-keyboard. El compositor las traduce.

async function injectText(text: string): Promise<{}> {
  if (text) await compositorRpc("input.type", { text });
  return {};
}

async function injectKey(key: string): Promise<{}> {
  if (key) await compositorRpc("input.key", { key });
  return {};
}
