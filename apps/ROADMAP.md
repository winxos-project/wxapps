# apps/ — ROADMAP de revisión y mejora

> Estado: **borrador de trabajo** · Generado 2026-06-23 · Última actualización 2026-06-30 · Mantener vivo.
> 
> Objetivo: revisar, actualizar y mejorar **todas** las aplicaciones, el SDK, el
> runtime y la documentación de `apps/`. Marca cada casilla al completarla.
> Referencias previas: [README.md](README.md),
> [VERIFICACION-APPS-2026-06-14.md](VERIFICACION-APPS-2026-06-14.md),
> [WinXOS - Catálogo Apps.md](WinXOS%20-%20Cat%C3%A1logo%20Apps.md).

---

## 0. Contexto técnico imprescindible (leer antes de tocar nada)

El escritorio WinX corre sobre: **winxos-compositor** (C, wlroots 0.20, pixman en
VM) → **winx-jr** (runtime Bun por app: sirve el `.wxapp` por HTTP, inyecta
`__winxBridge`, lanza **cog/WPE** como superficie) → la app React/MUI.

Hallazgos operativos que afectan a TODAS las apps (ver `NOTAS-INGENIERIA.md` §9.28–§9.30):

- **cog/WPE (WebKit 2.48) NO sintetiza el evento `click` ni `contextmenu`** desde
  press+release. `winx-jr/runtime/src/inject.ts` añade un *sintetizador* global
  (pointerup → `click`/`contextmenu`) válido para panel y apps. ⇒ Cualquier app
  que dependa de `onClick`/`onContextMenu` funciona SOLO gracias a ese shim;
  evitar lógica que se rompa con eventos sintéticos (`isTrusted===false`).
- **Dedupe de React obligatorio**: build con `winx-runtime/build-wxapp.ts`
  (un solo React). Dos copias ⇒ hooks null ⇒ pantalla en blanco.
- **cog es single-instance por `--gapplication-app-id`**: no reutilizar ids;
  `spawn` borra `WINX_JR_APP_ID` para los hijos.
- **Render por software en VM**: `LIBGL_ALWAYS_SOFTWARE`, `WEBKIT_DISABLE_*`.
  Evitar dependencias de WebGL/canvas acelerado en el camino crítico.
- **Apps nativas Wayland (p.ej. foot) NO conectan** con el compositor (broken
  pipe). Las "apps" deben ser wxapps (cog) o servicios sin superficie.

---

## 1. Tareas transversales (aplican a CADA wxapp)

Checklist por app (ver tabla §6). Para cada `.wxapp`:

- [ ] **Compila deduped** sin errores: `bun run build-wxapps.ts <app>`.
- [ ] **Renderiza** en QEMU/VBox (no pantalla en blanco; sin errores en consola WPE).
- [ ] **Interacción**: clicks, menús contextuales, inputs y scroll funcionan con
  
      el shim de eventos (probar al menos un `onClick` real).
- [x] **manifest** presente y correcto. **DECIDIDO (2026-06-30)**: el canónico del
      **build/ISO/.desktop** es **`manifest.toml`** (`[package]/[runtime]/[ui]/[permissions]`)
      — es lo que `toolchain/scripts/repackage*.sh`/`build-tier2` leen y copian. **Cobertura
      COMPLETA**: las 90 apps tienen `manifest.toml` (era winx-terminal la única que faltaba →
      creado). `wxapp.toml` (`[app.permissions]/[[app.tools]]`/Store) y `manifest.winx.toml`
      (loader Rust `wxapp-loader`) **coexisten como capas distintas**, no se migran. Pendiente
      menor: unificar a futuro las tres si se consolida el loader.
- [ ] **Icono** propio en `/usr/share/winx/icons/png/<appkey>.png` (el dock/topbar
  
      lo resuelven por app-id; hoy faltan varios → icono genérico).
- [ ] **README.md** con propósito, capturas, API/bridges usados y estado.
- [ ] **Tema**: respeta `@winx/theme` + el tema compartido (`theme.get`/`onChange`),
  
      sin colores hardcodeados; modo claro/oscuro/alto-contraste.
- [ ] **i18n**: textos vía `@winx/shell` (no literales sueltos) — ES por defecto.
- [ ] **Bridge audit**: que los namespaces que usa existan en
  
      `winx-jr/runtime/src/bridge`. **Auditado 2026-06-30**: 26 handlers REALES
      (spawn, window, proc, process, perf, fs, display, ntreg, input, foreignToplevel,
      app, pkg, theme, shell, greeter, clipboard, sessions, audio, net, bluetooth,
      services, autostart, firewall, **update** [nuevo], **workspaces** [nuevo vía
      compositor rpc.c], aki-proxy). `firewall` degrada a mock etiquetado sin `nft`.
      Único pendiente: `wm.*` (pump Win32) en el compositor.
- [ ] **Chrome de ventana**: título correcto en la topbar (cog NO propaga
  
      `document.title` → la topbar deriva del app-id; revisar nombres legibles en
      `useActiveApp`/`WinxDock`).
