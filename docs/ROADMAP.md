# ROADMAP — WinX OS

> ⚠️ **SUBORDINADO (2026-06-27).** El **único roadmap a seguir** del proyecto es
> **[`../ROADMAP-Faltantes.md`](../ROADMAP-Faltantes.md)** (decisión del owner). Este documento queda
> como **vista estratégica histórica** (fases F0–F8, bloqueantes, cadenas críticas), ya **absorbida** en
> la sección "Estado estratégico" de aquel. No se sigue por su cuenta; se conserva por su detalle de hitos.
>
> **Roadmap histórico/estratégico** del proyecto. **Consolidó y reemplazó** a `ROADMAP-JUNIO.md`,
> `ROADMAP-ExperienciaWINXOS.md`, `13-gap-winx.md`, `PENDIENTES.md` y `MEJORAS.md` (archivados en
> [`../archivo/docs/`](../archivo/docs/) el 2026-06-24). El detalle granular previo a esta
> consolidación se conserva ahí como histórico.
>
> **Fuentes de verdad complementarias**: [decisions/README.md](decisions/README.md) (ADRs vinculantes,
> 0001–0088) y [00_WinXOS_y_JarWinX.md](00_WinXOS_y_JarWinX.md) (definición canónica).
>
> **Convenciones**: ✅ completo · 🟡 parcial (>50 %) · 🟧 stub/scaffold · ⬜ sin empezar · ⛔ bloqueado §8.3
>
> **Corte**: 2026-06-24 (rc12) · **Target RC final**: 2026-07 · **Target GA**: 2026-Q3
>
> 🔐 **PRIORIDAD TRANSVERSAL (2026-06-27)**: **[ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md)**
> (Layered Encryption Policy) condiciona **todos los Tiers 0–3**. La revisión de seguridad y las fases de
> implementación están en **[ROADMAP-SEGURIDAD.md](ROADMAP-SEGURIDAD.md)**. WinXOS debe ser cifrado por
> defecto (Zero-Plaintext Mode). La pieza raíz es `winxos-crypto-provider` (crypto-agility).

---

## 1. Estado global — snapshot por fase (rc12)

| Fase | Descripción | Estado | Avance |
|------|-------------|--------|--------|
| F0 Entorno + ISO | WSL Ubuntu 24.04; **ISO `winx-1.0.0-rc11_x86_64-desktop.iso` firmada** que arranca a escritorio gráfico | ✅ | 98 % |
| F1 Kernel 6.18 + AKI | Linux **6.18.1-winx1** + 5 parches; CFI/MTE/dm-verity; AKI userspace `winx-akid`. **NUEVO**: ejecutivo **WinX-NT completo** (`kernel/winx-nt/`, 8 subsistemas + dispatcher + cargador PE + tests, ADR-0086 §8.3 ✅, host-verificado); **federación MCP implementada** (`winx-akid/federation.rs`, ADR-0089). Pendiente: integración kernel vivo (las tools core ya están al 43/43, 2026-07-18) | 🟡 | 96 % |
| F2 Tier 1 Win32 | 8 DLLs PE (+uxtheme +ole32 COM); 245 `NtUser*` stubs; sysroot ELF/PE. ⚠️ **El 94 % anterior no era medible**: `subsystems-pe-check` pasaba 8/8 **por construcción** (7 de 8 DLLs no podían fallar). Con strict-link ya real en las 8: **3/8 enlazan limpio** (`winx-ntdll`, `gdi32`, `uxtheme`) y quedan **98 símbolos** (`make subsystems-strict-link`). Los 143 `NtGdi*` se cerraron con stubs generados — ⚠️ **enlazan pero no dibujan**. Las **58 `Rtl*`** ya están **implementadas de verdad** (no stubeadas) en `winx-ntdll/winx-nt/rtl.c`, con **95 comprobaciones validadas por mutación** (`make rtl-test`, sobre el PE real bajo Wine): **161 → 98**. Quedan 98, sobre todo `Nt*` de kernel32 y RTTI de msvcrt. Ver [AUDIT-verificacion-2026-07-18.md](AUDIT-verificacion-2026-07-18.md) §3.2 | 🟧 | ~60 % |
| F3 Tier 2 Desktop | Compositor C/wlroots+SceneFX (B-A ✅), Glass, Orb, gestión de ventanas, store-gui, portal XDG. **NUEVO**: **splash de marca + greeter PAM**, **3 bugs UX resueltos** (cerrar/dock/Super), **41+ wxapps validadas**, apps **winx-crea** (IDE) + **winx-mcp** (Marketplace MCP); **Design System `@winxos/ui`** (migración completa ~50 apps + capa compat); **shell operativo**: hub winx-runtime (54 apps), tray real (red/audio/batería), **wallpaper end-to-end** (app `winx-wallpaper` + 7 fondos), **Centro de Control**, notificaciones+DND, **Snap Assist** + Super+D/F, agenda en el reloj. Pendiente: glass HW | 🟡 | 94 % |
| F4 Tier 3 JarWinX | `intelligence.wxapp` ↔ `jarwinx-shell` (ADR-0057); chat/aiml/Flow-Speech/ALIA. **NUEVO**: MCP Marketplace (ADR-0075) + memoria persistente (0077) + hooks (0076); **winx-tts** motor neural Rust (port Coqui, sustituye Piper) en curso. **voice loop (B-G) pendiente** (modelos) | 🟡 | 90 % |
| F5 Infra VPS | Store/Update (Rust+Axum); **VPS producción + 4 claves de ceremonia pendientes** | 🟡 | 55 % |
| F6 Paridad ARM64 | Kernel aarch64 QEMU smoke PASS; **ISO aarch64 (EFI-only) bloqueada** | 🟧 | 35 % |
| F7 RC final + gate | ISO x86_64 rc11/rc12 dev-key + SBOM; **hardware real + 24h stress pendiente** | 🟧 | 30 % |
| F8 v1.0 GA | No iniciada | ⬜ | 0 % |

