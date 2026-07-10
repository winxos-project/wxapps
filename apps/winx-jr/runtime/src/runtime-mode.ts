// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Resolución del modo de ejecución del runtime (WINXJR.md §5.1.5). Un "modo
// mínimo" (headless) sirve apps de servicio sin UI: no lanza el surface cog y
// sólo inyecta las bindings estrictamente requeridas. Lógica pura y testeable.

/** Espacios de nombres del puente disponibles para inyección selectiva. */
export const ALL_NAMESPACES = [
  "spawn", "window", "proc", "perf", "fs", "display", "ntreg", "input",
  "foreignToplevel", "shortcuts", "shell", "bluetooth", "services",
  "autostart", "workspaces", "sessions", "net", "audio", "clipboard",
  "firewall", "app", "lifecycle", "pkg", "theme",
] as const;

export type Namespace = (typeof ALL_NAMESPACES)[number];

export interface RuntimeMode {
  /** Sin surface gráfico (app de servicio). */
  headless: boolean;
  fullscreen: boolean;
  /** "all" = todas; lista = sólo esos espacios de nombres (modo mínimo). */
  bindings: "all" | Namespace[];
}

function parseList(raw: string | undefined): Namespace[] | null {
  if (!raw || raw.trim() === "" || raw.trim() === "all") return null;
  const want = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return want.filter((w): w is Namespace =>
    (ALL_NAMESPACES as readonly string[]).includes(w),
  );
}

/**
 * Deriva el modo de ejecución de argv + entorno.
 *   --no-ui / WINX_JR_HEADLESS=1     → headless
 *   WINX_JR_FULLSCREEN=1             → pantalla completa
 *   --bindings a,b / WINX_JR_BINDINGS → modo mínimo (sólo esos namespaces)
 */
export function resolveRuntimeMode(
  argv: readonly string[] = [],
  env: Record<string, string | undefined> = {},
): RuntimeMode {
  const headless =
    argv.includes("--no-ui") || env["WINX_JR_HEADLESS"] === "1";
  const fullscreen = env["WINX_JR_FULLSCREEN"] === "1";

  const flagIdx = argv.indexOf("--bindings");
  const fromFlag = flagIdx >= 0 ? argv[flagIdx + 1] : undefined;
  const list = parseList(fromFlag ?? env["WINX_JR_BINDINGS"]);

  return { headless, fullscreen, bindings: list ?? "all" };
}

/** Resuelve qué namespaces inyectar según el modo (default-all). */
export function selectInjectedNamespaces(
  bindings: RuntimeMode["bindings"],
  available: readonly Namespace[] = ALL_NAMESPACES,
): Namespace[] {
  if (bindings === "all") return [...available];
  const set = new Set(bindings);
  return available.filter((n) => set.has(n));
}