- [ ] **Menús por-app** en la topbar: si la app tiene menús propios, definir su
  
      estructura (hoy la topbar muestra app activa + menús genéricos; falta
      protocolo de menubar por app).
- [ ] **Tests** mínimos (lógica pura): añadir `*.test.ts` donde aporte.
- [ ] **Cierre limpio**: `window.close` mata su cog; sin procesos WebKit huérfanos.

---

## 2. Runtime y plataforma (prioridad ALTA)

### winx-jr (runtime Bun + cog launcher)

- [ ] Documentar el shim de eventos (`inject.ts`) y cubrir `dblclick`, `wheel`,
  
      arrastres y teclado especial si hiciera falta.
- [ ] Empaquetado: hoy se usa `bun` baseline + bundle + wrapper (el `--compile`
  
      falla al descargar el runtime). Arreglar el `--compile` o documentar y
      automatizar el wrapper en el build de ISO.
- [x] Auditar/implementar los bridges *stub* (2026-06-30): audit completo — todos reales
      salvo `workspaces` (implementado vía compositor `rpc.c`) y `firewall` (mock etiquetado
      sin `nft`). Añadido `update.*` (check/apply con captura de stdout).
- [ ] `theme` bridge: validar persistencia y sondeo; considerar push en vez de poll.
- [ ] Manejo de errores del bridge (timeouts, socket caído) consistente.
- [ ] Tests del router `handleRPC` y de cada handler.

### winx-runtime (build/dedupe/hub)

- [ ] `build-wxapp.ts`: documentar y endurecer el dedupe; CI que falle si hay
  
      doble React.
- [ ] `check-all.ts`: convertirlo en verificación CI de TODAS las apps (build +
  
      lint + manifest válido).
- [ ] `hub.ts`/`bridge.ts`: revisar y documentar su rol vs winx-jr.

### winxos-compositor (C / wlroots)

- [x] **Servidor JSON-RPC `/run/winx/compositor.sock`** (`src/rpc.c`, 2026-06-30): antes
      inexistente (solo había el socket binario `-session`). Cubre `workspace.*`/`toplevel.*`/
      `window.*`/`input.*`. Compila limpio contra wlroots; link en el pipeline ISO. Falta `wm.*`.
- [ ] Documentar el modelo de passthrough + zonas (topbar/dock/orb) + grab de
  
      input (menús) — IPC `panel.grabInput` / `panel.setOrbRect`.
- [ ] Investigar por qué los clientes Wayland nativos (foot) no conectan; decidir
  
      si se soportan o se prohíben oficialmente.
- [ ] Revisar el log de depuración (quitar los `WLR_INFO` temporales de
  
      `on_cursor_button`/`setOrbRect` tras estabilizar).
- [ ] Tests/CI de arranque headless.

### SDK (apps/SDK + apps/winx-jr/sdk/packages: desktop, shell, theme)

- [ ] Unificar: aclarar relación entre `apps/SDK/` (con docs/examples/templates/
  
      tools/wxapps) y `apps/winx-jr/sdk/packages/`. ¿Duplicado? Consolidar.
- [ ] `@winx/desktop`: documentar cada namespace y su estado (real vs stub);
  
      tipos completos; ejemplos.
- [ ] `@winx/shell` (i18n, command palette, WinxApp): cobertura y docs.
- [ ] `@winx/theme`: tokens, glass, modos; alinear con el `theme` bridge.
- [ ] `GETTING_STARTED.md`/`templates`/`examples`: que generen una wxapp que
  
      arranque en el compositor real (no solo en navegador).
- [ ] CHANGELOG y versionado del SDK.

### xdg-desktop-portal-winx

- [ ] Revisar implementación y portales soportados (FileChooser, Screenshot,
  
      Settings…); integrar con el bridge fs/display.

---

## 3. Servicios / daemons (sin superficie)

Revisar build, arranque, supervisión (winxos-session/init), logs y manifest:

- [ ] **jarwinx-server** — servidor JarWinX (núcleo IA/servicios).
- [ ] **jarwinx-aiml** — modelos/inferencia.
- [ ] **jarwinx-mesh** — malla/cluster.
- [ ] **jarwinx-shell** — shell de servicios (¿bus inter-app?).
- [ ] **jarwinx-flow** — orquestación/flows.
- [ ] **jarwinx-meet** — videollamada/meet (ADR-0010).
- [ ] **intelligence** — capa IA común.
- [ ] **winx-api** — API local.
- [ ] **winxos-store** — servidor de Store/Update (firma minisign).
- [ ] **winx-syncd** / **winx-sync** — sincronización (daemon + gui/cli).
- [ ] **winx-voiced** / **winx-voice-bridge** / **winx-speech** — voz/wake-word.
- [ ] **winx-applets** — colección de applets (¿meta-paquete? aclarar).

Para cada uno: manifest, README, healthcheck, integración con la sesión y CI.

---

## 4. Apps Tier 2 (.wxapp) — revisión funcional

Agrupadas por dominio. Cada una pasa el checklist §1.

**Sistema / configuración**

