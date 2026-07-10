// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * intent-router.ts — Traducción de intents semánticos AIML → catálogo AKI real.
 *
 * Las bases `comandos.aiml` declaran intents semánticos (`apps.launch`,
 * `system.memory`, …) pensados para el usuario. El catálogo AKI v1.2 está
 * CONGELADO en 43 tools (ADR-0008/0037/0060/0057): este router materializa
 * cada intent semántico como una o varias llamadas a tools reales, una
 * resolución local (sin AKI) o un `unsupported` explícito.
 *
 * Validación: `tools/validate-intents.ts` comprueba que TODO intent usado en
 * knowledge/*.aiml tiene ruta aquí, y que toda tool real referenciada existe
 * en `kernel/aki/src/broker.rs::method_to_tool` (fuente de verdad).
 */

export type AkiCallFn = (
  tool: string,
  args: Record<string, unknown>,
) => Promise<unknown>;

export interface RouteOutcome {
  /** Intent semántico original. */
  tool: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  /** Tools AKI reales invocadas (para auditoría/whitelist). */
  akiTools: string[];
}

interface DirectRoute {
  kind: "direct";
  tool: string;
  mapArgs?: (args: Record<string, unknown>) => Record<string, unknown>;
}
interface ComposedRoute {
  kind: "composed";
  /** Tools reales que la composición PUEDE invocar (validación/whitelist). */
  tools: string[];
  run: (aki: AkiCallFn, args: Record<string, unknown>) => Promise<unknown>;
}
interface LocalRoute {
  kind: "local";
  run: (args: Record<string, unknown>) => unknown;
}
interface UnsupportedRoute {
  kind: "unsupported";
  reason: string;
}
export type RouteSpec = DirectRoute | ComposedRoute | LocalRoute | UnsupportedRoute;

const str = (v: unknown): string => (typeof v === "string" ? v : String(v ?? ""));

