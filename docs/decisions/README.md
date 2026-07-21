# Architecture Decision Records (ADRs) — WinX OS

Este directorio es el **eje rector y la fuente de verdad** del proyecto WinX OS. Cada decisión arquitectónica relevante (estructural, de privacidad, de licencias, de tecnología base, de marca, de protocolos) se documenta como un **ADR** independiente y vinculante.

Los ADR se complementan con los documentos técnicos `docs/*.md` y la guía operativa [`.github/PROJECT-GUIDELINES.md`](../../.github/PROJECT-GUIDELINES.md). En caso de conflicto entre un documento técnico y un ADR aceptado, **prevalece el ADR**.

La numeración está **agrupada por Tier / aplicación** (ver secciones) y es correlativa de `0001` a `0102`, sin huecos ni números repetidos. Dentro de cada grupo el orden es cronológico. Los ADR `0056`–`0058` se añadieron tras la reorganización de junio 2026 y se anexan al final del grupo de Tier correspondiente; [`0071`](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (2026-06-17) cierra el grupo Tier 0 reevaluando el *placement* del broker AKI. Los ADR `0072`–`0084` (2026-06-18) son los anexos de coherencia y la **nativización del catálogo** (paraguas [`0078`](ADR-0078-catalog-nativization-strategy.md) + apps `0079`–`0084`), renumerados desde una colisión provisional 0057–0066. [`0085`](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) (2026-06-19) extiende el JarWinX Mesh con satélites de voz (ESP32-S3-JarWinX): enrutado por cercanía y política de audio.

---

## Índice por Tier / aplicación

### Transversal — reglas fundacionales del proyecto

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0001](ADR-0001-four-tier-separation.md)                | aceptado  | 2026-05-18 | Modelo estricto de 4 tiers (regla de oro)                                |
| [0002](ADR-0002-multi-architecture.md)                  | aceptado  | 2026-05-18 | Multi-arquitectura x86-64 + aarch64 desde el día uno                     |
| [0003](ADR-0003-privacy-by-design.md)                   | aceptado  | 2026-05-18 | Privacidad por diseño — cero telemetría, deny-all, IA 100% local         |
| [0004](ADR-0004-license-and-osi-only-dependencies.md)   | aceptado  | 2026-05-18 | Licencia MIT + dependencias solo OSI-approved                            |
| [0005](ADR-0005-upstream-sync-policy.md)                | aceptado  | 2026-05-20 | Upstream Sync Policy y mantenimiento de forks OSS                        |
| [0006](ADR-0006-winx-self-hosting.md)                   | aceptado  | 2026-05-25 | WinX como host de desarrollo (self-hosting)                              |
| [0007](ADR-0007-rebranding-winxos-jarwinx.md)           | aceptado  | 2026-05-26 | Rebranding a "WinX OS" y "JarWinX" + dominios públicos (consolida naming + identidad IA/wake word) |
| [0008](ADR-0008-abi-freeze-v1-rf3.md)                   | aceptado  | 2026-06-01 | Política de ABI Freeze v1.0 (RF3) — `syscalls.def` + catálogo AKI congelados |

