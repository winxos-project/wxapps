// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winx-jr — WinX JS Runtime (Bun-based, ADR-0006 provisional Option A).
// Serves a Tier 2 React bundle via Bun.serve(), injects __winxBridge into
// index.html, and launches cog (WPE WebKit) as the rendering surface.
// Compiled with `bun build --compile` → single-file ELF binary (no deps).
//
// Modos (WINXJR.md §5.1.5/§5.1.6): "headless" (--no-ui / WINX_JR_HEADLESS=1)
// sirve apps de servicio sin surface; el ciclo de vida (LifecycleMachine) se
// controla por señales POSIX (SIGUSR1=pausa, SIGUSR2=reanuda, SIGTERM=cierra)
// para que JarWinX Server pueda iniciar/pausar/cerrar apps remotas, y se publica
// en el bus inter-app bajo el tema "sys.lifecycle".

import { resolve, dirname, basename } from "path";
import { existsSync, openSync, mkdirSync, appendFileSync } from "fs";
import { handleRPC } from "./bridge/index.ts";
import { injectBridge } from "./inject.ts";
import { setCogProcess } from "./bridge/window.ts";
import { setAppId, getBus } from "./bridge/app.ts";
import { resolveRuntimeMode } from "./runtime-mode.ts";
import { LifecycleMachine, signalAction } from "./lifecycle.ts";

const appMain = process.argv[2];
if (!appMain) {
  console.error("usage: winx-jr <path/to/dist/main.js> [--no-ui] [--bindings a,b]");
  process.exit(1);
}

const mode = resolveRuntimeMode(process.argv.slice(2), process.env as Record<string, string | undefined>);

// Traza de arranque a fichero (diagnóstico del "panel en negro"): registra cada
// etapa para ver dónde se detiene winx-jr sin depender de la consola serie.
function _trace(msg: string): void {
  try {
    mkdirSync("/var/log/winx", { recursive: true });
    const tag = process.env.WINX_JR_APP_ID || process.argv[2] || "?";
    appendFileSync("/var/log/winx/wjr-trace.log", `[${new Date().toISOString()}] (${tag}) ${msg}\n`);
  } catch { /* host: sin /var/log/winx */ }
}
_trace(`start argv2=${process.argv[2]} headless=${mode.headless} fullscreen=${mode.fullscreen}`);

const appPath  = resolve(appMain);
const appDir   = dirname(appPath);
// App name = parent dir of dist/ (e.g. "winxos-settings", not "dist")
const appName  = basename(dirname(appDir));
const indexPath = `${appDir}/index.html`;

// El surface sólo es obligatorio fuera del modo headless (apps de servicio).
if (!mode.headless && !existsSync(indexPath)) {
  console.error(`winx-jr: missing ${indexPath} — rebuild ISO`);
  process.exit(2);
}

// Identidad de la app para el bus inter-app + ciclo de vida.
setAppId(appName);
const bus = getBus();
const SYSTEM = "$system";
bus.grant(SYSTEM, ["pub:sys.**"]);
bus.grant(appName, ["sub:sys.lifecycle"]); // capacidad base: oír su ciclo de vida

const lifecycle = new LifecycleMachine();
lifecycle.on((to, from) => {
  bus.publish(SYSTEM, "sys.lifecycle", { state: to, from, app: appName });
});

// Software rendering env — mandatory for VirtualBox VMSVGA (no EGL/dmabuf).
const cogEnv: Record<string, string> = {
  ...process.env as Record<string, string>,
  LIBGL_ALWAYS_SOFTWARE:           "1",
  GALLIUM_DRIVER:                  "llvmpipe",
  WEBKIT_DISABLE_COMPOSITING_MODE: "1",
  WEBKIT_DISABLE_DMABUF_RENDERER:  "1",
};
if (mode.fullscreen) {
  cogEnv.COG_PLATFORM_WL_VIEW_FULLSCREEN = "1";
} else {
  cogEnv.COG_PLATFORM_WL_VIEW_MAXIMIZE = "1";
}

