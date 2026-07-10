# Arranque WinX OS — Flujo completo (firmware → entorno gráfico)

> Documento de **proceso de arranque end-to-end** de WinX OS: desde el firmware hasta la
> sesión gráfica del escritorio, cubriendo **todos los tiers (0–4)** con sus componentes
> reales — kernel Linux LTS + **WinX-NT**, **AKI**, `winxos-init`, `winx-splash`,
> `winxos-compositor` y el shell React+MUI con Glass Design System.
> 
> Sustituye al borrador genérico (GRUB + Plymouth + SDDM + KDE Plasma + WhiteSur), que servía
> como **referencia de módulos OSS** pero contradecía la arquitectura WinX. La §11 mapea cada
> módulo genérico a su componente WinX canónico y por qué cambia.
> 
> Fuentes canónicas: [00_Arquitectura_General.md](00_WinXOS_y_JarWinX.md),
> [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md), [02_Sistema_Base.md](02_Sistema_Base.md),
> [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md), [12_FileSystem.md](12_FileSystem.md),
> y los ADR enlazados. Ante discrepancia, **prevalecen el ADR y el documento específico**.

---

## 1. Modelo de tiers y objetivo

WinX OS está separado en **5 tiers (0–4)** con arranque estrictamente escalonado
([ADR-0001](decisions/ADR-0001-four-tier-separation.md)): cada tier solo arranca si **todos
los inferiores** ya funcionan. El kernel arranca sin escritorio; el escritorio sin servicios
IA; los servicios IA sin addons.

| Tier  | Nombre       | Rol en el arranque                                                                                |
| ----- | ------------ | ------------------------------------------------------------------------------------------------- |
| **0** | Kernel       | Linux LTS + WinX-NT + HAL + **AKI** (módulo cargable)                                             |
| **1** | Sistema base | `winxos-init` (PID 1), registro NT, `lsass`, `services` (SCM), `csrss`, DLLs Win32, `winx-splash` |
| **2** | Escritorio   | `winxos-compositor` (Wayland), host `winx-jr` + WebView, shell React+MUI, Glass + Orb             |
| **3** | Servicios    | JarWinX Shell/Speech/Mesh/Server/Flow, firewall — **opt-in**                                      |
| **4** | Addons       | Paquetes `.wxpkg` del Store — opcionales                                                          |

> Nota sobre «Tier 5»: el modelo define **cinco tiers numerados 0–4**; no existe un Tier 5
> separado. Este documento cubre los cinco.

**Objetivo de arranque correcto**: del *power-on* a una **sesión gráfica Wayland funcional**
del escritorio WinX, de forma silenciosa, reproducible y sin telemetría
([ADR-0003](decisions/ADR-0003-privacy-by-design.md)).

---

## 2. Cadena de arranque completa