### Tier 0 — Kernel y AKI

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0009](ADR-0009-linux-base-and-winx-nt.md)              | aceptado  | 2026-05-18 | Linux LTS como base + subsistema NT propio (WinX-NT) (consolida el rebase a 6.18 LTS) |
| [0010](ADR-0010-aki-mcp-broker-tier0.md)                | aceptado  | 2026-05-18 | AKI / MCP Broker en Tier 0, módulo cargable, UNIX-socket only            |
| [0011](ADR-0011-filesystem-virtual-namespace.md)        | aceptado  | 2026-05-21 | Layout del sistema de ficheros y namespace virtual WinX                  |
| [0012](ADR-0012-tier0-artifact-cache.md)                | aceptado  | 2026-05-25 | Caché de artefactos Tier 0 y reutilización en builds de ISO              |
| [0013](ADR-0013-ntsync-nt-synchronization.md)           | aceptado  | 2026-06-02 | NTSYNC (`/dev/ntsync`) para sincronización NT acelerada por kernel       |
| [0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md)      | aceptado  | 2026-06-02 | Rootfs btrfs con subvolumes A/B — updates atómicos + rollback           |
| [0015](ADR-0015-npu-gpu-inference-backends.md)          | aceptado  | 2026-06-02 | Backends de inferencia Vulkan + NPU; selección por HW en AKI             |
| [0016](ADR-0016-aki-hardened-isolation.md)              | aceptado  | 2026-06-02 | Aislamiento reforzado del AKI (seccomp/namespaces + log encadenado)      |
| [0017](ADR-0017-aki-clipboard-tools.md)                 | aceptado  | 2026-06-02 | Grupo de tools MCP `clipboard.*` en AKI (Tier 2 obligatorio)            |
| [0060](ADR-0060-aki-process-write-resize.md)            | aceptado  | 2026-06-11 | Catálogo AKI v1.1 — tools `process.write` + `process.resize` (PTY)       |
| [0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)| aceptado  | 2026-06-17 | AKI broker → daemon userspace `winx-akid`; Ring 0 solo latencia real (enmienda placement de [0010](ADR-0010-aki-mcp-broker-tier0.md)) |
| [0086](ADR-0086-winx-nt-executive-architecture.md)      | aceptado  | 2026-06-19 | Arquitectura interna del ejecutivo WinX-NT (Ob/Mm/Ke/Ps/Io/Se/Ex/Cm + dispatcher + cargador PE) |
| [0089](ADR-0089-aki-mcp-federation-broker.md)           | aceptado  | 2026-06-25 | AKI MCP Federation — broker de servidores MCP externos en `winx-akid` (Hub `winx-mcp`) |
| [0090](ADR-0090-menu-bar-global-y-menu-ventana.md)      | aceptado  | 2026-06-26 | Barra de menús global (topbar, estilo macOS) + menú de ventana (icono de título); protocolo app↔panel vía compositor |
| [0091](ADR-0091_CryptoPolicy_WinXOS.md)                | aceptado  | 2026-06-26 | Política de criptografía y comunicaciones PQC (crypto-agility; VeraCrypt/Signal/SimpleX); §8.3 |
| [0092](ADR-0092-jarwinx-memoria-rag-aprendizaje-autonomo.md) | **anulado** (→ [0057](ADR-0057-intelligence-jarwinx-shell-relation.md)) | 2026-06-28 | ~~JarWinX: memoria local + RAG del sistema + aprendizaje autónomo~~ — **consolidado en ADR-0057** (servicio JarWinX unificado: cerebro `jarwinx-core` + caras). Número retirado (lápida). |
| [0093](ADR-0093-hal-hardware-abstraction-layer.md)      | aceptado  | 2026-06-27 | HAL — capa de abstracción de hardware multi-arch (LAPIC/GIC MMIO, IDT/IRQ, MMU, timer); §8.3 Ring 0 |
| [0094](ADR-0094-boot-chain-grub-initramfs-pivot.md)     | aceptado  | 2026-06-27 | Cadena de arranque: bootloader → initramfs → pivot-root (grub/systemd-boot, rescate, LUKS, dm-verity) |
| [0095](ADR-0095-lsass-local-security-authority.md)      | aceptado  | 2026-06-27 | lsass — Autoridad de Seguridad Local (SID/SAM/auth + sesiones LUID + política de bloqueo) |
| [0096](ADR-0096-services-service-control-manager.md)    | aceptado  | 2026-06-27 | services — Service Control Manager (grafo de deps, clases de arranque, backend de `svc.*`) |
| [0097](ADR-0097-winx-cmd-command-processor.md)          | aceptado  | 2026-06-27 | winx-cmd — procesador de comandos clean-room (cmd.exe) + builtin `/?ai` cliente AKI |
| [0098](ADR-0098-xdg-desktop-portal-winx.md)             | aceptado  | 2026-06-27 | Portal XDG de WinX (FileChooser impl.; Screenshot/Settings/Print pendientes; frontera de confianza D-Bus) |
| [0099](ADR-0099-winx-speech-daemon.md)                  | aceptado  | 2026-06-27 | WinX Speech daemon — STT/TTS local (whisper.cpp+Piper, IPC jarwinx-shell, SAPI compat) |
| [0100](ADR-0100-edge-companion-device-protocol.md)      | aceptado  | 2026-06-29 | Protocolo `wxsat/1` de dispositivos companion de borde (satélites JarWinX ESP32-S3): identidad Ed25519, emparejamiento OOB, handshake PQC del mesh, capacidades AKI `sat.<id>.*`, OTA firmado A/B; §8.3 |
| [0101](ADR-0101-win32-compat-differentiation-layer.md) | aceptado (§8.3) | 2026-06-30 | Win32-Compat — capa de diferenciación (D1 Glass · D2 puente IA UIA/MSAA `uia.*`/`app.control.*` · D3 cripto-FS · D4 sandbox K0/K1/K2); substrato Wine 11 importado; +9 componentes +8 tools AKI v1.5. Análisis en `../Win32-Compat/` |
| [0102](ADR-0102-web-browser-engine.md)                 | aceptado  | 2026-07-10 | WinX-Browser — motor Chromium/CEF compartido (`winxos-web-engine` Tier 1 evergreen) + shell Glass Tier 2 + puente IA D2 `browser.*` vía AKI (Tier 3); storage LEP/ZPM, TLS PQC X25519MLKEM768 |

