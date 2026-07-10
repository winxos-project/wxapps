# apps/ — Tier 2 (Desktop) + Tier 3 (Servicios)

> Componentes de escritorio e IA de WinX OS. Ver
> [03_Desktop_y_Servicios.md](../docs/03_Desktop_y_Servicios.md) y
> [Estructura_WinX_SRC.md](../docs/Estructura_WinX_SRC.md) §4.
>
> **Estado real a 2026-07-07.** TypeScript verificado en
> [VERIFICACION-APPS-2026-06-14.md](VERIFICACION-APPS-2026-06-14.md) (17 apps a
> 0 errores `tsc` + tests `bun` en verde). Builds nativos (C/Rust) en WSL; el
> compositor glass quedó probado (NOTAS-INGENIERIA.md §9.19–9.22). **La mayoría de las apps
> de nativización del catálogo ya tienen implementación funcional `.wxapp`** (UI +
> tools AKI + sidecar donde aplica) — consulta el README de cada app para su estado
> real y qué features quedan pendientes; solo unas pocas carpetas siguen siendo
> scaffolds (p. ej. puentes de hardware físico).

---

## Objetivo: nativización del catálogo

> **Regla de oro: reescribimos la experiencia, no el motor.** Fuente:
> [docs/NATIVIZACION.md](../docs/NATIVIZACION.md) · ADR paraguas
> [ADR-0078](../docs/decisions/ADR-0078-catalog-nativization-strategy.md).

El catálogo propone empaquetar muchas apps upstream como `.wxpkg`. La política del
proyecto es **construir propio mientras sea viable**: recrear la GUI, la
orquestación y la integración con el sistema en la pila nativa WinXOS — `.wxapp`
(React 18 + MUI v6 + TS sobre `winx-jr`) y/o núcleo en **Rust** — pero **nunca**
reescribir motores (navegador, render ofimático, creativos, códecs, cripto,
protocolos de sync/VPN): esos se **envuelven**.

La unidad de decisión es el **componente**, no la app. Cuatro veredictos:

| Veredicto                     | Cuándo                                              | Patrón técnico                                      |
| ----------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| 🟢 **Nativo `.wxapp`**        | UI-céntrica o lógica web-friendly                   | React+MUI+Glass sobre `winx-jr`                     |
| 🦀 **Nativo Rust + `.wxapp`** | Sistema / seguridad / rendimiento                   | Daemon/lib Rust + UI `.wxapp` (patrón firewall-gui) |
| 🔵 **Híbrido / integrar**     | Motor inviable de reescribir, valor en integración  | Upstream + tools MCP + tema + panel companion       |
| ⚪ **Mantener upstream**       | Reescritura inviable y bajo valor de integración    | Empaquetar `.wxpkg` limpio                          |

Toda nativización debe aportar **al menos una** de estas tres palancas:

1. **Integración AKI/MCP** — la app publica sus acciones como tools (`vault.get`,
   `vpn.up`, `sync.status`) para que JarWinX Shell la conduzca. Imposible con el
   binario upstream → diferenciador real.
2. **Quitar copyleft/telemetría del Store** — reescribir como MIT-nativo apps
   GPL/AGPL/propietarias (KeePassXC, WireGuard GUI, Zabbix, Postman…). Alineado
   con [ADR-0004](../docs/decisions/ADR-0004-license-and-osi-only-dependencies.md)/[0003](../docs/decisions/ADR-0003-privacy-by-design.md).
3. **Eliminar Electron** — portar apps web a `winx-jr` + WebView
   ([ADR-0052](../docs/decisions/ADR-0052-webview-backend-wry.md)) ahorra ~150 MB
   de runtime por app y reusa un runtime compartido.

**Patrones habilitadores (P1–P4)** que abaratan toda nativización posterior:
**P1** plantilla "GUI + sidecar Rust" (molde `winx-firewall-gui`, ADR-0039);
**P2** embeber motor web (Monaco, xterm.js, pdf.js) en `winx-jr`, no Electron;
**P3** biblioteca [`@winxos/ui`](SDK/packages/@winxos/ui/) (Glass);
**P4** **MCP-first**: toda app nativa **debe** declarar sus tools AKI en su
`wxapp.toml`.

## Tier 2 — Escritorio (implementado)

