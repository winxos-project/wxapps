# Spec — Tier 2: Desktop WinX

> **Estado**: borrador v0.1 · **revisión de coherencia 2026-06-24 (rc12)** — ver banner ⬇
> **Tier**: 2
> **Owner**: maintainers desktop
> **Cobertura**: compositor (`winxos-compositor`), `winxos-settings`, `jarwinx-files`, `winx-terminal`, panel del escritorio (`winx-panel`: topbar/dock/tray/notificaciones/Spotlight).
> **Documento arquitectónico de referencia**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) (Tier 2 + Tier 3).

---

> **⚠️ Estado real (2026-06-24, rc12) — divergencias con esta spec v0.1:**
> - **wlroots 0.20.x + SceneFX 0.5** (no 0.18), renderer GLES2/Vulkan; el compositor `winxos-compositor` está en **C** (no C++20).
> - **Weston** es el **compositor de fallback** del live ISO (sin GPU / VM) — el glass cae a Weston; no está en esta spec. Render por software (llvmpipe/lavapipe) como red de seguridad.
> - **Naming canónico**: terminal = **`winx-terminal`** (ADR-0059, retira `foot`/`jarwinx-console`); explorador = `jarwinx-files` (binario `lumex-files`); barra = **`winx-panel`** (consolida shell-bar/tray/notifications).
> - El panel WinX hospeda topbar/dock/Spotlight/NotificationCenter; requiere `wlr-layer-shell` (Weston no lo implementa → sólo barra si cae a Weston).

## 0. Notas generales

- Tier 2 es **GUI esencial** pero NO asume servicios JarWinX/IA (Tier 3). Boot debe completarse sin Tier 3.
- Wayland-first; Xwayland solo para compat de apps Win32 que lo necesiten transitoriamente.
- Multi-arch obligatorio.
- Toolkit base de apps Tier 2/3: **React 18 + MUI v6 + TypeScript** (strict) ejecutadas por **`winx-jr`** (fork de Bun) sobre **WebView WPE/WebKit** en sesión Wayland nativa. Ver [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0029](../decisions/ADR-0029-winx-panel-react-mui.md), [ADR-0030](../decisions/ADR-0030-jarwinx-files-react-mui.md). Política UX obligatoria: ventana siempre, controles min/max/cerrar siempre visibles, menú contextual y tooltips on-hover universales.

---

## 1. `winxos-compositor`

### 1.1 Identidad

- Lenguaje: **C**.
- Base: greenfield propio sobre **wlroots 0.20.x + SceneFX 0.5** como librería (sin fork).
- Licencia: MIT (propio) + wlroots license.
- Posición: proceso usuario por sesión, lanzado por `winx-session` (helper Tier 2).

### 1.2 Responsabilidades

- Compositor Wayland (display server).
- Soporte hardware acceleration (Mesa, DRM/KMS).
- Multi-monitor, HiDPI, fractional scaling.
- Xwayland embebido para apps X11/Win32 legacy.
- **No**: shell de aplicaciones (eso es `winx-panel` + `jarwinx-files`).

### 1.3 Interfaces

| Interfaz | ABI |
|---|---|
| Wayland protocol (core + xdg-shell + layer-shell) | estable upstream |
| `/run/winx/wayland-<n>` socket | estable v1 |
| D-Bus session `org.winx.Compositor` (control monitores, screenshot) | estable v1 |

### 1.4 Dependencias

- Runtime: `winx-libc`, mesa, libdrm, libinput, `winx-jr` + WPE WebKit (clientes Tier 2/3); `xwayland` opcional.
- Build: `winx-devkit-userspace` + headers wayland/wlroots.

### 1.5 Configuración

- `~/.config/winx/compositor.toml` (monitores, scaling, atajos).
- `/etc/winx/compositor.toml` (defaults sistema).

### 1.6 Privacidad y seguridad

- Sin red.
- Screenshot/screencast bajo permiso explícito (portal xdg).
- Sin telemetría.

### 1.7 Empaquetado

- `.wxpkg`: `winxos-compositor`.
- Reproducible: sí.
- Multi-arch.

### 1.8 Tests

- Smoke: arranca, muestra cursor, abre app React+MUI hello-world vía `winx-jr`.
- Multi-monitor (QEMU virgl).
- Screenshot regression (perceptualdiff vs golden).

### 1.9 Métricas

| Métrica | v1.0 |
|---|---|
| Frame budget 60 Hz | <16 ms p99 |
| RAM resident compositor + 1 ventana | <120 MB |
| Latencia input (kbd → app) | <20 ms |

### 1.10 Gaps

- HDR pipeline → v1.x.
- VRR (variable refresh rate) → v1.x.

### 1.11 Referencias