## 2. Bloqueantes activos (orden de impacto en el gate v1.0)

| # | Bloqueante | Fase | Estado |
|---|-----------|------|--------|
| **B-A** | `winxos-compositor` build glass (wlroots 0.20.x + SceneFX) + soft-fallback pixman + Weston | F3 | ✅ resuelto 2026-06-16; falta validación glass en HW con render-node |
| **B-B** | ISO **aarch64** EFI-only (`grub-arm64`, sin BIOS) | F6 | ⬜ |
| **B-C** | **VPS producción**: Ubuntu 24.04, DNS 4 subdominios `*.winxos.eu`, TLS, nginx WAF | F5 | ⬜ |
| **B-D** | **Signing ceremony**: `iso.key` + `store.key` + `update.key` + `release.key` (2 custodios humanos, §8.3) | F7 | ⬜ |
| **B-E** | `WINX_STRICT_LINK` ya existe en las 8 DLLs (antes solo en user32 → el PASS 8/8 era vacío). **`winx-ntdll`, `gdi32` y `uxtheme` enlazan limpio (0)**; `user32` 77 → 16. Total **310 → 98** (`make subsystems-strict-link`). Cerrados: 143 `NtGdi*` con stubs generados (⚠️ enlazan, **no dibujan**) y 58 `Rtl*` **implementadas de verdad** con 95 comprobaciones validadas por mutación (`make rtl-test`). Restan sobre todo `Nt*` de kernel32 y RTTI de msvcrt. Impl. real de `NtUser*` vía winsrv **bloqueada por un fork de diseño**: ADR-0087 dice csrss/LPC, el código hace compositor/JSON-RPC, y csrss no tiene opcodes de ventana | F2 | 🟧 |
| **B-F** | 24 h stress + boot físico ≥3 x86_64 + ≥3 aarch64 | F7 | ⬜ |
| **B-G** | `jarwinx-shell` voice loop UAT-03 (wake-word→STT→LLM→TTS); cadena IPC en código, faltan builds whisper.cpp/piper + HW | F4 | 🟡 |

## 3. Ruta crítica a v1.0 GA

Seis cadenas en paralelo (≈6 semanas si B-A/B-B arrancan en paralelo; target RC final 2026-07):

1. **Compositor** — B-A (✅) → `winsrv.dll` GUI + clipboard → DoD Fase 3.
2. **Win32** — B-E linkado limpio (WSL) → `uxtheme.dll` (ADR-0056) → build PE de las 8 DLLs.
3. **Voz/IA** — `winx-speechd` (build WSL) → IPC `intelligence`↔`shell` (ADR-0057, en código) → B-G UAT-03.
4. **ARM64** — B-B ISO aarch64 EFI-only → Wine 11 ARM64EC + Hangover PoC → CI ARM64.
5. **Infra** — B-C VPS + B-D ceremonia → bundles por tier (ADR-0058) → UAT-05 `store.winxos.eu`.
6. **Gate** — B-F 24 h stress + ≥3+3 plataformas físicas → gate §8.3 → **v1.0 GA**.

## 4. Pendientes por tier (resumen)

> Detalle granular y checklists históricos en [`../archivo/docs/ROADMAP-JUNIO.md`](../archivo/docs/ROADMAP-JUNIO.md).