- [ ] winxos-settings · winxos-store-gui · winx-package-gui · winx-regedit
- [ ] winx-taskmgr · winx-metrics · winx-startup-manager · winx-disk-manager
- [ ] winx-security-audit · winx-firewall-gui · winx-vpn · winx-shares
- [ ] winx-font-manager · winx-wine-manager · winx-usb-writer · winx-backup

**Archivos / contenido**

- [ ] jarwinx-files · winx-trash · winx-docview · winx-imageviewer
- [ ] winx-media · winx-paint · winx-color-picker · winx-code · winx-git

**Productividad / comunicación**

- [ ] winx-mail · winx-calendar · winx-calc · winx-classroom · winx-weather
- [ ] winx-terminal · winx-launcher · winx-welcome

**IA / nube / datos**

- [ ] winx-ai-dashboard · winx-mesh-dashboard · winx-recall · winx-cloud
- [ ] winx-cloud-sync · winx-crypt · winx-vault · winx-containers

**Shell del escritorio**

- [ ] winx-panel (topbar/dock/orb — ver issues abiertos §7)

---

## 5. Documentación

- [ ] Actualizar `apps/README.md` con la arquitectura real (winx-jr→cog) y el
  
      catálogo vigente.
- [ ] Refrescar `VERIFICACION-APPS-2026-06-14.md` con una verificación nueva.
- [x] Un README por app (2026-06-30): **cobertura completa** — los huecos reales eran
      `winx-greeter` y `winx-wallpaper` (creados); calendar/syncd ya lo tenían.
- [ ] Guía "Cómo crear una wxapp" end-to-end probada en el compositor.
- [ ] Documentar el contrato del bridge (`__winxBridge`) y cada namespace.

---

## 6. Tabla de estado por app (rellenar)

Leyenda: ✅ ok · ⚠️ parcial · ❌ falta · — n/a. Columnas: Build · Render ·
Interacción · Manifest · Icono · README · Tema · i18n · Tests.

> **Build verificado 2026-06-23** (`bun run build-wxapps.ts`): **46/46 wxapps
> compilan deduped, 0 fallos** ⇒ la columna *Build* es ✅ para todas las apps UI.
> Servicios con build propio: jarwinx-meet, jarwinx-shell, winxos-store.
> Falta verificar Render/Interacción **en el compositor real** (cada app abierta
> desde el dock) — eso desbloquea el resto de columnas.
>
> **Build de TODAS verificado — 0 fallos (2026-06-30)** (`bun run build-wxapps.ts`):
> **56 UI deduped + 4 own-build (3 servicios + winx-crea vía vite) + 3 stubs skipped, 0 failed**.
> `build-wxapps.ts` endurecido: si `buildWxapp` (bun) falla por imports Vite que bun no bundlea
> (winx-crea/Monaco usa `...?worker`), cae al `vite build` propio de la app (preservando el dedup
> de React para todas las demás). Gallery/crea desbloqueadas: el fallo era un symlink LOCAL roto
> `node_modules/@winxos` (EACCES, sombreaba el hoisted) → `rm -rf` lo arregla; crea necesitaba
> `bun install` POR-APP (el install en `/d/apps` raíz crashea Bun). Ver [[feedback-filesystem]].
>
> **winx-runtime ejecuta TODAS — verificado 2026-06-30** (`bun run src/check-all.ts`):
> **57/57 servibles** (56 UI + 1 servicio): cada `dist/` parsea, monta e indexa bajo el
> servidor/bridge real de winx-runtime (check end-to-end con servidor real OK). La **única**
> sin `dist` es **winx-applets** (meta-paquete legacy **superado**: sus applets ya son `.wxapp`
> standalone servibles — notepad/wordpad/charmap/snipping/calc/regedit/paint). jarwinx-aiml es
> servicio sin UI. Las 4 apps migradas a `WinxApp` (clipboard-manager/notes/quick-launcher/syncd)
> se reconstruyeron deduped y revalidaron servibles.
>
> **Actualización 2026-06-30** (las celdas `❌`/`?` de abajo van por detrás de la
> realidad): **Manifest** = ✅ para las 90 apps (`manifest.toml` canónico, ver §1).
> **README** = ✅ cobertura completa (ver §5). **Tests** = la GRAN mayoría ya tiene
> `*.test.*`; solo carecen **8**: winx-charmap, winx-crea, winx-greeter, winx-mcp,
> winx-notepad, winx-snipping, winx-wallpaper, winx-wordpad (de-forks/chrome sin
> lógica pura). El resto de columnas (Render/Interac./Tema/i18n) requiere el barrido
> en el compositor real para confirmarse celda a celda.