### Anexos de coherencia (aceptados, 2026-06-18)

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0072](ADR-0072-cfi-rust-kernel-toolchain.md)           | aceptado  | 2026-06-18 | CFI ⊥ Rust-for-Linux + toolchain del kernel AKI (rustc 1.85, §8.3)       |
| [0073](ADR-0073-software-render-gpu-fallback.md)        | aceptado  | 2026-06-18 | Render por software y cadena de fallback del arranque gráfico            |
| [0074](ADR-0074-firmware-nonfree-iso-exception.md)      | aceptado  | 2026-06-18 | Firmware no-libre en la ISO — excepción acotada a ADR-0004 (§8.3)        |

### Nativización del catálogo + propuestas JarWinX/AKI (aceptados, 2026-06-18)

> ADRs añadidos el 2026-06-18 (blanket §8.3 de sesión), renumerados desde una
> colisión provisional 0057–0066 a 0075–0084. [0078](ADR-0078-catalog-nativization-strategy.md)
> es el ADR paraguas (estrategia, [docs/NATIVIZACION.md](../NATIVIZACION.md)); 0079–0084
> son las apps nativas concretas. 0075–0077 formalizan propuestas de JarWinX/AKI.

| #                                                          | Estado    | Fecha      | Título                                                                   |
| ---------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0075](ADR-0075-jarwinx-shell-multimode-mcp-marketplace.md)| aceptado  | 2026-06-18 | JarWinX Shell multi-modo (Architect/Coder/Debugger) + MCP Marketplace    |
| [0076](ADR-0076-aki-hooks-system.md)                       | aceptado  | 2026-06-18 | AKI Hooks System (pre/post tool execution)                               |
| [0077](ADR-0077-jarwinx-shell-persistent-memory.md)        | aceptado  | 2026-06-18 | Memoria persistente local para JarWinX Shell (SQLite cifrado)            |
| [0078](ADR-0078-catalog-nativization-strategy.md)          | aceptado  | 2026-06-18 | Estrategia de nativización del catálogo (apps propias winx-jr / Rust)    |
| [0079](ADR-0079-winx-vault-password-manager.md)            | aceptado  | 2026-06-18 | `winx-vault` — gestor de contraseñas nativo (convierte KeePassXC)        |
| [0080](ADR-0080-winx-vpn-wireguard-gui.md)                 | aceptado  | 2026-06-18 | `winx-vpn` — GUI nativa de WireGuard (sidecar Rust)                      |
| [0081](ADR-0081-winx-api-rest-client.md)                   | aceptado  | 2026-06-18 | `winx-api` — cliente HTTP/REST nativo (convierte Postman)                |
| [0082](ADR-0082-winx-git-gui.md)                           | aceptado  | 2026-06-18 | `winx-git` — GUI Git nativa sobre libgit2                                |
| [0083](ADR-0083-winx-sync-syncthing-ui.md)                 | aceptado  | 2026-06-18 | `winx-sync` — UI nativa de Syncthing (REST API)                          |
| [0084](ADR-0084-reactos-applets-defork.md)                 | aceptado  | 2026-06-18 | Applets de usuario nativos `.wxapp` (de-fork de ReactOS)                 |