> **Toolkit oficial Tier 2**: React 18 + MUI v6 + TypeScript estricto, ejecutado
> por [`winx-jr`](winx-jr/) (runtime Bun) en un host WPE WebKit
> ([ADR-0028](../docs/decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)). El
> terminal también es React + MUI ([ADR-0059](../docs/decisions/ADR-0059-winx-terminal-react-mui.md)).

### Compositor + shell gráfico

| Directorio            | Componente                       | Stack                          | Estado          |
| --------------------- | -------------------------------- | ------------------------------ | --------------- |
| `winxos-compositor/`  | Compositor Wayland (glass)       | C + wlroots 0.21 + SceneFX     | ✅ funcional ¹  |
| `winx-panel/`         | Shell: topbar/dock/papelera/Orb  | React + MUI (GTK4+WebKit host) | ✅ 66 tests     |
| `winx-trash/`         | Papelera (FreeDesktop Trash)     | React + MUI                    | ✅              |
| `winx-launcher/`      | Launcher / menú Inicio           | React + MUI                    | ✅ 9 tests      |
| `winx-welcome/`       | Asistente de primer arranque     | React + MUI                    | ✅ 11 tests     |

¹ build, arranque y render-init verificados; arranque gráfico por software
validado (§9.22), validación en GPU real pendiente.

### Aplicaciones

| Directorio                  | Componente                  | Stack         | Estado          |
| --------------------------- | --------------------------- | ------------- | --------------- |
| `jarwinx-files/`            | Explorador de archivos      | React + MUI   | ✅ 10 tests     |
| `winxos-settings/`          | Configuración del sistema   | React + MUI   | ✅ 10 tests     |
| `winx-taskmgr/`             | Administrador de tareas     | React + MUI   | ✅ (sin tests)  |
| `winx-applets/`             | Applets (clock, vol, net…)  | React + MUI   | ✅ 37 tests     |
| `winx-firewall-gui/`        | GUI nftables (patrón P1)    | React + MUI   | ✅ 7 tests      |
| `winxos-store-gui/`         | Cliente del Store           | React + MUI   | ✅ 12 tests     |
| `winx-imageviewer/`         | Visor de imágenes           | React + MUI   | ✅ implementado |
| `SDK/wxapps/winx-terminal/` | Terminal oficial (ADR-0059) | React + xterm | ✅ implementado |

> El SDK (`SDK/wxapps/`) incluye además `winx-notes`, `winx-clipboard-manager` y
> `winx-quick-launcher` (apps de ejemplo React+MUI, limpias en `tsc`).

## Tier 3 — Servicios e IA (daemons opcionales; nunca bloquean el boot)

| Directorio          | Componente                          | Stack        | Estado            |
| ------------------- | ----------------------------------- | ------------ | ----------------- |
| `intelligence/`     | Agente IA (ReAct, MCP, AIML M1–M8)  | TS (bun)     | ✅ 442 tests      |
| `jarwinx-shell/`    | Orquestador STT/LLM/TTS (ADR-0057)  | TS (bun)     | ✅ 25 tests       |
| `jarwinx-aiml/`     | AIML determinista                   | TS (bun)     | ✅ motor          |
| `jarwinx-flow/`     | Automatización (flows)              | TS (bun)     | ✅ 9 tests        |
| `jarwinx-meet/`     | Federación de reuniones             | TS (bun)     | ⚠️ stub WebRTC    |
| `winxos-store/`     | Backend del Store (`.wxpkg`)        | TS (bun)     | ✅ (sin tests)    |
| `winx-speech/`      | STT + TTS local (whisper + piper)   | C (Make)     | ✅ compila ²      |
| `jarwinx-mesh/`     | Federación Inter-WinX (PQC)         | Rust (cargo) | ✅ compila+test ² |
| `jarwinx-server/`   | Servidor de acceso remoto (Axum)    | Rust (cargo) | ✅ compila ²      |
| `winx-voice-bridge/`| Puente de voz ESP32-S3 (físico)     | Rust (cargo) | 🆕 scaffold ²     |
| `winx-syncd/`       | Config-sync entre hosts (ADR-0070)  | TS (bun)     | 🟡 funcional      |

² nativos compilados/verificados en WSL (`winx-speechd` 2.3 MB; `jarwinx-mesh`
con `cargo test` del handshake X25519+ML-KEM-768 en verde; `jarwinx-server`
Axum). En la ISO se compilan **best-effort** (se omiten con warning si fallan —
Tier 3 nunca bloquea el boot, [ADR-0001](../docs/decisions/ADR-0001-four-tier-separation.md)). Ver NOTAS-INGENIERIA.md §9.20.