| App                  | Build | Render | Interac. | Manif | Icono | README | Tema | i18n | Tests |
| -------------------- |:-----:|:------:|:--------:|:-----:|:-----:|:------:|:----:|:----:|:-----:|
| winxos-settings      | ✅     | ✅      | ✅        | ✅     | ✅     | ✅      | ✅    | ⚠️   | ✅     |
| winxos-store-gui     | ✅     | ✅      | ⚠️       | ✅     | ⚠️    | ✅      | ⚠️   | ⚠️   | ❌     |
| winx-panel           | ✅     | ✅      | ⚠️       | ✅     | ✅     | ✅      | ✅    | ✅    | ✅     |
| winx-terminal        | ✅     | ?      | ?        | ✅     | ⚠️    | ✅      | ✅    | ?    | ❌     |
| jarwinx-files        | ?     | ?      | ?        | ✅     | ✅     | ✅      | ?    | ?    | ❌     |
| winx-calc            | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-calendar        | ✅     | ?      | ?        | ✅     | ?     | ✅      | ✅    | ✅    | ✅     |
| winx-mail            | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-media           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-paint           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-code            | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-git             | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-docview         | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-imageviewer     | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-color-picker    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-taskmgr         | ✅     | ✅      | ✅        | ✅     | ?     | ✅      | ✅    | ?    | ✅     |
| winx-metrics         | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-disk-manager    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-startup-manager | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-security-audit  | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-firewall-gui    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-vpn             | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-shares          | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-font-manager    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-wine-manager    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-usb-writer      | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-backup          | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-package-gui     | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-regedit         | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-trash           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-recall          | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-cloud           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-cloud-sync      | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-crypt           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-vault           | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-containers      | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-ai-dashboard    | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-mesh-dashboard  | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-classroom       | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-weather         | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-launcher        | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |
| winx-welcome         | ✅     | ?      | ?        | ✅     | ?     | ✅      | ✅    | ✅    | ✅     |
| winx-sync            | ?     | ?      | ?        | ✅     | ?     | ✅      | ?    | ?    | ❌     |

(Servicios sin GUI en §3; runtime/SDK en §2.)

---

## 7. Issues abiertos del shell (en curso, sesión 2026-06-23)

- [x] Topbar: icono WinX→menú sistema, nombre app activa, menús por-app, reloj 1
  
      línea, márgenes 2px.
- [x] Dock: caja de altura fija; sólo magnifican los iconos.
- [x] Click/contextmenu: shim sintetizador en `inject.ts` (WPE no los genera).
- [x] Spawn: borrar `WINX_JR_APP_ID` heredado (colisión single-instance).
- [x] Orbe: zona interactiva (`panel.setOrbRect`) + grab en arrastre.
- [x] Sesión: matar cogs huérfanos al reiniciar el compositor.
- [ ] **Abrir apps desde el dock**: el click sintético llega a `window` pero el
  
      `onClick` del icono no dispara (target fuera de `#root`). EN DEPURACIÓN.
- [ ] Menús del panel: cierre al clicar fuera (en zona de app) con menú abierto.
- [x] Protocolo de menubar por aplicación (la app publica sus menús a la topbar).
      **COMPLETO end-to-end** (2026-06-30): app `window.setMenu({menus})` → bridge → compositor
      `rpc.c` (almacena por ventana + lo emite en `toplevel.list`) → `useActiveApp` lo lee
      (`a.menu`) → `AppMenuBar` renderiza e invoca con `window.menuInvoke` (inyección de teclado).
      Las formas casan (`ToplevelMenu = {menus:{label,items}[]}`). Pendiente per-app: que cada app
      llame a `window.setMenu` para publicar su menú (hoy caen al menú de escritorio por defecto).

---

## 7b. Hallazgos de validación de render (2026-06-23)

Lote validado en el compositor real (lanzando cada app):

| App | Render | Nota |
|-----|:--:|------|
| jarwinx-files | ✅ | Sidebar + Location + New Folder. Completo. |
| winx-paint | ✅ | Canvas, color, pincel, GOMA/LIMPIAR/GUARDAR. |
| winx-taskmgr | ⚠️ | Renderiza, pero **"No rows"** — `proc.list` (bridge) no devuelve datos. |
| winx-calc | ✅ | No abría (wrapper a `winx-applets/dist/calc` sin index.html). **Arreglado y VALIDADO**: calculadora completa (dígitos, operadores, paréntesis, =). |
| winx-regedit | ✅ | Igual que calc. **Arreglado y VALIDADO**: UI de árbol + valores (HKLM). Datos del registro sparse (bridge `ntreg` → completar). |

Lote 2 (2026-06-24):

| App | Render | Nota |
|-----|:--:|------|
| winx-taskmgr | ✅ | **`proc.list` ARREGLADO** (forma `cpuPct`/`memMb`/`ppid`/`command` ≡ SDK; antes `cpu`/`ram` → grid vacío). Lista real de procesos con CPU%/RAM. |
| winxos-store-gui | ✅ | Catálogo con tarjetas por categoría (Git, VSCodium, Firefox, VLC…), tabs, búsqueda. Completo. |
| winx-mail | ✅ | Inbox/Sent + lista + panel de lectura (datos demo). |
| winx-media | ✅ | Reproductor: now-playing + playlist. |
| winx-code | ✅ | Editor básico (Nuevo/Abrir/Guardar). |
| winx-weather | ✅ | Actual + pronóstico 4 días (datos demo/offline). |
| winx-metrics | ✅ | **ARREGLADO** vía el fix de `@winx/sidecar` (abajo). Muestra datos (Carga/Memoria/Disco/Procesos). Datos demo hasta levantar `winx-metricsd`. |