/** Lee `volume` (0-100) de un resultado de audio.volume_get, con fallback. */
function readVolume(result: unknown): number {
  if (typeof result === "object" && result !== null) {
    const v = (result as { volume?: unknown }).volume;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return 50;
}

/** Paso de volumen relativo vía get→set. */
function volumeStep(delta: number): ComposedRoute {
  return {
    kind: "composed",
    tools: ["audio.volume_get", "audio.volume_set"],
    run: async (aki) => {
      const cur = readVolume(await aki("audio.volume_get", {}));
      const next = Math.max(0, Math.min(100, cur + delta));
      await aki("audio.volume_set", { volume: next });
      return { volume: next };
    },
  };
}

/** Brillo relativo vía sysfs (fs.list/read/write — C0/C1). */
function brightnessStep(deltaPct: number): ComposedRoute {
  return {
    kind: "composed",
    tools: ["fs.list", "fs.read", "fs.write"],
    run: async (aki) => {
      const base = "/sys/class/backlight";
      const listing = await aki("fs.list", { path: base });
      const entries = Array.isArray(listing)
        ? listing
        : ((listing as { entries?: unknown[] })?.entries ?? []);
      const dev = str(entries[0] ?? "");
      if (dev === "") throw new Error("sin dispositivo backlight");
      const devPath = `${base}/${dev}`;
      const max = Number.parseInt(str(await aki("fs.read", { path: `${devPath}/max_brightness` })), 10);
      const cur = Number.parseInt(str(await aki("fs.read", { path: `${devPath}/brightness` })), 10);
      if (!Number.isFinite(max) || !Number.isFinite(cur) || max <= 0) {
        throw new Error("lectura de brillo inválida");
      }
      const step = Math.max(1, Math.round((max * Math.abs(deltaPct)) / 100));
      const next = Math.max(0, Math.min(max, cur + (deltaPct >= 0 ? step : -step)));
      await aki("fs.write", { path: `${devPath}/brightness`, data: String(next) });
      return { brightness: next, max };
    },
  };
}

/**
 * Tabla de rutas — UNA entrada por intent semántico usado en knowledge/.
 * Cualquier intent sin entrada aquí hace fallar `validate-intents.ts`.
 */
export const ROUTES: Record<string, RouteSpec> = {
  // --- apps.* ---------------------------------------------------------
  "apps.launch": {
    kind: "direct",
    tool: "process.spawn",
    mapArgs: (a) => ({ exec: str(a.app) }),
  },
  "apps.close": {
    kind: "composed",
    tools: ["process.list", "process.kill"],
    run: async (aki, a) => {
      const wanted = str(a.app).toLowerCase();
      const listing = await aki("process.list", {});
      const procs = Array.isArray(listing)
        ? listing
        : ((listing as { processes?: unknown[] })?.processes ?? []);
      const hit = procs.find((p) =>
        str((p as { name?: unknown })?.name).toLowerCase().includes(wanted),
      ) as { pid?: number } | undefined;
      if (!hit || typeof hit.pid !== "number") {
        throw new Error(`proceso no encontrado: ${wanted}`);
      }
      await aki("process.kill", { pid: hit.pid, signal: "TERM" });
      return { killed: hit.pid };
    },
  },
  "apps.list_running": { kind: "direct", tool: "process.list" },

  // --- audio.* --------------------------------------------------------
  "audio.mute": {
    kind: "direct",
    tool: "audio.volume_set",
    mapArgs: () => ({ mute: true }),
  },
  "audio.unmute": {
    kind: "direct",
    tool: "audio.volume_set",
    mapArgs: () => ({ mute: false }),
  },
  "audio.volume_up": volumeStep(10),
  "audio.volume_down": volumeStep(-10),

  // --- display.* ------------------------------------------------------
  "display.brightness_up": brightnessStep(10),
  "display.brightness_down": brightnessStep(-10),
  "display.set_theme": {
    kind: "direct",
    tool: "reg.write",
    mapArgs: (a) => ({
      root: "HKCU",
      key: "Software\\WinX\\Theme",
      name: "Mode",
      value: str(a.theme),
      type: "REG_SZ",
    }),
  },

  // --- files.* --------------------------------------------------------
  "files.open_folder": {
    kind: "direct",
    tool: "process.spawn",
    mapArgs: (a) => ({ exec: "jarwinx-files", args: [str(a.path ?? a.folder ?? "~")] }),
  },
  "files.search": {
    kind: "direct",
    tool: "fs.search",
    mapArgs: (a) => ({ query: str(a.query ?? a.pattern) }),
  },

  // --- notifications.* — SIN tool en catálogo v1.2 ---------------------
  // El centro de notificaciones es Tier 2 (winx-panel); exponerlo como tool
  // AKI requiere nuevo ADR (catálogo congelado, ROADMAP §13). Hasta entonces
  // el intent degrada con mensaje honesto.
  "notifications.list": {
    kind: "unsupported",
    reason: "el catálogo AKI v1.2 no tiene notifications.*; pendiente de nuevo ADR (v1.3)",
  },
  "notifications.show": {
    kind: "unsupported",
    reason: "el catálogo AKI v1.2 no tiene notifications.*; pendiente de nuevo ADR (v1.3)",
  },
  "notifications.clear": {
    kind: "unsupported",
    reason: "el catálogo AKI v1.2 no tiene notifications.*; pendiente de nuevo ADR (v1.3)",
  },

  // --- screenshot / session / system -----------------------------------
  "screenshot.capture": { kind: "direct", tool: "display.screenshot" },
  "session.lock": {
    kind: "direct",
    tool: "process.spawn",
    mapArgs: () => ({ exec: "loginctl", args: ["lock-session"] }),
  },
  "session.logout": {
    kind: "direct",
    tool: "process.spawn",
    mapArgs: () => ({ exec: "loginctl", args: ["terminate-session"] }),
  },
  "system.confirm_shutdown": { kind: "direct", tool: "power.shutdown" },
  "system.suspend": { kind: "direct", tool: "power.sleep" },
  "system.cpu": {
    kind: "direct",
    tool: "fs.read",
    mapArgs: () => ({ path: "/proc/loadavg" }),
  },
  "system.memory": {
    kind: "direct",
    tool: "fs.read",
    mapArgs: () => ({ path: "/proc/meminfo" }),
  },
  "system.disk": {
    kind: "direct",
    tool: "shell.exec",
    mapArgs: () => ({ cmd: "df", args: ["-h", "--output=target,size,used,avail,pcent"] }),
  },
  "system.status": {
    kind: "composed",
    tools: ["power.status", "net.status"],
    run: async (aki) => ({
      power: await aki("power.status", {}),
      net: await aki("net.status", {}),
    }),
  },
  // Hora/fecha: resolución LOCAL — no consume AKI.
  "system.time": {
    kind: "local",
    run: () =>
      new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date()),
  },
  "system.date": {
    kind: "local",
    run: () =>
      new Intl.DateTimeFormat("es-ES", { dateStyle: "full" }).format(new Date()),
  },
};

/** Tools AKI reales que un intent semántico puede invocar. */
export function realToolsFor(semantic: string): string[] {
  const route = ROUTES[semantic];
  if (!route) return [];
  switch (route.kind) {
    case "direct":
      return [route.tool];
    case "composed":
      return [...route.tools];
    default:
      return [];
  }
}

/** Ejecuta un intent semántico a través de su ruta. */
export async function routeIntent(
  semantic: string,
  args: Record<string, unknown>,
  aki: AkiCallFn,
): Promise<RouteOutcome> {
  const route = ROUTES[semantic];
  if (!route) {
    return { tool: semantic, ok: false, error: "intent sin ruta al catálogo AKI", akiTools: [] };
  }
  try {
    switch (route.kind) {
      case "direct": {
        const mapped = route.mapArgs ? route.mapArgs(args) : args;
        const result = await aki(route.tool, mapped);
        return { tool: semantic, ok: true, result, akiTools: [route.tool] };
      }
      case "composed": {
        const result = await route.run(aki, args);
        return { tool: semantic, ok: true, result, akiTools: [...route.tools] };
      }
      case "local":
        return { tool: semantic, ok: true, result: route.run(args), akiTools: [] };
      case "unsupported":
        return { tool: semantic, ok: false, error: route.reason, akiTools: [] };
    }
  } catch (e) {
    return { tool: semantic, ok: false, error: String(e), akiTools: realToolsFor(semantic) };
  }
}