### Tier 1 — Sistema base

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0018](ADR-0018-winx-splash-matrix-ui.md)               | aceptado  | 2026-05-20 | `winx-splash` — pantalla "Matrix" en userspace temprano                  |
| [0019](ADR-0019-ntdll-fork-strategy.md)                 | aceptado  | 2026-05-20 | Estrategia de fork de `ntdll` desde Wine (fork-and-graft)                |
| [0020](ADR-0020-win32-dlls-fork-strategy.md)            | aceptado  | 2026-05-20 | Estrategia de fork de DLLs Win32 (kernel32, user32, gdi32, …) desde Wine |
| [0021](ADR-0021-libc-glibc-vs-musl.md)                  | aceptado  | 2026-05-22 | Elección de libc — glibc por defecto, musl para `winx-rescue`            |
| [0022](ADR-0022-wine11-arm64ec-hangover.md)             | aceptado  | 2026-06-02 | Win32-on-ARM64 sobre Wine 11 (ARM64EC) + Hangover; fex-emu deprecado     |
| [0023](ADR-0023-parallel-boot-instrumentation.md)       | aceptado  | 2026-06-02 | Arranque paralelo + instrumentación de boot en winxos-init               |
| [0024](ADR-0024-verified-boot-dm-verity.md)             | aceptado  | 2026-06-02 | Verified/measured boot multi-arch + dm-verity rootfs RO                  |
| [0025](ADR-0025-memory-hardening-cfi-mte.md)            | aceptado  | 2026-06-02 | Endurecimiento de memoria — CFI + stack-clash + MTE (ARM64)              |
| [0056](ADR-0056-uxtheme-tier1.md)                       | aceptado  | 2026-06-05 | `uxtheme.dll` fijada como Tier 1 (no Tier 2)                             |
| [0087](ADR-0087-csrss-win32-environment-subsystem.md)   | aceptado  | 2026-06-19 | csrss — subsistema de entorno Win32 (consolas + winsrv + LPC socket Unix) |
| [0088](ADR-0088-audio-subsystem-pipewire-bridge.md)     | aceptado  | 2026-06-19 | Subsistema de audio — núcleo `winx-audio` + Audiosrv sobre puente PipeWire |

### Tier 2 — Escritorio

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0026](ADR-0026-tier2-compositor-wlroots-greenfield.md) | aceptado  | 2026-05-21 | Compositor Tier 2 — wlroots greenfield (`winxos-compositor`)             |
| [0027](ADR-0027-winx-motion-graphics-language.md)       | aceptado  | 2026-05-21 | WinX Motion — línea gráfica, tokens, blur, shadows y animaciones         |
| [0028](ADR-0028-tier2-ui-toolkit-react-mui.md)          | aceptado  | 2026-05-26 | Tier 2 UI toolkit — React + MUI sobre winx-jr + WebView (consolida componentes Settings/Explorer/Terminal/Applets) |
| [0029](ADR-0029-winx-panel-react-mui.md)                | aceptado  | 2026-05-26 | winx-panel — panel del escritorio en React + MUI                         |
| [0030](ADR-0030-jarwinx-files-react-mui.md)             | aceptado  | 2026-05-26 | jarwinx-files — explorador de archivos en React + MUI                    |
| [0031](ADR-0031-compositor-direct-scanout-vrr.md)       | aceptado  | 2026-06-02 | Compositor — direct scanout + VRR + explicit sync                        |
| [0032](ADR-0032-jarwinx-orb-desktop.md)                 | aceptado  | 2026-06-03 | JarWinX IA Orb como elemento permanente del escritorio                   |
| [0033](ADR-0033-glass-design-system.md)                 | aceptado  | 2026-06-03 | Glass Design System unificado — estética macos-web para el shell         |
| [0059](ADR-0059-winx-terminal-react-mui.md)             | aceptado  | 2026-06-11 | `winx-terminal` — terminal oficial React + MUI + xterm.js (retira fork `foot`) |