### 🔧 Fix: menú Start (winx-launcher) vacío + bridge `fs` incompleto (2026-06-24)
El launcher mostraba "No matching applications". Dos causas:
1. **Bridge `fs` incompleto**: el launcher hace `fs.read(<.desktop>)` para leer cada
   entrada, pero el bridge **NO tenía `read`** (ni `write`) → cada .desktop se
   descartaba → 0 apps. Además `fs.list` devolvía `type:"dir"|"file"` pero el SDK
   `FsEntry` usa `isDir`. **Fix**: añadidos `fs.read`/`fs.write` (base64, como
   espera el SDK) + campo `isDir` en `list`. (Beneficia a Files, Trash, etc.)
2. **Faltaban `.desktop`**: solo 4 de ~60 apps tenían entrada en
   `/usr/share/applications`. **Fix**: `repackage.sh` genera un `.desktop` por cada
   app con `manifest.toml` + wrapper instalado (**45 generados**).
- **VALIDADO**: el menú Start ahora lista las 45 apps (búsqueda + categorías).
  Pendiente: iconos por-app (hoy placeholder genérico).

### ✅ B) Applets huérfanos de-forkeados a apps standalone (2026-06-24)
`winx-applets` construía cada sub-applet con `bun build --outdir dist/<applet>`
que produce `main.js` pero **NO `index.html`** (y sin dedupe de React) → winx-jr
fallaba ("missing index.html"). Se de-forkearon los 4 huérfanos a apps `.wxapp`
standalone (como ya estaban calc/regedit/paint): scaffold propio (package.json,
tsconfig, AppletShell local, manifest.toml, README), build vía `build-wxapps`
(dedupe + ) y `repackage.sh install_new_app` (genera index.html + wrapper).
**VALIDADO en QEMU**:
- **winx-notepad** ✅ editor (Nuevo/Abrir/Guardar, buscar/reemplazar, codificación).
- **winx-wordpad** ✅ RTF (fuente/tamaño, B/I/U/S, alineación, listas, colores).
- **winx-charmap** ✅ mapa de caracteres Unicode (bloques, búsqueda, buffer).
- **winx-snipping** ✅ recortes (degrada con aviso: `wlr-screencopy` pendiente en
  el compositor — tarea B-A).

`install_new_app` en repackage es reutilizable para cualquier app de-fork futura.

### 🔧 Fix sistémico: `@winx/sidecar` (afectaba a ~15 apps)
`SDK/packages/@winx/sidecar` llamaba a `bridge.invoke(method)`, pero el
`__winxBridge` real (inject.ts) expone `.call`. ⇒ `b.invoke` era `undefined` →
TypeError en CADA llamada de sidecar, y como `__winxBridge` siempre está inyectado,
**nunca** se aplicaba el fallback demo. **Todas** las apps con sidecar (metrics,
ai-dashboard, api, backup, vpn, vault, crypt, cloud, containers, disk-manager,
security-audit, shares, font-manager, startup-manager, …) quedaban sin datos.
- **Fix**: usar `b.call`; y si el host no implementa el namespace (lanza), degradar
  al mock en vez de propagar. Reconstruidas las 46 apps + `repackage.sh` ahora
  sincroniza TODOS los dists al rootfs (44).
- **VALIDADO**: winx-metrics (0.42 / 38% / 61% / 214) y winx-ai-dashboard (tabla de
  modelos phi4/llama3/whisper) pasan de rotos a mostrar datos. winx-vault OK
  (bóveda bloqueada). jarwinx-files sin regresión.

### De-fork de applets INCOMPLETO (causa sistémica)
`winx-applets/dist/<applet>/index.html` **falta para todos** (calc, charmap,
mspaint, notepad, regedit, snipping, wordpad). Los wrappers `/usr/bin/<app>`
apuntan ahí ⇒ no abren. Estado por applet:
- **calc, regedit** → tienen app standalone completa → wrapper repunteado
  (`repackage.sh fix_defork`). ✅
- **mspaint** → alias legacy de `winx-paint` (standalone) → repunteado. ✅
- **charmap, notepad, snipping, wordpad** → **sin standalone** y bundle roto ⇒
  hay que: (a) migrarlos a app `.wxapp` propia (como calc/paint), o (b) arreglar
  el build de `winx-applets` para que emita `index.html` por applet. (notepad →
  absorber en `winx-notes`; wordpad → `winx-notes`/`winx-applets` per catálogo.)

### Otros pendientes detectados
- ~~`proc.list` bridge vacío~~ → **RESUELTO** (§7b lote 2): forma `cpuPct`/`memMb`/
  `ppid`/`command`. taskmgr/metrics ya muestran datos.
- ~~Estandarizar el formato de manifest~~ → **RESUELTO** (2026-06-30): `manifest.toml` es el
  canónico del build (lo leen `repackage*.sh`/`build-tier2`); las 90 apps lo tienen (creado el de
  winx-terminal, único que faltaba). `wxapp.toml`/`manifest.winx.toml` coexisten como capas Store/loader.