## Runtime y nativos de soporte

| Directorio                 | Componente                            | Stack        | Estado            |
| -------------------------- | ------------------------------------- | ------------ | ----------------- |
| `winx-jr/`                 | Runtime JS (Bun) + SDK `@winxos/*`      | Bun / TS     | ✅ ELF prebuilt ³ |
| `xdg-desktop-portal-winx/` | Portal XDG (file chooser, screenshot) | C (CMake)    | 🏗️ build WSL     |
| `winx-runtime/`            | Crates del motor (ADR-0051–0055)      | Rust (cargo) | 🏗️ scaffold WSL  |

³ `out/winx-jr-linux-x64`. El SDK expone `@winxos/{desktop,shell,ui,theme}`.

## Integración en la ISO (rc12, perfil workstation)

- `winxos-compositor` (glass) es la **sesión por defecto**; con render por
  software (Mesa llvmpipe/lavapipe) si no hay GPU, y **Weston `--renderer=pixman`**
  como fallback final ([ADR-0073](../docs/decisions/ADR-0073-software-render-gpu-fallback.md)).
- El launcher y los assets se generan en `toolchain/scripts/iso/55-assets.sh`
  (build modularizado en `iso/00-verify … 90-iso`, NOTAS-INGENIERIA.md §9.21).
- Apps React → `/usr/share/winx/apps/<app>/dist` + wrapper `/usr/bin/<app>` →
  `winx-jr <main.js>`. Servicios Bun Tier 3 → `/usr/lib/winx/<app>.js`. Nativos
  Tier 3 (Rust/C) → best-effort.

---

## 3. Nativización del catálogo — hoja de ruta

> Todas las carpetas de §3 son **scaffolds**: traen `README.md` (propuesta +
> tarea), `wxapp.toml`, `package.json` y `src/main.tsx` (placeholder). Falta
> `icons/`, `tsconfig.json`/`biome.json`, la implementación de `src/` y, en las 🦀,
> el `sidecar/` Rust. Cada app concreta tiene su propio ADR (0079–0084) bajo el
> paraguas [ADR-0078](../docs/decisions/ADR-0078-catalog-nativization-strategy.md).

### 3.0 Estado del catálogo (2026-06-19)

> Tras cerrar los habilitadores, se avanzó **todo el catálogo de nativización**:

- **Contrato P4 en las 29 apps**: cada una tiene `manifest.toml` + `wxapp.toml`
  con `[[app.tools]]` (tools MCP declaradas). Validador: **31 OK · 0 FAIL**.
- **Implementadas (UI + tests)** — 5 quick wins + **Grupo A** (🟢, 14: docview, code,
  color-picker, weather, font-manager, startup-manager, package-gui, ai-dashboard,
  security-audit, mesh-dashboard, wine-manager, calc, paint, regedit) + **Grupo B**
  (🦀 UI + sidecar Rust que envuelve un CLI, 8: cloud-sync, usb-writer, disk-manager,
  backup, shares, containers, metrics, crypt). Todas con modo demo sin sidecar.
- **Solo contrato + plan** (Grupo C, motor pesado/largo plazo): media, cloud, mail,
  recall, classroom, imageviewer.
- **Reutilizables nuevos**: [`@winxos/applet-kit`](SDK/packages/@winxos/applet-kit/)
  (vista genérica lista/acción) + `@winxos/embed` (Monaco/xterm/pdf) usados arriba.
- **Verificado en Cowork**: validador P4 + esbuild (sintaxis TS/TSX) + sanity Rust.
  Pendiente en WSL: `cargo build`, `bun test`, `bun run typecheck` (ver
  [HANDOFF](../docs/HANDOFF-quickwins-2026-06-19.md)).

### 3.1 🔴 Prioridad — Quick wins (v1.1)

> GUI sobre CLI/lib que quitan GPL/propietario con esfuerzo S/M. **Foco actual.**
> Orden sugerido por palanca y esfuerzo. Esfuerzo: XS/S/M/L · valor: ★–★★★.