- [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §2.

---

## 2. `winxos-settings`

### 2.1 Identidad

- Lenguaje: React 18 + MUI v6 + TypeScript (strict) sobre `winx-jr` + WebView WPE.
- Base: propio.
- Licencia: MIT.

### 2.2 Responsabilidades

- UI central para configurar: red, audio, display, idioma, teclado, usuarios, firewall (consume GUI Tier 3 si presente), updates (delega a `winxos-update`), apariencia.
- **Modular**: cada panel es un módulo React perezoso (`React.lazy` + dynamic import) declarado en `src/sections.tsx`.
- **No** maneja config de apps de terceros (cada app la suya).

### 2.3 Interfaces

- CLI `winxos-settings --panel <name>` para abrir directo.
- D-Bus `org.winx.Settings` (cambios programáticos).
- Plugins via interfaz `IWinXSettingsPanel` (Qt plugin spec).

### 2.4 Dependencias

- Runtime: `winx-jr` + WPE WebKit, `winxos-compositor`.
- Build: `winx-devkit-userspace` + `bun` (winx-jr) + `biome` + `tsc`.

### 2.5 Configuración

- `/etc/winx/settings/*.toml` por panel.
- Cambios escritos a `\Registry\Machine\Software\WinX\*` o config files según panel.

### 2.6 Privacidad

- Sin red propio.
- Panel "Updates" puede gatillar `winxos-update check` (solicitud explícita usuario).
- Sin telemetría.

### 2.7 Empaquetado

- `.wxpkg`: `winxos-settings` (core) + paquetes `winx-settings-panel-*` modulares.

### 2.8 Tests

- Smoke: abrir cada panel, leer/escribir un valor.
- Permisos: panel "Users" requiere autenticación (polkit-like).

### 2.9 Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo startup | <800 ms |
| Cobertura paneles core | 100% (8 paneles v1.0) |

### 2.10 Gaps

- Panel "JarWinX AI" solo aparece si Tier 3 instalado (gate condicional).
- Locale `es_ES` + `en_US` mínimo v1.0.

---

## 3. `jarwinx-files` (anteriormente `winx-explorer`)

### 3.1 Identidad

- Lenguaje: TypeScript (React 18 + MUI v6, strict) sobre `winx-jr` + WebView WPE, con host nativo Rust (`@winxos/fs`). Ver [ADR-0030](../decisions/ADR-0030-jarwinx-files-react-mui.md).
- Base: greenfield propio.
- Licencia: MIT.

### 3.2 Responsabilidades

- File manager: navegación NT (`C:\`, `D:\`) + POSIX (`/home/user`) transparente vía ntdll path mapping.
- Operaciones: copiar/mover/borrar/renombrar (vía syscalls NT).
- Previews (imágenes, PDF).
- Compresión `.zip`, `.tar.zst`, `.wxpkg`.
- Soporte `winxos-pkg` para click-instalar `.wxpkg`.

### 3.3 Interfaces

- CLI `jarwinx-files <path>`.
- D-Bus `org.winx.Files` (abrir, refrescar).
- Plugins de preview vistos como componentes React registrados vía `@winxos/files-sdk`.

### 3.4 Dependencias

- Runtime: `winx-jr` + WPE WebKit, host nativo `@winxos/fs` (Rust), `winxos-pkg` (para acciones `.wxpkg`).
- Build: `winx-devkit-userspace` + `bun` (winx-jr) + `cargo` (host).

### 3.5 Configuración

- `~/.config/winx/files.toml`.

### 3.6 Privacidad

- Sin red.
- Sin telemetría.
- Sin "recently opened" en cloud (todo local).

### 3.7 Empaquetado

- `.wxpkg`: `jarwinx-files`.

### 3.8 Tests

- Operaciones FS NT y POSIX mixtas.
- Copiar 10k archivos sin leaks.
- Click sobre `.wxpkg` lanza `winxos-pkg install`.

### 3.9 Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo abrir directorio con 10k entradas | <500 ms |
| RAM resident | <80 MB |

---

## 4. `winx-terminal` (terminal oficial, ADR-0059)

### 4.1 Identidad

- Lenguaje: **React 18 + MUI v6 + xterm.js v5** (TypeScript, strict) sobre `winx-jr`.
- Base: greenfield propio + **xterm.js** (MIT). [ADR-0059](../decisions/ADR-0059-winx-terminal-react-mui.md) **retira el fork de `foot`** (antes `jarwinx-console`): xterm.js da emulación `xterm-256color` completa y unifica theming/empaquetado con el resto del escritorio.
- Licencia: MIT.

### 4.2 Responsabilidades

- Emulador terminal GPU-acelerado.
- Tabs, splits, perfiles.
- Shell por defecto: `winx-cmd` (Tier 1).
- Soporte bash/zsh/fish si instalados como addons Tier 4.

### 4.3 Interfaces

- CLI `winx-terminal [-e cmd]`.
- Esquema URL `winx-terminal://`.

### 4.4 Dependencias

- Runtime: `winx-jr` + WebView, `/aki` (PTY vía process.write/resize), `winxos-compositor`.
- Build: `winx-devkit-apps` (bun + esbuild).

### 4.5 Configuración

- `~/.config/winx/terminal.toml` (fuente, tema, perfiles).

### 4.6 Privacidad

- Sin red.
- Historial local.

### 4.7 Empaquetado

- `.wxpkg`: `winx-terminal`.

### 4.8 Tests

- Smoke: abrir, ejecutar `dir`, salir.
- Render correcto secuencias ANSI complejas (vttest).

### 4.9 Métricas

| Métrica | v1.0 |
|---|---|
| Startup | <100 ms |
| Throughput render | >60 fps con `cat` de archivo grande |

---

## 5. Panel del escritorio — `winx-panel`

> **Consolidado en `winx-panel`** (top bar + dock + tray + notificaciones + Spotlight),
> [ADR-0029](../decisions/ADR-0029-winx-panel-react-mui.md)/[ADR-0061](../decisions/ADR-0061-winx-shell-experience.md).
> Los nombres antiguos `winx-shell-bar`/`winx-tray`/`winx-notifications` quedan **retirados**.

### 5.1 Identidad

- Lenguaje: TypeScript (React 18 + MUI v6, strict) sobre `winx-jr` + WebView WPE; hosts nativos Rust con layer-shell wrappers cuando se requiera. Ver [ADR-0029](../decisions/ADR-0029-winx-panel-react-mui.md).
- Base: propio.
- Licencia: MIT.

### 5.2 Responsabilidades

| Módulo de `winx-panel` | Función |
|---|---|
| top bar | Barra superior macOS-like + menús de la app activa + reloj |
| dock | Dock de apps/favoritos + indicadores |
| tray | System tray (StatusNotifierItem) |
| notificaciones | Servicio `org.freedesktop.Notifications` + UI toasts (mako/glass) |
| Spotlight | Búsqueda de apps/archivos/acciones (ADR-0061) |

### 5.3 Interfaces

- D-Bus `org.freedesktop.Notifications` (estándar).
- D-Bus `org.kde.StatusNotifierWatcher` (tray).
- Plugins barra: `.so` en `/usr/winx/lib/winx-panel/`.

### 5.4 Dependencias

- Runtime: `winx-jr` + WPE WebKit, `winxos-compositor` (layer-shell).
- Build: `winx-devkit-userspace`.

### 5.5 Privacidad

- Sin red.
- Notificaciones locales; sin push remoto (Tier 3 JarWinX puede enviar locales).

### 5.6 Empaquetado

- `.wxpkg`: `winx-panel` (consolida top bar + dock + tray + notificaciones + Spotlight).

### 5.7 Tests

- Smoke: barra aparece, reloj actualiza, app aparece en tray, notificación toast visible.

### 5.8 Métricas

| Métrica | v1.0 |
|---|---|
| RAM resident shell completa | <60 MB |
| Latencia abrir menú inicio | <100 ms |

---

## 6. Cross-cutting Tier 2

### 6.1 Toolkit obligatorio

**React 18 + MUI v6 + TypeScript** (strict) sobre **`winx-jr`** (fork de Bun) + **WebView WPE/WebKit** en sesión Wayland. Apps Tier 2 distribuyen su build estática `dist/`; el runtime `winx-jr` se enlaza dinámicamente y JavaScriptCore va en un `.wxpkg` separado (LGPL link dinámico). Componentes nativos privilegiados se exponen como hosts Rust mediante el contrato `@winxos/*`.

### 6.2 No depender de Tier 3

Boot a desktop **debe** completarse sin JarWinX Shell, Speech, JS Runtime extra, etc. Si Tier 3 instalado, integraciones aparecen condicionalmente (panel "JarWinX AI" en `winxos-settings`, dictado en `winx-terminal`).

### 6.3 i18n

`es_ES` + `en_US` mínimo v1.0 (catálogos `.qm` por app).

### 6.4 Theming

Tema oscuro y claro WinX por defecto. Sin "personalizaciones cloud".

### 6.5 §8.3 — bloqueado

- Cualquier cambio que añada dependencia de red por defecto.
- Endpoints externos.

---

## 7. Métricas globales Tier 2

| Métrica | v0.5 | v1.0 |
|---|---|---|
| Boot a desktop completo (SSD NVMe) | <12 s | <8 s |
| RAM idle Tier 0+1+2 | <500 MB | <400 MB |
| Apps Tier 2 funcionales | 5 core | 5 core estables |

---

## 8. Gaps spec

| # | Acción | Trigger |
|---|---|---|
| T2.1 | Integración de xterm.js v5 en `winx-terminal` (retira fork foot, ADR-0059) | v0.5 |
| T2.2 | Layout final shell-bar (mockups) | v0.5 |
| T2.3 | Plugin spec settings panels (IWinXSettingsPanel) | v0.5 |
| T2.4 | Soporte Wayland portals (xdg-desktop-portal) | v1.0 |
| T2.5 | Spec accesibilidad (AT-SPI) | v1.0 |

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Relacionados**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md), [tier1-system-base.md](tier1-system-base.md), [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md)