```
[Power-on]
   │
   ▼  Fase 0 — Firmware + bootloader (silencioso, verified boot)
UEFI/BIOS ─► GRUB2 (timeout 0) | systemd-boot | U-Boot+EFI  ─►  [dm-verity / measured boot]
   │
   ▼  Fase 1 — Kernel Tier 0
vmlinuz (Linux LTS fork) + módulos WinX-NT (PM·MM·IO·OB·RM·SRM) + HAL  ──►  initramfs
   │                                                  (AKI = módulo cargable, aún NO online)
   ▼  Fase 2 — Init Tier 1
winxos-init  (PID 1, Rust ≈ smss.exe)  ──►  monta pseudo-FS + rootfs A/B (btrfs) + registro NT
   │
   ▼  Fase 3 — Splash
winx-splash  (Matrix rain sobre /dev/fb0)  ◄── identidad visual; estado vía /run/winx/splash.sock
   │
   ▼  Fase 4 — Bringup Tier 1 (arranque paralelo)
   ├─► lsass.exe        (Local Security Authority — SIDs/tokens)
   ├─► services.exe     (Service Control Manager) ─► EventLog · RpcSs · Schedule · WinXFirewall · Audiosrv · WinXUpdate
   └─► csrss.exe        (subsistema Win32: consolas, procesos, ventanas)
          │  (ntdll + kernel32/user32/gdi32/advapi32 disponibles para apps Win32)
   ▼  Fase 5 — AKI online (Tier 0)
AKI / MCP Broker  ──►  /run/winx/aki.sock  (deny-all; sin red; audit append-only)
   │
   ▼  Fase 6 — Sesión gráfica Tier 2
winxos-compositor (wlroots/Wayland)         ◄── en ISO Live: Weston 14 como stopgap
   └─► winx-jr (Bun) + WebView (WPE/wry) ─► shell React+MUI: winx-panel · winx-launcher ·
        jarwinx-files · winxos-settings · winx-terminal · winx-taskmgr
   └─► Glass Design System + JarWinX IA Orb     ── autologin (winlogon) → winx-welcome (1er arranque)
   │
   ▼  Fase 7 — Servicios Tier 3 (opt-in)         ▼  Fase 8 — Addons Tier 4 (opcionales)
JarWinX Shell · Speech · Mesh · Server · Flow    apps .wxpkg del Store
```

---

## 3. Fase 0 — Firmware y bootloader (silencioso + verified boot)

**Objetivo**: el usuario no ve menú ni texto; arranque directo y verificable.

- **Bootloaders por plataforma** ([01 §2.2](01_Arquitectura_Kernel.md)): x86-64 UEFI → systemd-boot
  (con `shim` para Secure Boot) o GRUB2; BIOS legacy → GRUB2; Apple Silicon → m1n1 + U-Boot + GRUB2
  (Asahi); Ampere/Snapdragon → UEFI; RPi5 → U-Boot + EFI shim; QEMU → EDK2/GRUB2.
- **Silencioso**: `GRUB_TIMEOUT=0`, sin menú; cmdline `quiet splash loglevel=0`. Alternativa:
  **EFI stub** (kernel arrancado directo por UEFI) donde el firmware lo permita.
- **Verified / measured boot** ([ADR-0024](decisions/ADR-0024-verified-boot-dm-verity.md)): cadena de
  confianza multi-arch (shim x86-64 / m1n1·U-Boot ARM64) + **dm-verity** sobre el rootfs RO, de modo
  que el árbol del sistema se monta solo si su hash coincide con el firmado por release.
- **Updates atómicos**: el rootfs vive en **subvolúmenes btrfs A/B**
  ([ADR-0014](decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md)); el bootloader selecciona el
  slot activo y permite *rollback* si el arranque del slot nuevo falla.

> El branding cromático verde durante los segundos de GRUB es un **tema mínimo** (no animado);
> la animación real es `winx-splash` en Fase 3 ([ADR-0018](decisions/ADR-0018-winx-splash-matrix-ui.md)).

---

## 4. Fase 1 — Kernel Tier 0 (Linux LTS + WinX-NT + AKI)

El kernel WinX es híbrido ([01](01_Arquitectura_Kernel.md),
[ADR-0009](decisions/ADR-0009-linux-base-and-winx-nt.md)):

```
Ring 0 — KERNEL WinX
  ┌──────────────────────────────────────────────┐
  │ WinX-NT  (PM · MM · IO · OB · RM · SRM)        │  semántica NT (handles, objects, IRP, registro, SIDs)
  │ AKI / MCP Broker  (módulo cargable, Rust)      │  interfaz IA boundary 0/3
  ├──────────────────────────────────────────────┤
  │ Linux LTS Fork (6.18.1-winx1)         │  scheduler, vfs, net, ipc, drivers
  ├──────────────────────────────────────────────┤
  │ HAL — hal/x86_64/ · hal/aarch64/               │  interrupts, timers, paginación, syscall stubs
  └──────────────────────────────────────────────┘
```

