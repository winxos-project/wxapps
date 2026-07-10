# ADR-0028: Tier 2 UI toolkit — React + MUI sobre winx-jr + WebView Wayland

- **Estado**: aceptado (consolida y reemplaza el ADR Tier 2 previo de componentes Settings/Explorer/Terminal/Applets, n.º 0025 en la numeración antigua)
- **Tier afectado**: 2 (Desktop) — con impacto en Tier 3 (apps que reusan el mismo host)
- **Autores**: @core-team
- **Fecha**: 2026-05-26

## Contexto

El ADR Tier 2 previo (n.º 0025, hoy consolidado aquí) fijó
C++20 + Qt6 como toolkit único de Tier 2 (Settings, Explorer, Applets) y C
para Terminal (fork de `foot`). Ese ADR optimizaba por "una sola superficie
de auditoría".

Cinco meses después la realidad del proyecto ha cambiado:

- La pila JS de WinX ya está madura: `apps/winx-jr/` (fork de Bun, Tier 3) y
  `apps/jarwinx-shell/` (TypeScript estricto) están operativos, con SDK
  `@winxos/desktop` documentado y patrón `.wxapp` para apps Tier 4.
- El equipo y la comunidad apuestan por **React + MUI** como toolkit UI por
  velocidad de iteración, ecosistema de componentes accesibles (MUI cumple
  WAI-ARIA por defecto) y reutilización entre desktop / JarWinX Server / Store
  web.
- Mantener Qt6 *y* TypeScript/React en paralelo duplica conocimiento,
  herramientas de QA visual y pipelines de empaquetado.
- El nuevo [ROADMAP-UX](../../archivo/ROADMAP-UX.md) introduce dos componentes Tier 2
  nuevos (App Launcher §2 y Files §3) y una reescritura de Settings (§11);
  decidir el toolkit antes de scaffoldearlos evita deuda.

Restricciones que se mantienen:

- Wayland-only, multi-arch (x86-64 + aarch64) desde día uno.
- Cero telemetría ([ADR-0003](.)).
- IPC propio con WinX-NT (csrss/user32) sin cambios.
- Pipeline gráfico Vulkan en `winxos-compositor` (ADR-0026) intacto.

## Decisión

A partir de Phase 7.5b, **todas las apps Tier 2 con UI gráfica** (panel,
launcher, explorador de archivos, settings, applets, taskmgr, welcome,
firewall-gui) se construyen con **React 18 + MUI v6 + TypeScript estricto**,
ejecutándose en un **host WebView nativo Wayland** controlado por
`winx-jr` (Bun fork).

Stack canónico Tier 2:

| Capa            | Tecnología                                   | Notas                                          |
| --------------- | -------------------------------------------- | ---------------------------------------------- |
| Lenguaje        | TypeScript 5.x estricto                       | `tsc --strict`, `biome` lint                   |
| Framework UI    | React 18                                      | Hooks, Suspense, Concurrent rendering          |
| Componentes     | MUI v6 (`@mui/material` + `@mui/icons-material`) | Tema WinX Light/Dark/HC con `createTheme`     |
| Estado          | Zustand (preferente) o React Context          | Sin Redux salvo justificación explícita        |
| Build           | `bun build` (target browser/esm)              | Sin webpack/vite                               |
| Runtime JS      | `winx-jr` (Bun fork)                          | Mismo runtime que Tier 3                       |
| Host WebView    | **WPE WebKit** (primario), `cef-minimal` (fallback) | Wayland-native, sin X11                  |
| Bridge nativo   | `@winxos/desktop` (SDK winx-jr)                 | Window mgmt, wlr-layer-shell, tray SNI, AKI    |
| Terminal        | ~~fork de `foot` (C)~~ → **React + MUI + xterm.js** | Excepción retirada por [ADR-0059](ADR-0059-winx-terminal-react-mui.md) (2026-06-11) |

Componentes afectados y su estado:

| Componente              | Antes (Tier 2, ADR previo 0025)        | Ahora (ADR-0028)                       | Acción              |
| ----------------------- | ----------------------- | -------------------------------------- | ------------------- |
| `apps/winx-panel/`      | (nuevo)                 | React + MUI                            | scaffold (ADR-0029) |
| `apps/winx-launcher/`   | (nuevo)                 | React + MUI                            | scaffold            |
| `apps/jarwinx-files/`     | Qt6 / Files Community   | React + MUI                            | scaffold (ADR-0030) |
| `subsystems/winxos-settings/` | Qt6 greenfield      | React + MUI                            | reescribir          |
| `apps/winx-taskmgr/`    | Qt6 greenfield          | React + MUI                            | scaffold            |
| `apps/winx-applets/`    | Qt6 greenfield          | React + MUI (panel SNI items)          | reescribir          |
| `apps/winx-welcome/`    | (nuevo)                 | React + MUI                            | scaffold            |
| `apps/winx-firewall-gui/` | Qt6 (ya implementado) | Migración programada Phase 8.2         | migrar              |
| `apps/winxos-store-gui/`  | Qt6 pendiente           | React + MUI                            | reemplaza pendiente |
| `apps/SDK/wxapps/winx-terminal/`   | fork `foot` (C)         | React + MUI + xterm.js                 | reemplazado (ADR-0059) |

### Host WebView — por qué WPE WebKit

- **Wayland-native**: render directo a `wl_surface` sin X11 ni capas
  intermedias.
- **Sin Chromium/Electron**: cero telemetría heredada de Chrome; superficie
  de actualización auditada por upstream WebKit/GNOME.
- **LGPL**: enlace dinámico, empaquetable como `.wxpkg` separado
  (`webkit2gtk-4.1` o `wpewebkit-2.x`).
- **Multi-proceso**: cada app corre en su propio UIProcess + WebProcess,
  aislamiento de fallos.
- **Aarch64** maduro (WPE es de hecho la referencia en embedded/ARM).
- **Fallback `cef-minimal`** sólo si una app concreta necesita una API que
  WPE no expone todavía (decisión por componente).

NO se usa Electron ni Tauri:

- Electron arrastra Chromium completo (~150 MB), políticas de update propias
  y telemetría histórica.
- Tauri es válido técnicamente, pero su WebView delega en el del sistema
  (en Linux: webkitgtk); preferimos controlar la versión y los flags WebKit
  centralmente vía `winx-jr` + WPE.

### Bridge nativo `@winxos/desktop`

Vive en `apps/winx-jr/sdk/@winxos/desktop/` y expone como módulo TS:

- `window`: crear/cerrar ventanas, fullscreen, maximize, snap.
- `layerShell`: `wlr-layer-shell` (panel, notificaciones, overlay launcher).
- `tray`: `org.kde.StatusNotifierItem`.
- `clipboard`, `notifications`, `globalShortcuts`.
- `fs`: API alto nivel con resolución NT/POSIX (consume libwinxnt).
- `pkg`: lectura de `/var/lib/winxos-pkg/installed/`.
- `aki`: cliente MCP del kernel.

Cada app declara en `manifest.toml` los permisos que requiere; el SDK los
exige al host antes de exponer el módulo.

## Alternativas consideradas

### Alt A — Mantener el stack del ADR Tier 2 previo (0025, Qt6 puro)
- Pros: ya tenemos `winx-firewall-gui` en Qt6, una sola toolchain C++.
- Contras: ralentiza iteración UI, duplica conocimiento con la pila JS ya
  desplegada, MUI v6 no tiene equivalente directo en Qt6 (KDE Frameworks
  está acoplado al ecosistema KDE).
- Descartada por: feedback de equipo + roadmap UX masivo que requiere
  iteración rápida.

### Alt B — Electron por defecto
- Pros: API más rica, ecosistema enorme, soporte multiplataforma "gratis".
- Contras: Chromium pesado, historial de telemetría, política privacidad
  WinX prohíbe phone-home; cada app son ~150 MB.