| # | App | Convierte | Stack | Esf. | Valor | Palanca principal | ADR · Spec |
| - | --- | --- | --- | --- | --- | --- | --- |
| 1 | [`winx-vpn`](winx-vpn/) 🚧 | WireGuard GUI (GPL) | 🦀 Rust+`.wxapp` | **S** | ★★★ | quita GPL + tools `vpn.*` | [0080](../docs/decisions/ADR-0080-winx-vpn-wireguard-gui.md) · [spec](../docs/specs/tier3-winx-vpn.md) |
| 2 | [`winx-vault`](winx-vault/) 🚧 | KeePassXC (GPL) | 🦀 Rust+`.wxapp` | M | ★★★ | quita GPL + privacidad core + `vault.*` | [0079](../docs/decisions/ADR-0079-winx-vault-password-manager.md) · [spec](../docs/specs/tier2-winx-vault.md) |
| 3 | [`winx-api`](winx-api/) 🚧 | Postman (propietario) | 🟢 `.wxapp` | M | ★★★ | quita propietario + sinergia Flow (`http.request`) | [0081](../docs/decisions/ADR-0081-winx-api-rest-client.md) · [spec](../docs/specs/tier2-winx-api.md) |
| 4 | [`winx-git`](winx-git/) 🚧 | GUI Git | 🦀 Rust+`.wxapp` (git2) | M | ★★ | tools `git.*` sobre libgit2 | [0082](../docs/decisions/ADR-0082-winx-git-gui.md) · [spec](../docs/specs/tier2-winx-git.md) |
| 5 | [`winx-sync`](winx-sync/) 🚧 | UI de Syncthing | 🟢 `.wxapp` (REST) | M | ★★ | reskin sobre core probado (no reescribir) | [0083](../docs/decisions/ADR-0083-winx-sync-syncthing-ui.md) · [spec](../docs/specs/tier3-winx-sync.md) |

> ✅ **Quick wins v1.1 implementados (2026-06-19):** las 5 apps tienen UI `.wxapp`
> (`@winxos/ui` + `@winxos/sidecar`), tools MCP publicadas (P4) y tests `bun:test`.
> Sidecars Rust: `winx-vpnd` (wg), `winx-vaultd` (Argon2+AES-GCM, sustituye KeePassXC),
> `winx-gitd` (CLI git); `winx-api`/`winx-sync` son 🟢 (.wxapp: fetch / REST Syncthing).
> Verificado: validador P4 6 OK/0 FAIL, esbuild sin errores de sintaxis. **Pendiente en
> WSL:** `cargo build` de los sidecars, `bun test`/`bun run typecheck`, iconos
> y detalles de spec (QR en vpn, import KDBX en vault, colecciones en api).

**Habilitadores transversales P1–P4 — ✅ cerrados (2026-06-19):**

- **P1** plantilla GUI+sidecar: [`templates/winx-sidecar-template/`](../templates/winx-sidecar-template/)
  (crate Rust JSON-RPC) + [`@winxos/sidecar`](SDK/packages/@winxos/sidecar/) (cliente TS).
- **P2** motores web: [`@winxos/embed`](SDK/packages/@winxos/embed/) — `mountMonaco`/`mountXterm`/`mountPdf`.
- **P3** [`@winxos/ui`](SDK/packages/@winxos/ui/) (Glass) + inputs/empty-state para formularios.
- **P4** MCP-first: doble manifest (`manifest.toml` + `wxapp.toml [[app.tools]]`),
  [spec](../docs/specs/wxapp-manifest.md) + validador
  [`tools/lint/validate_wxapp.py`](../tools/lint/validate_wxapp.py) (gate CI). Los 5
  quick wins ya declaran identidad + tools publicadas (validador: 6 OK / 0 FAIL).
- **Pendiente P1 (utilidades)** — [`winx-cloud-sync`](winx-cloud-sync/) (Rclone),
  [`winx-usb-writer`](winx-usb-writer/) (Etcher),
  [`winx-disk-manager`](winx-disk-manager/) (GParted): UI `.wxapp` + sidecar.

> **Siguiente paso por app** (P4 ya hecho — manifests + tools publicadas): implementar
> `src/` (UI con `@winxos/ui`) y, en las 🦀, el `sidecar/` desde
> [`templates/winx-sidecar-template/`](../templates/winx-sidecar-template/) (envuelve
> `wg`/`keepass`/`git2`/…) + cliente `@winxos/sidecar`, y añadir tests `bun`. Empezar por
> **#1 winx-vpn** (S, quita GPL).

### 3.2 🟡 Medio plazo (v1.x)