### Tier 3 — Servicios y aplicaciones IA (JarWinX)

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0034](ADR-0034-jarwinx-meet.md)                        | aceptado  | 2026-05-18 | JarWinX Meet — meeting assistant local (clean-room de Raven)             |
| [0035](ADR-0035-bun-as-winx-jr-runtime.md)              | aceptado  | 2026-05-18 | Bun como `winx-jr` + JavaScriptCore LGPL dinámico                        |
| [0036](ADR-0036-jarwinx-flow-nocode-engine.md)          | aceptado  | 2026-05-20 | JarWinX Flow — motor de automatización No-Code nativo                    |
| [0037](ADR-0037-jarwinx-server-remote-browser-access.md)| aceptado  | 2026-05-20 | JarWinX Server — acceso remoto vía navegador a apps `.wxapp` y AKI       |
| [0038](ADR-0038-jarwinx-mesh-p2p-mdns.md)               | aceptado  | 2026-05-21 | JarWinX Mesh — arquitectura P2P intra-LAN (mdns-sd)                      |
| [0039](ADR-0039-firewall-gui-react-mui.md)              | aceptado  | 2026-05-31 | winx-firewall-gui — migración Qt6 → React + MUI; nftables vía SDK        |
| [0040](ADR-0040-ai-model-autoselection-by-hardware.md)  | aceptado  | 2026-06-02 | Selección automática de modelo IA por perfil de hardware                 |
| [0041](ADR-0041-mesh-postquantum-mlkem.md)              | aceptado  | 2026-06-02 | JarWinX Mesh post-cuántico — X25519 + ML-KEM en `wxmesh/1`               |
| [0042](ADR-0042-alia-llm-provider-v2.md)                | aceptado  | 2026-06-08 | Integración de modelos ALIA como proveedor LLM local                     |
| [0057](ADR-0057-intelligence-jarwinx-shell-relation.md) | aceptado (v2)  | 2026-06-28 | Servicio JarWinX unificado: cerebro headless `jarwinx-core` (`jarwinxd`) + caras `jarwinx-shell` (voz/terminal) y `jarwinx-intelligence` (UI/negocio/gobernanza). **Consolida y anula 0092** |
| [0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md)| aceptado  | 2026-06-19 | Satélites JarWinX en el mesh — descubrimiento `_jarwinx-sat._tcp`, `mesh.route_nearest`, política de audio |

### Tier 4 — Workstation y addons

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0043](ADR-0043-live-iso-workstation-tier4.md)          | aceptado  | 2026-05-26 | Live ISO Workstation v0.3.0-poc — integración Tier 4 (apt + `.wxpkg`)    |

### Infraestructura y build

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0044](ADR-0044-store-and-update-server.md)             | aceptado  | 2026-05-18 | WinX Store Server + System Update Server (VPS Ubuntu)                    |
| [0045](ADR-0045-reproducible-builds-and-signing.md)     | aceptado  | 2026-05-18 | Builds reproducibles con mkosi + SOURCE_DATE_EPOCH + minisign            |
| [0046](ADR-0046-virtualbox-cli-iso-testing.md)          | aceptado  | 2026-05-19 | VirtualBox CLI como harness de pruebas de ISO (x86_64)                   |
| [0047](ADR-0047-dual-iso-pipeline.md)                   | aceptado  | 2026-05-21 | Pipeline dual de ISO — oscdimg-host + mkosi-CI (canónica)               |
| [0048](ADR-0048-audit-close-pass.md)                    | aceptado  | 2026-05-26 | Audit-close pass — recompilación Tier 0–4 + ISO + VBox PASS=14           |
| [0049](ADR-0049-live-iso-gui-weston14.md)               | aceptado  | 2026-05-26 | Live ISO arranca a sesión GUI (Weston 14 + DRM)                          |
| [0050](ADR-0050-sbom-slsa-attestation.md)               | aceptado  | 2026-06-02 | SBOM (SPDX/CycloneDX) + atestación SLSA/in-toto por release              |
| [0058](ADR-0058-hosts-segmented-bundles.md)             | aceptado  | 2026-06-05 | Hosts segmentados + bundles firmados por tier (CDN + `winxos-update`)    |

### Aplicación — `winx-runtime` (motor multiplataforma de `.wxapp`)

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0051](ADR-0051-winx-runtime-multiplatform.md)          | aceptado  | 2026-06-07 | `winx-runtime` — motor de ejecución multiplataforma de apps `.wxapp`     |
| [0052](ADR-0052-webview-backend-wry.md)                 | aceptado  | 2026-06-07 | WebView backend por plataforma — `wry` + embedding de `winx-jr`          |
| [0053](ADR-0053-aki-shim-userspace.md)                  | aceptado  | 2026-06-07 | `aki-shim` — reimplementación userspace del AKI en Rust (contrato MCP idéntico) |
| [0054](ADR-0054-registry-emulation-sqlite.md)           | aceptado  | 2026-06-07 | Registry emulation — SQLite con interfaz `@winxos/registry` idéntica       |
| [0055](ADR-0055-distribution-strategy.md)               | aceptado  | 2026-06-07 | Estrategia de distribución multiplataforma de `winx-runtime`             |