- Descartada por privacidad y tamaño.

### Alt C — Tauri (Rust + WebView del sistema)
- Pros: binarios pequeños, backend Rust ya familiar al equipo.
- Contras: WebView delegado al sistema (webkitgtk en Linux); pierde control
  sobre versión de WebKit y flags; añade Rust al loop UI que ya queremos en
  TS/JS.
- Descartada por consistencia con winx-jr.

### Alt D — Híbrido (Qt6 para Settings/TaskMgr, React+MUI sólo para apps nuevas)
- Pros: respeta inversión hecha en firewall-gui.
- Contras: dos toolchains UI permanentes; QA visual doble; los usuarios
  perciben inconsistencias.
- Descartada por: la intención del equipo es **un único stack UI** Tier 2.

## Política UX obligatoria (addendum 2026-05-28)

Toda app Tier 2/3/4 rehecha o nueva sobre este stack **debe** cumplir:

1. **Modo ventana siempre** (resizable, draggable por la titlebar); nunca fullscreen forzado.
2. **Controles de ventana siempre visibles** en la esquina superior derecha: minimizar, maximizar y **cerrar** (close button presente sin excepción). Atajo `Alt+F4` además del clic.
3. **Menú contextual (clic derecho)** en todos los elementos interactivos (iconos, items de listas/árboles, áreas vacías). Mínimo: `Abrir`, `Propiedades`, `Copiar`/`Pegar` y acciones específicas del item.
4. **Tooltips on-hover** en todos los iconos y botones-icono sin texto visible. Delay ~500 ms, texto descriptivo + atajo si aplica.
5. Features de "nivel superior" respecto a las apps Windows equivalentes: búsqueda fuzzy, paleta de comandos `Ctrl+Shift+P`, undo/redo donde aplique, dark mode y temas, accesibilidad (focus visible, ARIA), i18n `es_ES`/`en_US` desde el día uno.

Implementación recomendada: componentes MUI `Tooltip`, `Menu`+`MenuItem` para context menu, y shell de ventana propio `@winxos/window-chrome` que renderice siempre close/min/max.

## Componentes consolidados del ADR Tier 2 previo (Terminal y Applets)

Las decisiones siguientes provienen del ADR de componentes Tier 2 (n.º 0025,
numeración antigua) y **siguen vigentes sin cambios**; se consolidan aquí para no
perder su justificación al unificar el toolkit:

### Terminal — fork de `foot` (C, Wayland nativo) — **retirado por ADR-0059 (2026-06-11)**

> Esta excepción quedó **superseded** por [ADR-0059](ADR-0059-winx-terminal-react-mui.md):
> el terminal oficial es `apps/SDK/wxapps/winx-terminal/` (React + MUI + xterm.js sobre `winx-jr`).
> Se conserva la justificación histórica:

- **MIT**, Wayland-native, C, ~15 kLOC, maintainer activo, sin telemetría. NO se rehace en React/MUI. *(histórico)*
- Soporte completo VT100/ECMA-48/xterm, fonts, ligaduras, IME, sixel; performance server/client.
- Integra tokens WinX Motion (paleta, radii, animación de apertura) + adapter ConHost vía csrss para apps Win32.
- Alternativas descartadas en su día: **wezterm** (Rust+Lua, ~80 kLOC, árbol de deps grande), **Windows Terminal fork** (C++/WinRT, no Wayland-native), **VT clean-room** (reescritura sin valor diferencial).

### Applets — bandeja de sistema (ahora React + MUI / SNI)

- Set inicial canónico: **clock, network (NetworkManager), volume (PipeWire), battery (upower), notifications**.
- Inspiración de referencia: waybar (MIT), descartado como fork por su arquitectura plugin/CSS incompatible con los tokens congelados de WinX Motion.
- Bajo este ADR los applets se exponen como items SNI (`org.kde.StatusNotifierItem`) del panel React+MUI, no como binario Qt6 independiente.