// Start HTTP+RPC server. Port 0 → OS assigns a free port automatically.
const server = Bun.serve({
  port:     0,
  hostname: "127.0.0.1",

  async fetch(req) {
    const url  = new URL(req.url);
    const path = url.pathname;

    // CORS preflight
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin":  "*",
          "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // Bridge RPC — POST /winx-rpc
    if (path === "/winx-rpc" && req.method === "POST") {
      let body: { method: string; params?: Record<string, unknown>; id?: number };
      try {
        body = await req.json() as typeof body;
      } catch {
        return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      }
      // Sonda de diagnóstico de la página (inject.ts): aterriza en
      // /var/log/winx/wjr-trace.log — única forma de ver qué eventos DOM
      // recibe WPE sin DevTools (p.ej. qué botón de ratón llega al DOM).
      if (body.method === "debug.log") {
        _trace(`page: ${JSON.stringify(body.params ?? {})}`);
        return Response.json({ jsonrpc: "2.0", id: body.id ?? null, result: {} },
          { headers: { "Access-Control-Allow-Origin": "*" } });
      }
      try {
        const result = await handleRPC(body.method, body.params ?? {});
        return Response.json({ jsonrpc: "2.0", id: body.id ?? null, result },
          { headers: { "Access-Control-Allow-Origin": "*" } });
      } catch (e) {
        return Response.json({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message: String(e) } },
          { headers: { "Access-Control-Allow-Origin": "*" } });
      }
    }

    // index.html — inject __winxBridge + window chrome
    if (path === "/" || path === "/index.html") {
      const f = Bun.file(indexPath);
      if (await f.exists()) {
        const html     = await f.text();
        // Fullscreen apps (the shell panel) draw their own chrome — no title bar.
        const injected = injectBridge(html, appName, !mode.fullscreen);
        return new Response(injected, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
    }

    // System assets referenced by absolute path (dock/app icons live under
    // /usr/share/winx/...; wallpapers under /usr/share/backgrounds/winx/).
    // Serve them from the real filesystem, not from the app's dist dir, so
    // <img src="/usr/share/winx/icons/..."> and the wallpaper picker/render
    // (<img src="/usr/share/backgrounds/winx/...">) resolve.
    if (
      path.startsWith("/usr/share/winx/") ||
      path.startsWith("/usr/share/icons/") ||
      path.startsWith("/usr/share/backgrounds/")
    ) {
      const sys = Bun.file(path);
      if (await sys.exists()) return new Response(sys);
    }

    // Static files
    const filePath = `${appDir}${path}`;
    const file = Bun.file(filePath);
    if (await file.exists()) {
      return new Response(file);
    }

    return new Response("Not Found", { status: 404 });
  },

  error(err) {
    console.error("[winx-jr] server error:", err.message);
    return new Response("Internal Server Error", { status: 500 });
  },
});

const port = server.port;
_trace(`server up port=${port} appName=${appName} index=${existsSync(indexPath)}`);

// Control de ciclo de vida por señales (JarWinX Server / winxos-init).
let cogProc: ReturnType<typeof Bun.spawn> | null = null;
const onSignal = (sig: string) => {
  const action = signalAction(sig);
  if (action === "pause") lifecycle.pause();
  else if (action === "resume") lifecycle.resume();
  else if (action === "close") {
    lifecycle.close();
    cogProc?.kill();
    server.stop(true);
    process.exit(0);
  }
};
for (const sig of ["SIGUSR1", "SIGUSR2", "SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => onSignal(sig));
}

lifecycle.start();

if (mode.headless) {
  // App de servicio: sin surface. Vive hasta recibir SIGTERM (close()).
  _trace(`HEADLESS branch — no cog surface`);
  console.info(`[winx-jr] headless: ${appName} en 127.0.0.1:${port}`);
  await new Promise<void>(() => { /* hasta señal de cierre */ });
} else {
  // Launch cog (WPE WebKit) with the bundle URL. cog is single-instance by
  // default (one GApplication id) -> a second cog forwards to the first and
  // exits, so app windows never appear. Give each app a UNIQUE GApplication id
  // so every cog is its own instance (id must be a valid D-Bus name: no hyphens).
  // El app_id puede forzarse vía env (el wallpaper necesita "org.winx.wallpaper"
  // para que el compositor lo ancle al fondo, no el id derivado del nombre).
  const cogAppId =
    process.env.WINX_JR_APP_ID ||
    `org.winx.app.${appName.replace(/[^A-Za-z0-9]/g, "")}`;
  // The shell panel (fullscreen) must have a TRANSPARENT window background so
  // the app windows below it show through its non-chrome middle. cog fills the
  // window with --bg-color behind the page, so an opaque value would occlude
  // everything. App windows keep an opaque background.
  const cogBg = mode.fullscreen ? "#00000000" : "#1a1f2b";
  // Capturar stdout/stderr de cog/WPE a un fichero por app_id (antes "ignore" →
  // los errores de WPE/render eran invisibles, p.ej. el panel en negro). Best
  // effort: si /var/log/winx no es escribible (host), cae a "ignore".
  let cogIo: number | "ignore" = "ignore";
  try {
    mkdirSync("/var/log/winx", { recursive: true });
    cogIo = openSync(`/var/log/winx/cog-${cogAppId.replace(/[^A-Za-z0-9.]/g, "")}.log`, "a");
  } catch { cogIo = "ignore"; }
  _trace(`spawning cog appId=${cogAppId} bg=${cogBg}`);
  try {
    cogProc = Bun.spawn(
      ["cog", `--gapplication-app-id=${cogAppId}`,
        `--bg-color=${cogBg}`, `http://127.0.0.1:${port}/index.html`],
      { env: cogEnv, stdout: cogIo, stderr: cogIo },
    );
  } catch (e) {
    _trace(`cog spawn THREW: ${e instanceof Error ? e.message : String(e)}`);
    throw e;
  }
  _trace(`cog spawned pid=${cogProc.pid}`);
  // Wire cog process into the window.* bridge handler (close + setSize need the
  // resolved app_id so the compositor can target THIS window for resize).
  setCogProcess(cogProc, cogAppId);
  // Wait for cog to exit then clean up
  await cogProc.exited;
  _trace(`cog EXITED code=${cogProc.exitCode} signal=${cogProc.signalCode}`);
  lifecycle.close();
  server.stop(true);
}