- **Carga de módulos**: el kernel arranca con la base Linux + los módulos **WinX-NT** que aportan
  los seis gestores del ejecutivo NT (Process/Memory/IO/Object/Registry/Security). La superficie de
  syscalls NT (~450, idéntica entre arch) vive congelada en `kernel/winx-nt/syscalls.def`
  ([ADR-0008](decisions/ADR-0008-abi-freeze-v1-rf3.md)).
- **AKI es un módulo independiente y cargable**: el kernel **arranca sin AKI**. Se carga como módulo
  de Tier 0 pero su broker no queda operativo hasta la Fase 5
  ([ADR-0010](decisions/ADR-0010-aki-mcp-broker-tier0.md)).
- **Drivers**: se reutilizan los drivers Linux nativos (GPU i915/amdgpu/nouveau-NVK/Asahi/Panfrost/V3D,
  red, USB, almacenamiento). No hay wrapper WDM/KMDF en v1.0.
- **Sincronización NT** acelerada por kernel vía **NTSYNC** (`/dev/ntsync`,
  [ADR-0013](decisions/ADR-0013-ntsync-nt-synchronization.md)) con fallback userspace.

Al final de la fase, el kernel transfiere a **initramfs** (generado por mkosi).

---

## 5. Fase 2 — `winxos-init` (PID 1) y montaje del sistema

`winxos-init` es el **PID 1 propio en Rust**, equivalente a `smss.exe`
([02 §2](02_Sistema_Base.md)). **No** se usa systemd como PID 1 (NT no tiene «units»; systemd queda
solo como gestor opcional de servicios Linux clásicos).

Responsabilidades en esta fase:

1. Montar pseudo-FS: `/proc`, `/sys`, `/dev`, `/run`, y `/var/winx/registry`.
2. Activar el rootfs del slot A/B btrfs y el namespace de ficheros WinX
   ([ADR-0011](decisions/ADR-0011-filesystem-virtual-namespace.md),
   [12_FileSystem.md](12_FileSystem.md)) — mapeo NT↔POSIX (`\SystemRoot\System32` → `/usr/winx/system32`, `\??\C:\` → `/`).
3. Cargar los **hives de registro NT** (`SYSTEM`, `SOFTWARE`, …) desde
   `/var/winx/registry/*.hiv`.
4. **Arranque paralelo instrumentado** ([ADR-0023](decisions/ADR-0023-parallel-boot-instrumentation.md)):
   lanzar los servicios críticos de Tier 1 con dependencias explícitas (no estrictamente secuencial),
   midiendo cada hito de boot. Supervisa procesos críticos y reinicia `services.exe` si cae;
   ofrece modo single-user para recovery.

---

## 6. Fase 3 — `winx-splash` (reemplaza a Plymouth)

La pantalla de carga es **`winx-splash`**, un componente **Tier 1 en Rust** que pinta la animación
«Matrix rain» verde sobre el framebuffer Linux (`/dev/fb0`, KMS), con fallback a `/dev/tty1` modo
texto ([ADR-0018](decisions/ADR-0018-winx-splash-matrix-ui.md)).

- Lo lanza `winxos-init` tras montar `/dev` y **antes** de los servicios Tier 3.
- Control por socket `/run/winx/splash.sock` (`status:<txt>`, `progress:<0-100>`, `quit`): los hitos
  de Fase 4–6 publican progreso aquí.
- Al recibir `quit`/`SIGTERM` restaura el VT y libera el framebuffer en <200 ms, cediendo el control
  al compositor.
- < 8 MiB RSS, multi-arch, cero red. Reutilizable en shutdown y locker.

> **No se usa Plymouth** (descartado explícitamente en ADR-0018, Alt E): añade una capa de scripting
> genérica innecesaria, acopla a otro upstream y sus temas «matrix» no replican la paleta exacta del
> loader histórico. `winx-splash` mantiene la identidad BIOS/UEFI → GRUB verde → Matrix → desktop.

---

## 7. Fase 4 — Bringup de Tier 1 (seguridad, SCM, Win32)

`winxos-init` levanta el userspace mínimo NT ([02 §2.1](02_Sistema_Base.md)):

| Componente     | Función en el arranque                                                                |
| -------------- | ------------------------------------------------------------------------------------- |
| `lsass.exe`    | Local Security Authority: SIDs, tokens, mapeo SID↔UID/GID.                            |
| `services.exe` | **Service Control Manager** (Rust): supervisa y arranca los servicios Tier 1.         |
| `csrss.exe`    | Subsistema Win32: consolas, creación de procesos Win32, mensajería de ventanas (LPC). |

**Servicios obligatorios del SCM** ([02 §9](02_Sistema_Base.md)): `EventLog`, `RpcSs`, `Schedule`,
`WinXFirewall` (motor nftables; GUI es Tier 3), `Themes` (UxTheme si Tier 2), `Audiosrv` (puente
PipeWire), `WinXUpdate` (actualizaciones offline-first).

**Capa Win32 disponible**: `ntdll.dll` (puente exclusivo userspace↔kernel) + `kernel32/user32/gdi32/
advapi32/ole32`, fork estricto de **Wine 11** ([ADR-0019](decisions/ADR-0019-ntdll-fork-strategy.md),
[ADR-0020](decisions/ADR-0020-win32-dlls-fork-strategy.md),
[ADR-0022](decisions/ADR-0022-wine11-arm64ec-hangover.md)). En ARM64, las apps Win32 x86-64 corren vía
**Hangover** (Wine 11 + ARM64EC, que integra FEX/Box64). La libc es `winx-libc` (fork glibc 2.40).

Tras esta fase el sistema ya es usable en consola (`winx-cmd` en `tty`).

---

## 8. Fase 5 — AKI online (interfaz IA en Tier 0)

Con Tier 1 estable, el **AKI / MCP Broker** queda operativo
([01 §4](01_Arquitectura_Kernel.md), [ADR-0010](decisions/ADR-0010-aki-mcp-broker-tier0.md)):

- Expone una superficie **MCP** al userspace **solo por UNIX socket** `/run/winx/aki.sock`
  (**sin** sockets de red TCP).
- Catálogo **v1.2 congelado en 43 tools** (process/fs/registry/network/services/packages/display/
  audio/power/speech/shell), ampliable por versión ([ADR-0008](decisions/ADR-0008-abi-freeze-v1-rf3.md)).
- Permisos **deny-all** por defecto, por agente y por tool; auditoría inmutable append-only en
  `/var/log/winx/aki-audit.log`.
- **Aislamiento reforzado** del broker (seccomp/namespaces + log encadenado,
  [ADR-0016](decisions/ADR-0016-aki-hardened-isolation.md)).

El AKI no es necesario para llegar al escritorio, pero queda listo para que los servicios Tier 3
(p. ej. JarWinX Shell) lo consuman cuando se activen.

---

## 9. Fase 6 — Sesión gráfica Tier 2 (objetivo del arranque)

Es la fase que materializa «arranque correcto en el entorno gráfico».

### 9.1 Compositor

- **Final**: `winxos-compositor` — compositor **wlroots greenfield, Wayland-only**
  ([ADR-0026](decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md)), con direct scanout, VRR y
  explicit sync ([ADR-0031](decisions/ADR-0031-compositor-direct-scanout-vrr.md)).
- **Stopgap en ISO Live**: hasta que `winxos-compositor` esté completo, la ISO arranca a sesión
  Wayland con **Weston 14 + DRM** ([ADR-0049](decisions/ADR-0049-live-iso-gui-weston14.md)),
  lanzado desde el autologin de `tty1` **sin display manager**. Requiere stack GPU (Mesa/Vulkan) +
  firmware; en VirtualBox, VMSVGA con 3D accel + VRAM ≥128 MB.
- El selector `WINX_PANEL`/`/etc/winx/panel.conf` permite `weston` (fallback) o `winx`
  (`winx-panel-host`); si el host nativo falla, *fallback* automático a Weston vía `OnFailure=`
  (ver [05 §10](05_ISO_v1_MVP.md)).

### 9.2 Host de apps y shell

- Sobre el compositor corre **`winx-jr`** (fork de Bun, [ADR-0035](decisions/ADR-0035-bun-as-winx-jr-runtime.md))
  + un **host WebView** (WPE WebKit, evolución a `wry` para multiplataforma,
    [ADR-0028](decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)).
- El **shell** son apps **React 18 + MUI** sobre ese host: `winx-panel` (barra/dock),
  `winx-launcher`, `jarwinx-files`, `winxos-settings`, `winx-taskmgr`, `winx-welcome`, y
  `winx-terminal` (terminal React+MUI+xterm.js, ADR-0059).
- Estética unificada **Glass Design System** ([ADR-0033](decisions/ADR-0033-glass-design-system.md):
  blur, transparencias, macos-web) — **no** WhiteSur/KDE. La **IA Orb** de JarWinX es un elemento
  permanente del escritorio ([ADR-0032](decisions/ADR-0032-jarwinx-orb-desktop.md)).

### 9.3 Sesión y primer arranque

- **Autologin**: `winxos-init` (vía su equivalente `winlogon`/`winx-getty`) inicia sesión del usuario
  y lanza el shell, sin SDDM. `winx-splash` recibe `quit` y cede el framebuffer al compositor.
- **Primer arranque**: si no existe `/var/lib/winx/welcome.done`, se lanza `winx-welcome` (wizard de
  privacidad y configuración); al finalizar crea el flag.

En este punto el arranque ha llegado al **entorno gráfico WinX** y el objetivo se cumple.

---

## 10. Fases 7–8 — Tier 3 (servicios IA, opt-in) y Tier 4 (addons)

- **Tier 3** ([03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md)): daemons **opt-in** que se
  activan solo si están instalados y habilitados en `WinX Settings → Servicios`: **JarWinX Shell**
  (asistente IA sobre AKI + winx-models), **WinX Speech** (STT/TTS local), **JarWinX Mesh**
  ([ADR-0038](decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md), cifrado post-cuántico
  [ADR-0041](decisions/ADR-0041-mesh-postquantum-mlkem.md)), **JarWinX Server**, **JarWinX Flow**,
  y la **GUI de firewall** ([ADR-0039](decisions/ADR-0039-firewall-gui-react-mui.md)). Nunca arrancan
  en Tier 1. La selección de modelo IA por hardware la decide el AKI
  ([ADR-0040](decisions/ADR-0040-ai-model-autoselection-by-hardware.md),
  backends Vulkan/NPU [ADR-0015](decisions/ADR-0015-npu-gpu-inference-backends.md)).
- **Tier 4** ([04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md)): aplicaciones del Store como
  paquetes `.wxpkg` firmados (LibreOffice, VSCodium, GIMP, …), instaladas con `winxos-pkg`. No
  participan del arranque base; se cargan bajo demanda.

---

## 11. Reconciliación: módulos OSS genéricos → componentes WinX

El borrador original describía un stack genérico Debian/KDE. Equivalencias canónicas:

| Borrador genérico (OSS)    | Componente WinX real                                               | Por qué cambia                                                                 |
| -------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Plymouth (plugin script)   | **`winx-splash`** (Rust, framebuffer)                              | Componente propio, minimal, auditable; sin acoplar a otro upstream. [ADR-0018] |
| KDE Plasma + KWin (X11)    | **`winxos-compositor`** (wlroots, **Wayland**)                     | Greenfield Wayland-only; KDE/X11 contradice el diseño. [ADR-0026]              |
| Compositor KWin (blur)     | `winxos-compositor` + direct scanout/VRR                           | Pipeline Vulkan propio. [ADR-0031]                                             |
| WhiteSur-kde (tema macOS)  | **Glass Design System**                                            | Estética propia integrada, no un tema KDE de terceros. [ADR-0033]              |
| SDDM (display manager)     | **`winxos-init`** + autologin (`winlogon`/`winx-getty`)            | NT no usa display manager; sesión gestionada por el init propio. [ADR-0049]    |
| Apps KDE (Konsole/Dolphin) | `winx-terminal` (React+MUI+xterm.js) · `jarwinx-files` (React+MUI) | Shell propio React+MUI sobre `winx-jr`. [ADR-0028/0030]                        |
| systemd como PID 1         | **`winxos-init`** (Rust, PID 1)                                    | Semántica NT (SMSS/SCM), no «units». systemd solo gestor opcional. [02 §2.2]   |
| Base «Debian/Ubuntu»       | Kernel **Linux LTS fork + WinX-NT** + rootfs btrfs A/B propio      | Tier 0 con subsistema NT y AKI; no una distro estándar. [ADR-0009/0014]        |
| (ausente)                  | **AKI / MCP Broker**                                               | Interfaz IA en Tier 0; particularidad central de WinX. [ADR-0010]              |
| (ausente)                  | **ntdll + DLLs Win32 (Wine 11) + csrss + lsass**                   | Capa de compatibilidad Win32 de Tier 1. [02, ADR-0019/0020/0022]               |

> GRUB2, ImageMagick (para preparar assets) y el patrón de arranque silencioso **se conservan**;
> Plymouth, SDDM, KDE, KWin y WhiteSur **no** forman parte de WinX.

---

## 12. Construcción de la imagen e integración

- **Generador canónico**: **mkosi** (systemd), salida `winx-v{X.Y}-{arch}.iso` firmada y
  reproducible (`SOURCE_DATE_EPOCH` fijo, hash SHA256 + minisign,
  [ADR-0045](decisions/ADR-0045-reproducible-builds-and-signing.md)); pipeline dual con `oscdimg`
  para QA en host ([ADR-0047](decisions/ADR-0047-dual-iso-pipeline.md)). SBOM + atestación SLSA por
  release ([ADR-0050](decisions/ADR-0050-sbom-slsa-attestation.md)).
- **Ediciones** ([05 §9](05_ISO_v1_MVP.md)): `basic` (sin GUI), `desktop`, `workstation`, `server`.
- **Pasos de integración del arranque**:
  1. Construir Tier 0 (kernel + módulos WinX-NT + AKI) y Tier 1 (`winxos-init`, DLLs, splash).
  2. Empaquetar rootfs en btrfs con slots A/B y firmar para dm-verity.
  3. Instalar el compositor (Weston 14 stopgap o `winxos-compositor`) + stack GPU/firmware.
  4. Empaquetar el host `winx-jr` + WebView + bundles React/MUI del shell.
  5. Configurar autologin en `winxos-init` y `winx-welcome` para el primer arranque.
  6. Generar la ISO con mkosi, firmar y validar (ver §13).

---

## 13. Verificación de un arranque correcto

| Criterio         | Comprobación                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boot silencioso  | Sin menú GRUB ni texto kernel (`quiet splash loglevel=0`).                                                                                                          |
| Splash           | Serial log: `winx-splash: framebuffer …@32 ready` + ≥5 frames pintados (ADR-0018).                                                                                  |
| Tier 0           | Boot QEMU x86-64 **y** aarch64 sin panic; `syscalls.def` íntegro (freeze-guard).                                                                                    |
| Tier 1           | `lsass`/`services`/`csrss` activos; SCM con sus servicios; `winx-cmd` usable.                                                                                       |
| AKI              | `/run/winx/aki.sock` presente; **sin** egress de red (auditoría `privacy-audit.yml`/tcpdump).                                                                       |
| Sesión gráfica   | Sesión Wayland arranca (Weston/`winxos-compositor`); panel + apps abren sin crash.                                                                                  |
| Privacidad       | `tcpdump` durante boot/login/wizard = `0 bytes` salientes; firewall deny-all.                                                                                       |
| Aceptación ISO   | `make vbox-test ARCH=x86_64 ISO=<release.iso>` exit 0 con screenshot; `make qemu-test ARCH=aarch64` ([ADR-0046](decisions/ADR-0046-virtualbox-cli-iso-testing.md)). |
| Reproducibilidad | Mismo hash de ISO desde dos máquinas independientes.                                                                                                                |

---

## 14. Software de código abierto utilizado (actualizado)

| Etapa              | Software WinX / OSS                                                | Licencia       |
| ------------------ | ------------------------------------------------------------------ | -------------- |
| Bootloader         | GRUB2 / systemd-boot / U-Boot                                      | GPLv3 / LGPL   |
| Verified boot      | shim + dm-verity (device-mapper)                                   | varias OSI     |
| Rootfs A/B         | btrfs                                                              | GPLv2          |
| Kernel base        | Linux LTS (fork WinX)                                              | GPLv2          |
| Subsistema NT      | **WinX-NT** (clean-room ref. ReactOS)                              | propio / GPLv2 |
| IA en kernel       | **AKI / MCP Broker** (Rust; MCP MIT)                               | propio / MIT   |
| Init (PID 1)       | **`winxos-init`** (Rust)                                           | propio MIT     |
| Splash             | **`winx-splash`** (Rust, framebuffer)                              | propio MIT     |
| Compat. Win32      | ntdll + DLLs (fork **Wine 11**) · Hangover (ARM64)                 | LGPL-2.1       |
| libc               | `winx-libc` (fork glibc 2.40)                                      | LGPL-2.1+      |
| Compositor         | **`winxos-compositor`** (wlroots) · Weston 14 (stopgap)            | MIT            |
| Runtime shell      | `winx-jr` (fork Bun) + WPE WebKit / `wry`                          | MIT / LGPL     |
| Terminal / Files   | `winx-terminal` (React+MUI+xterm.js) · `jarwinx-files` (React+MUI) | MIT            |
| Diseño visual      | **Glass Design System** + Font Awesome (RF3)                       | propio / CC BY |
| Image builder      | mkosi + minisign                                                   | LGPL / OSI     |
| Preparación assets | ImageMagick                                                        | Apache 2.0     |

---

## 15. Referencias

- Docs: [00](00_WinXOS_y_JarWinX.md) · [01 Kernel](01_Arquitectura_Kernel.md) ·
  [02 Sistema Base](02_Sistema_Base.md) · [03 Desktop y Servicios](03_Desktop_y_Servicios.md) ·
  [05 ISO/Releases](05_ISO_v1_MVP.md) · [12 FileSystem](12_FileSystem.md) ·
  [13 Temas e Iconografía](FONTAWESOME-Icons.md).
- ADR de arranque: [0009](decisions/ADR-0009-linux-base-and-winx-nt.md) kernel+WinX-NT ·
  [0010](decisions/ADR-0010-aki-mcp-broker-tier0.md) AKI ·
  [0018](decisions/ADR-0018-winx-splash-matrix-ui.md) splash ·
  [0023](decisions/ADR-0023-parallel-boot-instrumentation.md) arranque paralelo ·
  [0024](decisions/ADR-0024-verified-boot-dm-verity.md) verified boot ·
  [0014](decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md) rootfs A/B ·
  [0026](decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md) compositor ·
  [0028](decisions/ADR-0028-tier2-ui-toolkit-react-mui.md) shell React+MUI ·
  [0032](decisions/ADR-0032-jarwinx-orb-desktop.md) Orb ·
  [0033](decisions/ADR-0033-glass-design-system.md) Glass ·
  [0049](decisions/ADR-0049-live-iso-gui-weston14.md) ISO Live GUI.
- Índice completo de decisiones: [`decisions/`](decisions/).