### ✅ Confirmación visual del launcher + Tier 0/1 (2026-06-24, cont.)
- **Launcher RE-CONFIRMADO** (captura `tmp/launcher2.png`): el menú Start lista
  todas las apps (Administrador de tareas, Configuración, Files, Firewall, Foot,
  Papelera, Vim + familia WinX: Calc/Calendar/Charmap/Cloud/Code/Console/Containers/
  Crypt/Disk-Manager/Git/Imageviewer…), con **pestañas de categoría** (All, System,
  Internet, Office, Graphics, Development, AI & JarWinX, Games, Win32) y **búsqueda**.
  Único pendiente cosmético: iconos por-app (hoy placeholder genérico).
- **Tier 0/1 cerrado** (NOTAS-INGENIERIA.md §9.32/§9.33): splash de marca temprano
  (WinX OS + spinner + fases) y **greeter gráfico** (login PAM + selector de usuario
  + opciones de sesión) antes del escritorio. El flujo de arranque ya es:
  GRUB → splash → greeter → escritorio.

### 🔧 Fix de build: `@mui`/`@emotion` no resolvían en apps con `@winx/ui` (2026-06-24)
`apps/SDK/node_modules/.bun` quedó VACÍO → los symlinks de `@winx/ui`
(`node_modules/@mui/material` → store .bun) rotos → `buildWxapp` fallaba con
`File not found "@mui/material"` para CUALQUIER app que use `@winx/ui` (regedit,
settings, …). `bun install` no repobló el store. **Fix** en
[winx-runtime/src/build-wxapp.ts](winx-runtime/src/build-wxapp.ts): el plugin de
dedupe ahora redirige TODO `@mui/*` y `@emotion/*` (incl. subpaths) a la copia
HOISTED vía `Bun.resolveSync(spec, hoistBase)` — sortea el symlink roto **y**
deduplica @mui/emotion a una sola copia. Desbloquea el rebuild de todas las apps
con @winx/ui.

### ✅ regedit: árbol de registro realista (2026-06-24)
`apps/winx-regedit/src/sidecar.ts`: el mock (namespace `reg`, que el bridge no
implementa) era sparse (HKLM→Software→WinX). **Enriquecido** a un registro estilo
Windows: raíz virtual "Equipo" + **5 hives** (HKCR/HKCU/HKLM/HKU/HKCC) navegables,
con claves/valores realistas (HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion,
HKLM\SOFTWARE\WinX, HKLM\HARDWARE\...\CentralProcessor\0, HKCU\Control Panel\...,
HKCU\Environment, …). `regtree.parentKey` → hive raíz vuelve a "Equipo". Edición en
memoria (set actualiza el árbol). **VALIDADO en QEMU**: las 5 hives bajo EQUIPO.

### ✅ Validación de render del último lote — 14 apps (2026-06-24/25)
Lanzadas desde un shell de consola serie (`console=ttyS0` → login root) tras el login
gráfico, con `winx-jr <app>/dist/main.js` + captura QMP (la automatización por clicks
del launcher es frágil: el dock crece y desplaza el icono Start, no hay hotkey de
launcher fiable, y el cierre del topbar no cierra el cog). **Todas renderizan**:

| App | Render | App | Render |
|-----|:--:|-----|:--:|
| winx-calendar | ✅ agenda+eventos | winx-disk-manager | ✅ tabla discos/particiones |
| winx-color-picker | ✅ HEX/RGB/HSL | winx-git | ✅ repo/rama/commits/historial |
| winx-imageviewer | ✅ visor (vacío) | winx-containers | ✅ web/db/cache + start/stop |
| winx-font-manager | ✅ familias+muestras | winx-package-gui | ✅ paquetes instalado/quitar |
| winx-security-audit | ✅ hallazgos severidad | winx-recall | ✅ timeline actividad |
| winx-startup-manager | ✅ items + conmutar | winx-usb-writer | ✅ dispositivos + escribir ISO |
| winx-cloud-sync | ✅ remotos (drive/s3/box) | winx-vpn | ✅ WireGuard (tras instalar) |

### 🔧 Dos fixes de empaquetado (desbloquean apps)
1. **index.html faltante** ([winx-runtime/src/build-wxapp.ts](winx-runtime/src/build-wxapp.ts)):
   `buildWxapp` solo emitía `main.js`; **50 de 51** apps NO tenían `index.html` en su
   dist fuente (las del rootfs lo heredaban del build de ISO original; las nuevas no
   → `winx-jr: missing index.html`). Ahora `buildWxapp` genera uno genérico si falta.
2. **Apps nuevas no instaladas** (`tmp/repackage.sh`): el loop de sync solo ACTUALIZABA
   apps ya en el rootfs → las nuevas (winx-vpn + 2) quedaban fuera. Ahora crea dir +
   wrapper + dist para las que falten (3 instaladas).