| App | Convierte | Stack | Motor que conserva | Spec/ADR |
| --- | --- | --- | --- | --- |
| [`winx-code`](winx-code/) | VSCodium (sin Electron) | 🟢 `.wxapp` + Monaco | Monaco | "WinX AI Dev" |
| [`winx-containers`](winx-containers/) | Podman Desktop | 🦀 Rust+`.wxapp` | runtime podman | — |
| [`winx-media`](winx-media/) | VLC/Jellyfin (ligero) | 🦀 Rust+`.wxapp` | libVLC/códecs | — |
| [`winx-shares`](winx-shares/) | Samba config | 🦀 Rust+`.wxapp` | smbd | — |
| [`winx-metrics`](winx-metrics/) | Zabbix Agent (AGPL) | 🦀 Rust+`.wxapp` | — (quita AGPL) | — |
| [`winx-crypt`](winx-crypt/) | VeraCrypt → LUKS | 🦀 Rust+`.wxapp` | LUKS/cryptsetup | [0024](../docs/decisions/ADR-0024-verified-boot-dm-verity.md) |
| [`winx-cloud`](winx-cloud/) | Nextcloud client | 🦀 Rust+`.wxapp` | servidor Nextcloud | — |
| [`winx-docview`](winx-docview/) | Visor ofimático ligero | 🟢 `.wxapp` (pdf.js) | render LO (avanzado) | — |

### 3.3 🟢 Largo plazo (v2.0 / gran esfuerzo)

| App | Convierte | Stack | Nota |
| --- | --- | --- | --- |
| [`winx-mail`](winx-mail/) | Thunderbird | 🦀 Rust+`.wxapp` | protocolos IMAP/SMTP/CalDAV ([ADR-0068](../docs/decisions/ADR-0068-mail-calendar-tier4-optin.md)) |
| [`winx-recall`](winx-recall/) | screenpipe | 🦀 Rust+`.wxapp` | requiere UI de consentimiento (privacidad) |

### 3.4 De-fork de applets ReactOS ([ADR-0084](../docs/decisions/ADR-0084-reactos-applets-defork.md))

| App | Convierte | Stack | Spec |
| --- | --- | --- | --- |
| [`winx-calc`](winx-calc/) | `calc.exe` | 🟢 `.wxapp` | [tier2-winx-applets](../docs/specs/tier2-winx-applets.md) |
| [`winx-paint`](winx-paint/) | `mspaint.exe` | 🟢 `.wxapp` (Canvas/WebGL) | [tier2-winx-applets](../docs/specs/tier2-winx-applets.md) |
| [`winx-regedit`](winx-regedit/) | `regedit.exe` | 🟢 `.wxapp` (+IA; backend [ADR-0054](../docs/decisions/ADR-0054-registry-emulation-sqlite.md)) | [tier2-winx-applets](../docs/specs/tier2-winx-applets.md) |

### 3.5 Utilidades del sistema

| App | Sustituye | Stack | ADR |
| --- | --- | --- | --- |
| [`winx-package-gui`](winx-package-gui/) | frontend `winxos-pkg` | 🟢 `.wxapp` | [0044](../docs/decisions/ADR-0044-store-and-update-server.md) |
| [`winx-disk-manager`](winx-disk-manager/) | GParted | 🦀 Rust+`.wxapp` | [0014](../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md) |
| [`winx-backup`](winx-backup/) | Timeshift | 🦀 Rust+`.wxapp` | [0014](../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md) |
| [`winx-font-manager`](winx-font-manager/) | — | 🟢 `.wxapp` | [0033](../docs/decisions/ADR-0033-glass-design-system.md) |
| [`winx-startup-manager`](winx-startup-manager/) | msconfig | 🟢 `.wxapp` | — |
| [`winx-cloud-sync`](winx-cloud-sync/) | Rclone (Drive/S3) | 🦀 sidecar+`.wxapp` | — |
| [`winx-usb-writer`](winx-usb-writer/) | Etcher (ISO→USB) | 🦀 sidecar+`.wxapp` | — |

### 3.6 Widgets y dashboards IA (innovación)