## Consecuencias

### Positivas

- Un único toolkit UI (React + MUI) reutilizable entre Tier 2 (desktop),
  Tier 3 (JarWinX Server web UI) y Tier 4 (apps `.wxapp`).
- Iteración UI rápida con hot-reload (`bun --hot`) durante desarrollo.
- Accesibilidad de serie (MUI cumple WAI-ARIA; ayuda a §7 del ROADMAP-UX).
- Mismo runtime (`winx-jr`) y mismo lint (`biome`) que la pila Tier 3.
- WPE WebKit en `.wxpkg` separado: actualizable sin tocar apps.

### Negativas / riesgos

- **WPE WebKit como dependencia crítica de runtime** en Tier 2: si WPE
  rompe, no hay desktop. Mitigación: pinear versión, `.wxpkg` con rollback,
  fallback `cef-minimal` documentado.
- **Coste de RAM por app** > Qt6 (cada WebView trae JS engine + GPU
  process). Mitigación: arquitectura multi-process compartiendo
  `NetworkProcess`/`GPUProcess` cuando WPE lo permite; objetivo ≤ 60 MB
  RSS por app idle.
- **Migración de `winx-firewall-gui` (Qt6 → React+MUI)**: trabajo extra.
  Programada a Phase 8.2; mientras tanto convive con el resto.
- LGPL de WebKit obliga a enlace dinámico (regla §6.4 de
  PROJECT-GUIDELINES). Ya cumplido por diseño (paquete separado).
- Performance gráfica pura inferior a Qt6 nativo en animaciones complejas;
  no es bloqueante para Tier 2 (apps de productividad, no juegos).

### Acciones derivadas

- [ ] ADR-0029 (`winx-panel`): arquitectura del panel React + layer-shell.
- [ ] ADR-0030 (`jarwinx-files`): arquitectura del explorador de archivos.
- [ ] Scaffold `apps/winx-launcher/` con React + MUI + bun.
- [ ] Scaffold `apps/jarwinx-files/` con React + MUI + bun.
- [ ] Documentar SDK `@winxos/desktop` en `apps/winx-jr/sdk/docs/desktop.md`.
- [x] Empaquetar WPE WebKit como `webkit-wpe-2.46.x.wxpkg` (Tier 1 runtime
      dep) en Phase 7.5b. Recipe `toolchain/scripts/repackage-webkit-wpe.sh`
      (multi-arch) + manifest `packages/webkit-wpe/manifest.toml`.
- [ ] Plan de migración `winx-firewall-gui` (Qt6 → React+MUI), Phase 8.2.
- [ ] Actualizar
      [PROJECT-GUIDELINES.md §3.1](../../.github/PROJECT-GUIDELINES.md)
      reflejando el cambio de toolkit Tier 2.
- [ ] Marcar el ADR Tier 2 previo (0025) como **superseded by ADR-0028**.
- [ ] Actualizar [apps/README.md](../../apps/README.md) con la nueva
      tabla de componentes.

## Verificación

- Build pasa para `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu`:
  `bun build` produce bundles deterministas; WPE compila en ambos arch.
- `webkit-wpe-*.wxpkg` instalable con firma minisign válida.
- Auditoría tcpdump: cero egress desde apps Tier 2 (las CSP de cada app
  bloquean fetch externos por defecto).
- QA visual (`make uxqa-diff`) compara baseline por componente sin
  diferencias > 0.5 % entre runs.

## Referencias

- Consolida el ADR Tier 2 previo (n.º 0025 en la numeración antigua; ya no existe como archivo independiente).
- ADRs relacionados:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md) (compositor),
  [ADR-0027](ADR-0027-winx-motion-graphics-language.md) (tokens),
  [ADR-0005](ADR-0005-upstream-sync-policy.md) (sync upstream),
  [ADR-0