### Experiencia de escritorio — roadmap post-v1.0 (OS-1..OS-11 y gaps diferidos)

> Grupo que materializa [`docs/13_ExperienciaWinXOS.md`](../13_ExperienciaWinXOS.md),
> [`docs/13-gap-winx.md`](../../archivo/docs/13-gap-winx.md) y
> [`docs/ROADMAP-ExperienciaWINXOS.md`](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md). Los ADR `0062`–`0070`
> se aprueban en bloque (blanket §8.3 de sesión, 2026-06-16) y re-encuadran cada gap a su capa
> nativa Wayland.

| #                                                       | Estado    | Fecha      | Título                                                                   |
| ------------------------------------------------------- | --------- | ---------- | ------------------------------------------------------------------------ |
| [0061](ADR-0061-winx-shell-experience.md)               | aceptado  | 2026-06-12 | WinX Shell Experience — escritorio, notificaciones, Spotlight y workspaces |
| [0062](ADR-0062-system-clipboard-data-control.md)       | aceptado  | 2026-06-16 | Portapapeles del sistema — `wl_data_device` + `ext-data-control-v1` + DnD |
| [0063](ADR-0063-advanced-input-gestures-touch-osk.md)   | aceptado  | 2026-06-16 | Entrada avanzada — gestos `libinput`, táctil, OSK y perfil tablet         |
| [0064](ADR-0064-screencapture-screencast-presentation.md)| aceptado | 2026-06-16 | Captura de pantalla, ScreenCast (PipeWire) y modo presentación           |
| [0065](ADR-0065-session-lock-screensaver.md)            | aceptado  | 2026-06-16 | Bloqueo de sesión `ext-session-lock-v1` + PAM y salvapantallas           |
| [0066](ADR-0066-accessibility-atspi.md)                 | aceptado  | 2026-06-16 | Accesibilidad — AT-SPI2, alto contraste, escalado y reduce-motion        |
| [0067](ADR-0067-i18n-es-en-fr.md)                       | aceptado  | 2026-06-16 | Internacionalización ES/EN/FR — catálogos `@winxos/shell` + CI `i18n-check` |
| [0068](ADR-0068-mail-calendar-tier4-optin.md)           | aceptado  | 2026-06-16 | Correo y Calendario como addons Tier 4 con red opt-in (deny-all)         |
| [0069](ADR-0069-collaborative-crdt-lan-mesh.md)         | aceptado  | 2026-06-16 | Escritura colaborativa CRDT local/LAN sobre `jarwinx-mesh` (sin nube)    |
| [0070](ADR-0070-config-sync-hosts.md)                   | aceptado  | 2026-06-16 | Sincronización de configuración entre hosts cifrada sobre `jarwinx-mesh` |

---

## Consolidaciones (histórico)

Esta numeración (junio 2026) reagrupó los ADR por Tier y **consolidó las decisiones que se corregían entre sí**, dejando siempre la más reciente en vigor y retirando el documento superado:

- **[0007](ADR-0007-rebranding-winxos-jarwinx.md)** (rebranding) absorbe en su totalidad los antiguos ADR de *naming/marca* (0011 antiguo) e *identidad IA + wake word* (0012 antiguo). Las reglas vinculantes (anti-marcas de terceros, prefijo `jarwinx-`, wake word, sockets/namespaces) viven ahora en su sección «Reglas consolidadas».
- **[0028](ADR-0028-tier2-ui-toolkit-react-mui.md)** (UI toolkit React+MUI) absorbe el antiguo ADR de *componentes Tier 2* (0025 antiguo); el Terminal (fork de `foot`, C) y el set de applets se conservan en su sección «Componentes consolidados».
- **[0009](ADR-0009-linux-base-and-winx-nt.md)** (base de kernel) absorbe el antiguo ADR de *rebase a Linux 6.18 LTS*; la base **única y vigente es `6.18.1-winx1`** (Linux 6.18 LTS) para toda la línea de release (el plan temprano sobre 6.12 quedó descartado, no llegó a GA).