- **Tier 0**: catálogo congelado **43/43 con backend** ✅ (2026-07-18). La cifra previa de «31 tools ENOSYS» estaba **invertida**: 31 era el número de tools *implementadas*; las que faltaban eran **12** (`pkg.*`, `audio.*`, `display.*`, `process.{wait,write,resize}`), ya cerradas — ver [AUDIT-verificacion-2026-07-18.md](AUDIT-verificacion-2026-07-18.md). Pendiente: KASAN/UBSAN CI; resolver tensión **CFI ⊥ Rust-in-kernel** (ADR-0072); decidir la retirada de `kernel/aki/` (el daemon no lo enlaza). Catálogo congelado: **43 tools v1.2** (no tocar sin §8.3).
- **Tier 1**: build PE final de las 8 DLLs; impl. real de `NtUser*` vía winsrv (csrss, ADR-0087); audio `winx-audio`/PipeWire (ADR-0088); rama ELF de libc tras rebuild.
- **Tier 2**: validación glass en HW; pulido de gestión de ventanas/foco; applets restantes; accesibilidad AT-SPI (ADR-0066).
- **Tier 3**: voice loop end-to-end; backends NPU/GPU (ADR-0015); ALIA provider (ADR-0042); JarWinX Mesh PQC (ADR-0041); Meet `jarwinx.chat` tool.
- **Tier 4**: addons (VSCodium/LibreOffice port); catálogo Store inicial; mail/calendar opt-in (ADR-0068).
- **Infra**: VPS + ceremonia de firma + bundles por tier + SBOM/SLSA por release (ADR-0050).

## 5. Post-v1.0 / v1.x — Experiencia de escritorio

> Materializa la antigua `ROADMAP-ExperienciaWINXOS.md` + `13-gap-winx.md` (mapa OS-1..OS-11) y
> [13_ExperienciaWinXOS.md](13_ExperienciaWinXOS.md), re-encuadrados a la capa nativa Wayland. Aprobados
> en bloque (ADRs [0061](decisions/ADR-0061-winx-shell-experience.md)–[0070](decisions/ADR-0070-config-sync-hosts.md)).

| Eje | Contenido | ADR |
|---|---|---|
| Shell/escritorio | dock interactivo, notificaciones, **Spotlight**, workspaces | [0061](decisions/ADR-0061-winx-shell-experience.md) |
| Portapapeles + DnD | `wl_data_device` + `ext-data-control-v1` | [0062](decisions/ADR-0062-system-clipboard-data-control.md) |
| Entrada avanzada | gestos `libinput`, táctil, OSK, perfil tablet | [0063](decisions/ADR-0063-advanced-input-gestures-touch-osk.md) |
| Captura/ScreenCast | PipeWire + modo presentación | [0064](decisions/ADR-0064-screencapture-screencast-presentation.md) |
| Bloqueo de sesión | `ext-session-lock-v1` + PAM + salvapantallas | [0065](decisions/ADR-0065-session-lock-screensaver.md) |
| Accesibilidad | AT-SPI2, alto contraste, escalado, reduce-motion | [0066](decisions/ADR-0066-accessibility-atspi.md) |
| i18n | ES/EN/FR + CI `i18n-check` | [0067](decisions/ADR-0067-i18n-es-en-fr.md) |
| Correo/Calendario | addons Tier 4 con red opt-in | [0068](decisions/ADR-0068-mail-calendar-tier4-optin.md) |
| Colaboración CRDT | local/LAN sobre `jarwinx-mesh` (sin nube) | [0069](decisions/ADR-0069-collaborative-crdt-lan-mesh.md) |
| Sync de config | entre hosts, cifrada, sobre el mesh (`winx-syncd`) | [0070](decisions/ADR-0070-config-sync-hosts.md) |

Además, para v1.1+: **`winx-runtime`** multiplataforma (ADRs [0051](decisions/ADR-0051-winx-runtime-multiplatform.md)–[0055](decisions/ADR-0055-distribution-strategy.md)),
**nativización del catálogo** (ADR-0078 + apps `winx-vault`/`winx-vpn`/`winx-api`/`winx-git`/`winx-sync`),
y el **Voice Bridge ESP32-S3-JarWinX** (satélites de voz del mesh, ADR-0085).

## 6. Consolidación documental (2026-06-24)

Este `ROADMAP.md` es el **único** roadmap activo. Quedan **archivados** en `../archivo/docs/` (histórico,
no vinculante): `ROADMAP-JUNIO.md`, `ROADMAP-ExperienciaWINXOS.md`, `13-gap-winx.md`, `PENDIENTES.md`,
`MEJORAS.md`. El estado de coherencia documental se registra en
[AUDIT-documentacion-2026-06-24.md](AUDIT-documentacion-2026-06-24.md).

## 7. Aprobación de gates (2026-06-27)

El owner aprueba **todos los ADR existentes** (0001–0090) y el **gate de diseño §8.3**
para *implementación*: el trabajo de Tier 2 (y Tier 0/1 cuando proceda) avanza **sin
sign-off por feature**. Matices que se mantienen:

- **Catálogo AKI congelado (§8.3)**: aprobado para tocarse cuando haga falta, pero cada
  cambio concreto de `syscalls.def`/`aki`/OpenAPI se revisa con el **diff explícito** antes
  de aplicarse (sigue siendo difícil de revertir).
- **B-D ceremonia de firma** (2 custodios humanos + llaves reales) y **B-F boot físico +
  24 h stress**: no son gates de *aprobación* sino de **trabajo/hardware/llaves**; siguen
  abiertos hasta ejecutarse, no hay nada que "aprobar".