| App | Función | ADR |
| --- | --- | --- |
| [`winx-calendar`](winx-calendar/) | Calendario + recordatorios (JarWinX Flow) | [0036](../docs/decisions/ADR-0036-jarwinx-flow-nocode-engine.md) |
| [`winx-weather`](winx-weather/) | Meteorología offline + online opcional | — |
| [`winx-color-picker`](winx-color-picker/) | Selector de color ⚠️ redundante con JarWinX Tweaks | — |
| [`winx-ai-dashboard`](winx-ai-dashboard/) | Modelos Ollama, NPU/GPU/VRAM | [0015](../docs/decisions/ADR-0015-npu-gpu-inference-backends.md)/[0040](../docs/decisions/ADR-0040-ai-model-autoselection-by-hardware.md) |
| [`winx-security-audit`](winx-security-audit/) | Auditoría local (permisos/servicios/firewall/AKI) | [0016](../docs/decisions/ADR-0016-aki-hardened-isolation.md) |
| [`winx-mesh-dashboard`](winx-mesh-dashboard/) | Red P2P JarWinX Mesh (peers, PQC) | [0038](../docs/decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md)/[0041](../docs/decisions/ADR-0041-mesh-postquantum-mlkem.md) |
| [`winx-wine-manager`](winx-wine-manager/) | Prefijos Wine/DXVK/VKD3D | [0022](../docs/decisions/ADR-0022-wine11-arm64ec-hangover.md)/[0013](../docs/decisions/ADR-0013-ntsync-nt-synchronization.md) |
| [`winx-classroom`](winx-classroom/) | Modo educativo del SO (JarWinX) | — |

### 3.7 Guardarraíles — qué NO reescribir (mantener upstream)

Reescribir estos motores es inviable y/o un riesgo de seguridad; se **empaquetan**
y, donde aporte, se integran vía MCP/tema:

- **Motor de navegador** → Firefox ESR (Gecko). · **Render ofimático** → LibreOffice.
- **Motores creativos** → GIMP, Krita, Inkscape, Blender, Kdenlive, Darktable.
- **Códecs / captura** → VLC/libVLC, OBS; motor de disección de Wireshark.
- **Primitivas criptográficas** → crates auditadas (RustCrypto), nunca cripto a mano.
- **Protocolos de sync/VPN** → core de Syncthing y kernel WireGuard.
- **Runtime de inferencia** → ollama / llama.cpp / whisper.cpp / Piper.
- **Servidores self-host** → Nextcloud, Jellyfin, Grafana/Prometheus, Samba
  (nativizar el *cliente*, no el servidor).

---

## 4. Pendientes (no son apps `.wxapp` independientes)

- **`winx-screenshot`**: mejora de `winx-snipping` (OCR vía AKI), no app nueva →
  tarea sobre el applet existente.
- **`winx-flow-templates`**: librería de flujos `.lflow`/`.jxf` para JarWinX Flow
  (contenido, no `.wxapp`); vive dentro de `jarwinx-flow`
  ([ADR-0036](../docs/decisions/ADR-0036-jarwinx-flow-nocode-engine.md)).

---

## 5. Cómo continuar una app

```sh
cd apps/<app>
bun install            # tras añadir package.json
bun run dev            # hot-reload en winx-jr
```

1. Implementar `src/` (componentes/hooks) según el README de la app.
2. Apps 🦀: implementar `sidecar/` (Rust) y exponer sus tools en el AKI.
3. Declarar toda tool AKI en `wxapp.toml` (**P4 — MCP-first, obligatorio**).
4. Tests en `src/tests/` (`bun test`), lint `biome`, `tsc --noEmit`.
5. Registrar/actualizar en [docs/10_Catalogo_Servicios.md](../docs/10_Catalogo_Servicios.md).

## Convenciones

- **Tier 2** con UI React+MUI depende de `winx-jr` (runtime JS) y `webkit-wpe`
  (WebView), empaquetados como `.wxpkg` de Tier 1 ([ADR-0035](../docs/decisions/ADR-0035-bun-as-winx-jr-runtime.md)).
  El núcleo Tier 2 NO depende de Ollama / Speech.
- **Tier 3** NO bloquea el arranque del sistema (ADR-0001).
- Cada componente lleva su `README.md`, `package.json` (React+MUI), `Cargo.toml`
  (Rust) o `Makefile`/`CMakeLists.txt` (C/C++).
- Tests en `<componente>/tests/` (`bun test`; `cargo test` para Rust). Type-check:
  `bun run typecheck` (los `paths @winxos/*` son portables, funcionan sin symlinks).

---

*Hoja de ruta de nativización · ADR-0078 + [docs/NATIVIZACION.md](../docs/NATIVIZACION.md) · junio 2026.*