Además se eliminaron los archivos duplicados residuales del rebrand (`*-winxos-nt`, `*-winxos-jr`, `winxos-self-hosting`, y los números viejos de JarWinX Flow/Server que ya existían renumerados).

> **Cierre de la consolidación (2026-06-11).** Se completó la retirada del esquema de numeración antiguo: se eliminaron **54 archivos duplicados** que aún coexistían con el conjunto canónico (cada uno tenía su gemelo vigente en la numeración agrupada por Tier), se retiró el borrador `alia-llm-provider` v1 (superseded por [0042](ADR-0042-alia-llm-provider-v2.md)) y se integraron en el esquema canónico tres ADR nuevos que habían quedado fuera del índice: [0056](ADR-0056-uxtheme-tier1.md), [0057](ADR-0057-intelligence-jarwinx-shell-relation.md) y [0058](ADR-0058-hosts-segmented-bundles.md). El directorio queda con **58 ADR únicos**, sin huecos ni números repetidos.

> **Archivado de duplicados re-añadidos (2026-06-11, tarde).** Tras el cierre anterior reaparecieron 6 archivos con la numeración antigua (`ADR-0057`–`ADR-0062`: winx-runtime, webview-wry, aki-shim, registry-sqlite, distribución y alia-llm v1). Su contenido era idéntico al de sus gemelos canónicos ([0051](ADR-0051-winx-runtime-multiplatform.md)–[0055](ADR-0055-distribution-strategy.md) y [0042](ADR-0042-alia-llm-provider-v2.md)) y sus números colisionaban con [0057](ADR-0057-intelligence-jarwinx-shell-relation.md) y [0058](ADR-0058-hosts-segmented-bundles.md). Se movieron a [`archive/`](archive/README.md), que conserva documentos retirados **no vinculantes**. El índice canónico sigue siendo `0001`–`0058`.

---

## Convención de nombres

```
ADR-NNNN-titulo-corto-en-kebab.md
```

- `NNNN` correlativo a 4 dígitos, **agrupado por Tier / aplicación** (ver índice).
- Título corto en inglés (alineado con upstream OSS) o español breve; minúsculas y guiones.

## Estados posibles

- `propuesto` — discusión abierta, no vinculante.
- `aceptado` — vigente, debe respetarse.
- `rechazado` — propuesta descartada; se mantiene para histórico.

> **Política de supersesión (actualizada):** cuando un ADR corrige o reemplaza a otro, su contenido vigente se **consolida** en el ADR sucesor y el documento superado se **retira** (no se conserva como stub). El sucesor documenta la consolidación en su cabecera y en una sección de historial. Así el conjunto de ADR siempre refleja el estado **vigente** del sistema, sin documentos contradictorios.

## Plantilla mínima

```markdown
# ADR-NNNN: Título

- Estado: propuesto | aceptado | rechazado
- Tier afectado: 0 | 1 | 2 | 3 | 4 | transversal | infra
- Autores: @autor1, @autor2
- Fecha: YYYY-MM-DD
- Supersede / Consolida: ADR-XXXX | —
- Documentos relacionados: [doc1](../../doc1.md)

---

## Contexto
Por qué existe esta decisión. Qué problema resuelve. Qué alternativas se evaluaron.

## Decisión
La regla concreta, accionable, no negociable.

## Consecuencias
**Positivas**: … · **Negativas / a gestionar**: …

## Referencias
Enlaces a documentos, RFCs, papers, issues.
```

## Cuándo crear un nuevo ADR

Crea un ADR cuando vayas a:

- Cambiar la base tecnológica de un componente (runtime, engine, framework principal).
- Añadir una dependencia con licencia no incluida en [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md).
- Modificar contratos de API congelados (NT syscalls, AKI MCP catalog, OpenAPI Store/Update) — ver [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md).
- Cambiar política de privacidad, telemetría o red.
- Introducir un nuevo protocolo de comunicación.
- Definir convenciones de marca, naming o branding — ver [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md).
- Romper compatibilidad ABI o reorganizar tiers.

Para refactors menores, bugfixes o features dentro de un tier: **no** se necesita ADR.

## Workflow recomendado

1. Buscar un ADR existente que cubra el tema. Si existe y está aceptado, **respétalo o propón sucesor**.
2. Abrir issue tipo `design-discussi