### Pendientes menores restantes (apps)
- [ ] Iconos por-app en el launcher (placeholder genérico hoy).
- [ ] Daemons: `winx-metricsd` (métricas reales) y `wlr-screencopy` en el compositor
      (winx-snipping degrada con aviso).
- [ ] UX shell: cierre del topbar no cierra el cog; sin hotkey de launcher (Super);
      el dock no se contrae al cerrar apps (sus iconos persisten).

### ✅ Barrido de CONTRASTE / legibilidad — 2026-06-30

Síntoma: "muchas partes oscuras donde las letras no se distinguen del fondo", sobre todo en
las apps genéricas/sencillas. **Causa raíz**: el idiom de texto secundario era
`sx={{ opacity: 0.6 }}` — sobre el dark theme atenúa el texto claro hacia el fondo (contraste
≈4:1, por debajo de WCAG AA). El tema en sí tiene buen contraste (`text` `#e7e9f0` sobre bg
`#0f1117` ≈15:1) y `GlassCard` es oscuro a propósito (ADR-0033) — el contraste lo aporta el
texto, así que dimar con opacity lo rompe.

**Fix sistémico** (como hace la gallery): reemplazado el dimming por el token sólido
**`color: "text.secondary"`** (#9aa0b4, ≈7:1). Barrido: **~45 sitios en ~25 apps** (los simples
`sx={{ opacity: 0.5|0.6|0.7 }}` y los que llevaban props extra), **preservando** las opacities
funcionales (estados done/disabled, condicionales) y los iconos decorativos grandes (watermark).
**Verificado**: typecheck 0 (panel/settings/taskmgr), rebuild deduped, **servible 54/54**. Regla
documentada para no reaparecer.

**Refuerzo de surfaces glass (`useGlass` en `compat.tsx`, aplicado)**: subida la opacidad y un punto
de luminosidad en dark para que los recuadros (GlassCard/Panel) se distingan del fondo casi-negro y el
texto tenga respaldo consistente sobre cualquier wallpaper — `panel` 8%/0.72 → 12%/0.82, `chrome`
10%/0.88 → 13%/0.92, `window` 0.96 → 0.97 (light análogo). Token compartido → apps **y** gallery
quedan coherentes. Verificado: typecheck 0, rebuild deduped, servible 54/54.

### ✅ Barrido de cumplimiento UI SDK (`@winxos/ui` / ui-gallery) — 2026-06-30

Auditadas **51 apps UI** (uso de `@winxos/ui`, `WinxApp`, tokens de tema, iconografía):

- **Scope `@winx/ui` → `@winxos/ui`: migración COMPLETA** — 0 apps usan el scope legacy.
- **Adopción de `@winxos/ui`: 47/51.** Excepciones (justificadas, NO se fuerzan):
  - **winx-crea** — editor Monaco (66 ficheros, sin MUI): excepción legítima al modelo de
    componentes MUI. **Ya está theme-integrado** (revisado 2026-06-30): su chrome usa un sistema
    de **variables CSS** centralizado (`app.css :root --vsc-*`, 154 `var()`) y
    `services/winxTheme.ts::applyWinxTheme()` (llamado en `main.tsx`) lee los tokens compartidos
    (`colorPrimary/colorSecondary/colorScheme` de `window.__WINXOS_THEME__`) aplicando acento + glass.
    Los "60 hex" eran las DEFINICIONES del palette (práctica correcta), no hardcodeo disperso → falso
    positivo. **Mejora pendiente (no compliance)**: `app.css` no consume `[data-winx-scheme]` → el
    editor queda siempre en su base VSCodium dark aunque el SO esté en claro (requiere palette light
    + tema Monaco claro; el dark-por-defecto de un editor es defendible).
  - **winx-applets** — colección legacy de-fork en retirada (sus applets se migran a `.wxapp`
    standalone: calc/paint/regedit ya hechos; notepad/wordpad/charmap/snipping pendientes).
  - **winx-greeter / winx-wallpaper** — *chrome del SO* a pantalla completa opaca (login / capa
    de fondo); no montan `WinxApp` por diseño, usan `winxTheme`. Sus hex son acentos de login +
    el degradado de fondo (contenido).
- **Homogeneización de provider (HECHO)**: 4 apps migradas del shim de compat
  `WinXThemeProvider` → al provider canónico **`WinxApp`** (tema + GlobalStyles + i18n):
  winx-clipboard-manager, winx-notes, winx-quick-launcher, winx-syncd. **typecheck 0**. Ya
  ninguna app en `apps/` usa el shim deprecado (solo quedan duplicados en `SDK/wxapps/` + templates).
- **Iconografía**: catálogo `Icons` de `@winxos/ui` = **52 glifos UI comunes**; para glifos
  **app-específicos** (CreateNewFolder, InsertDriveFile, perfiles de shell…) el `@mui/icons-material`
  directo es **aceptable** (se tematizan por `currentColor`). Migración parcial al catálogo crearía
  inconsistencia → se reserva `Icons` para los comunes.
- **Hex hardcodeado**: la mayoría es **contenido** (swatches de acento, paletas ANSI, previews/
  gradientes de wallpaper, inputs de color), no chrome. Las violaciones de chrome reales se
  corrigieron a tokens en winxos-settings / winx-terminal / winx-welcome (esta sesión).

**Veredicto**: cumplimiento UI SDK **ALTO y homogéneo**.

**Dedup `SDK/wxapps/*` (HECHO 2026-06-30)**: `build-tier2.sh` marca esas copias como
"obsoletas/rotas" y **prefiere `apps/<app>`** (fallback solo si falta). Resuelto como con terminal:
trackeadas las copias canónicas `apps/{winx-clipboard-manager,winx-notes,winx-quick-launcher}`
(estaban untracked) y eliminadas las obsoletas de `SDK/wxapps/` (staged: +55 / −44). **`SDK/wxapps/`
queda vacío** (tras terminal + estas 3) → **una sola fuente por app** en `apps/`. Revalidado:
las 3 reconstruyen deduped y siguen **servibles** (53/53).

**Cierre del barrido**: revisado winx-crea — **ya theme-integrado** (CSS vars + `applyWinxTheme`),
el "chrome a tokens" era falso positivo (ver excepción arriba). No quedan no-conformidades de UI SDK;
solo mejoras opcionales no-compliance (modo claro en crea; live theme-sync donde aplique).

### ✅ Sesión 2026-06-30: IPC real del compositor + datos reales en Settings/Welcome

**Servidor JSON-RPC del compositor (NUEVO — antes inexistente).** Se descubrió que
`/run/winx/compositor.sock` (JSON-RPC que asumen panel y user32) **no lo servía nadie**:
el compositor solo tenía el socket BINARIO `compositor-session.sock` (HELLO/BYE). Por eso
`workspaces` Y `foreignToplevel`/`input`/`window` del panel obtenían `[]`. **Implementado**
`subsystems/winxos-compositor/src/rpc.c` (wireado en main.c + meson), servidor JSON-RPC
newline-delimited integrado en el `wl_event_loop`, que cubre:
- **`workspace.*`** (state/activate/moveWindow/setCount) — escritorios virtuales reales en el
  scene graph (`view->workspace` + `wlr_scene_node_set_enabled`), sin protocolo Wayland extra
  (apps agnósticas). Bridge `runtime/src/bridge/workspaces.ts` (ya no es stub `return []`).
- **`toplevel.*`** (list/activate/close) — el dock lista ventanas reales (antes `[]`).
- **`window.*`** (setSize/minimize/tile[max/restore/left/right/center]/setMenu) — gobierno real
  de ventanas; `setMenu` almacena el modelo por ventana y `toplevel.list` lo emite (menubar por
  app, ADR-0090 → punto §7 desbloqueado parcialmente).
- **`input.*`** + **`window.menuInvoke`** — inyección de teclado real (reverse-lookup keysym→keycode
  sobre el keymap xkb del seat + `wlr_seat_keyboard_notify_key/modifiers`; parser de atajos,
  `input.type` decodifica UTF-8 char a char).
- Pendiente: `wm.*` (pump Win32) → method-not-found. VALIDACIÓN: rpc.c compila limpio contra
  headers reales de wlroots (gcc -fsyntax-only en WSL); el LINK completo es del pipeline ISO
  (skew local: repo wlroots 0.20.1 vs target 0.21 + wayland≥1.24).

**Settings — datos reales (antes mostraban defaults hardcodeados al montar):**
- About → lee `/etc/os-release` + kernel/arch/hostname reales (antes versión `0.3.0-poc` fija).
- Update → endpoint full-stack **nuevo** `update.check/apply` (bridge `_exec` captura stdout, que
  `spawn.run` NO hace) → refleja el resultado real (antes ignoraba la salida y siempre decía
  "actualizado").
- JarWinX → lee estado real de servicios (`services.list`); Language → lee locale/keymap actuales
  (`/etc/locale.conf`, `/etc/vconsole.conf`); System → `arch` real (añadido a `perf.snapshot`).

**Welcome — `finish()` aplicaba NADA (era un stub de config).** Reescrito para aplicar de verdad:
locale/keyboard/timezone (`localectl`/`timedatectl`), tema (registro + tema compartido) y habilitar
los servicios opt-in (`systemctl enable --now`). La cuenta se crea en build-time (no la toca).

**Otros:** winx-terminal **deduplicado** (eliminada copia legacy `SDK/wxapps/winx-terminal`; única
fuente `apps/winx-terminal`) + chrome a tokens de tema + 6 errores de tipo preexistentes corregidos.
taskmgr `TabPerformance` leía la forma plana obsoleta de `Snapshot` (NaN) → reescrito a la real.
8 errores de tipo preexistentes en `runtime/bridge/process.ts` (PTY stdin) corregidos.

---

## 8. Orden sugerido de ejecución

1. Estabilizar el shell (§7: dock-launch, menús) — desbloquea probar el resto.
2. Runtime/SDK (§2) — base de todas las apps.
3. Barrido de wxapps por dominio (§4) rellenando la tabla (§6).
4. Servicios (§3).
5. Documentación (§5) en paralelo, app por app.
