# Arquitectura del Sistema Operativo WinX

> **Audiencia**: desarrolladores del sistema, contribuidores de cualquier tier, architects y cualquier persona que quiera entender WinX desde el hardware hasta las aplicaciones.
>
> **Propósito**: documento maestro de arquitectura. Describe cómo funciona WinX OS en su totalidad, qué está implementado, qué está pendiente y por qué cada decisión existe.
>
> **Documentos fuente**: este documento sintetiza y enlaza los docs técnicos por tier en `docs/` + los ADRs [0001](../../decisions/ADR-0001-four-tier-separation.md)–[0028](../../decisions/ADR-0037-jarwinx-server-remote-browser-access.md). En caso de discrepancia, los documentos específicos de tier y los ADRs prevalecen.

---

## 0. TL;DR — El mapa completo

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  HARDWARE:  x86-64 (Intel/AMD)  ·  aarch64 (Apple Silicon, Ampere…)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 0 — KERNEL (Ring 0)
  ┌───────────────────────────────────────────────────────────────┐
  │  HAL  (hal/x86_64 · hal/aarch64)  — interrupts, MMU, timers  │
  │  Linux 6.18.1 LTS fork — scheduler, VFS, red, drivers, IPC     │
  │  WinX-NT — PM · MM · IO · OB · CM · SE/SRM (semántica NT)    │
  │  AKI (`winx-akid`, daemon userspace, ADR-0071) — MCP Broker, 43 tools, audit log     │
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 1 — SISTEMA BASE (Ring 3, sin GUI)
  ┌───────────────────────────────────────────────────────────────┐
  │  winxos-init (PID 1) · lsass · services.exe (SCM) · csrss      │
  │  winx-libc (glibc 2.40 fork)                                  │
  │  ntdll.dll · kernel32 · user32 · gdi32 · advapi32 · ole32    │
  │  winx-cmd · winxos-pkg · winxos-update · winxos-installer          │
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 2 — DESKTOP (Wayland, esencial)
  ┌───────────────────────────────────────────────────────────────┐
  │  winxos-compositor (greenfield C sobre wlroots 0.20.x + SceneFX 0.5)   │
  │  winx-uxtheme · Open-Shell (menú inicio + taskbar)           │
  │  WinX Settings · JarWinX Files · winx-terminal                 │
  │  WinX Task Manager · applets (notepad, calc, regedit…)       │
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 3 — SERVICIOS (daemons opcionales, no bloquean boot)
  ┌───────────────────────────────────────────────────────────────┐
  │  jarwinx-shell · winx-speech (whisper.cpp + Piper)             │
  │  winx-jr (WinX-JR, Bun fork) — runtime .wxapp               │
  │  jarwinx-serverd (JarWinX Server, acceso web remoto)             │
  │  jarwinx-meetd · jarwinx-mesh · winx-firewall-gui                │
  │  winxos-store (cliente Store GUI (React+MUI sobre winx-jr))                          │
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 4 — ADDONS (.wxpkg instalables, fuera de ISO base)
  ┌───────────────────────────────────────────────────────────────┐
  │  VSCodium · LibreOffice · Firefox ESR · GIMP · Krita         │
  │  JarWinX Tweaks · OBS Studio · VLC · Thunderbird · KeePassXC  │
  │  PowerShell Core 7 · Git · OpenSSH · Syncthing …            │
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  INFRAESTRUCTURA EXTERNA (repos hermanos, VPS Ubuntu)
  ┌───────────────────────────────────────────────────────────────┐
  │  winx-store-server · winx-update-server · CDN · keys.winxos.eu│
  └───────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

**Ley de dependencia unidireccional**: `Tier N` puede depender de tiers `0..N-1`. Jamás al revés.

---

## 1. Principios fundacionales

WinX se construye sobre cinco principios no negociables. Toda decisión técnica se mide contra ellos:

### 1.1 Separación estricta en 4 tiers (ADR-0001)

La separación por tiers es la regla de oro del proyecto. No existe excepción sin ADR explícito aprobado por el equipo core.

| Violación | Consecuencia |
| --- | --- |
| Tier 0 llama a código de Tier 1+ | El kernel no arranca sin userspace |
| Tier 1 requiere compositor Wayland | No es posible modo servidor/headless |
| Tier 2 importa winx-models o Speech | El escritorio falla si la IA no está instalada |
| Tier 3 entra en boot por defecto | Un daemon IA caído bloquea el inicio de sesión |
| Tier 4 entra en la ISO base | ISO bloated; viola el principio opt-in |

El verificador de dependencias de CI (`tools/lint/tier-deps.py`) fuerza esta regla automáticamente en cada PR.

### 1.2 Multi-arquitectura desde el día uno (ADR-0002)

**x86-64 y aarch64 son arquitecturas primarias** con paridad de features. No hay arquitectura de segunda clase.

Reglas operativas:
- Todo código compila y pasa tests en ambas antes de merge.
- Sin asunciones de `sizeof(void*)`, endianness ni ABI específica.
- Código ASM: `*/x86_64/` + `*/aarch64/` o justificación explícita de ausencia.
- ISOs separadas oficiales (`winx-x86_64.iso` y `winx-aarch64.iso`), no ISO fat multi-arch.

### 1.3 Privacidad por diseño (ADR-0003)

WinX no transmite datos del usuario. Nunca. Sin excepción.

Tres pilares:
1. **Cero telemetría**: ningún endpoint de analytics, crash reporting ni A/B testing. `WINX_TELEMETRY=OFF` hardcoded en releases.
2. **Firewall deny-all por defecto**: nftables bloquea todo el tráfico saliente salvo loopback + DoH + whitelist explícita del usuario. Auditoría tcpdump en CI por release.
3. **Inferencia IA 100% local**: winx-models (runtime llama.cpp con API compatible Ollama en `127.0.0.1:11434`), whisper.cpp y espeak-ng/Piper corren en el host. El AKI no acepta conexiones TCP/UDP/QUIC; solo UNIX socket.

### 1.4 Solo dependencias OSS aprobadas (ADR-0008)

- Licencias OSI-approved únicamente.
- Sin cláusulas "non-commercial", sin CLA exclusivos (Microsoft, Oracle).
- Sin GPL/AGPL en Tier 0 kernel-space (afectaría al binario kernel).
- LGPL solo dinámicamente enlazado (ej. JavaScriptCore en WinX-JR).

### 1.5 Builds reproducibles y firmados (ADR-0007)

- `SOURCE_DATE_EPOCH` fijado; mkosi produce ISOs byte-idénticas en dos runners independientes.
- Paquetes `.wxpkg` firmados con minisign (Ed25519).
- Claves públicas publicadas en `keys.winxos.eu` con Certificate Transparency.

---

## 2. La regla de oro de los tiers

```
Tier 0  ──depende de──►  hardware (HAL abstrae)
Tier 1  ──depende de──►  Tier 0  (syscalls NT via ntdll)
Tier 2  ──depende de──►  Tier 0 + Tier 1  (Wayland via compositor)
Tier 3  ──depende de──►  Tier 0 + Tier 1 + Tier 2 (opcional en cada servicio)
Tier 4  ──depende de──►  Tier 0..3 (según necesidad declarada en manifest)

     ←── PROHIBIDO ──←
     Ningún tier depende de un tier superior
```

Cada tier define su **superficie de API exportada** hacia arriba:

| Tier | API que expone hacia arriba |
| --- | --- |
| **Tier 0** | Syscalls NT (~450, en `syscalls.def`) + socket UNIX AKI |
| **Tier 1** | Win32 API (kernel32, user32, gdi32, advapi32…) + formato `.wxpkg` + `winxos-pkg` CLI |
| **Tier 2** | Protocolo Wayland + IPC IInterWinX (bus local) + `winx-settings-sdk` |
| **Tier 3** | API AKI MCP (40+ tools) + socket jarwinx + REST/WS JarWinX Server |
| **Tier 4** | Formato `.wxapp` + `manifest.winx.toml` |

---

## 3. Tier 0 — Kernel

> **Referencia completa**: [01_Arquitectura_Kernel.md](../../01_Arquitectura_Kernel.md) · [ADR-0009](../../decisions/ADR-0009-linux-base-and-winx-nt.md) · [ADR-0010](../../decisions/ADR-0010-aki-mcp-broker-tier0.md)
>
> **Código fuente**: `kernel/`

### 3.1 ¿Por qué este diseño?

WinX necesita:
- **Semántica NT completa** (handles, objects, IRPs, registry, SIDs/ACLs) para ejecutar apps Win32 nativamente.
- **Soporte hardware moderno** (drivers aarch64, Wayland DRM/KMS, Apple Silicon) desde el día uno.
- **Base legal impecable**: sin código propietario NT, sin leaks.

La solución: **Linux 6.18.1 LTS como base de drivers y scheduler, más WinX-NT como conjunto de módulos kernel que aportan la semántica NT**. Linux aporta el 95% de lo que un kernel moderno necesita; WinX-NT aporta el 5% diferencial de compatibilidad Win32.

### 3.2 Mapa completo del Tier 0

```
kernel/
├── linux-fork/          Linux 6.18.1 LTS + parches WinX
│   ├── arch/x86/        parches arch x86_64
│   ├── arch/arm64/      parches arch aarch64
│   ├── drivers/winx/    driver bridge AKI
│   └── patches/         .patch aplicados sobre upstream
│
├── hal/                 Hardware Abstraction Layer
│   ├── common/          hal.h + arch.h (API unificada)
│   ├── x86_64/          boot.S · apic.c · msr.c · syscall.S · pgtable.c
│   └── aarch64/         boot.S · gic.c · sysreg.c · svc.S · pgtable.c
│
├── winx-nt/             Subsistema NT (módulos kernel)
│   ├── syscalls.def     ⚠ ABI freeze v1.0
│   ├── ps/              Process Manager
│   ├── mm/              Memory Manager
│   ├── io/              I/O Manager
│   ├── ob/              Object Manager
│   ├── config/          Registry Manager (hives .regf)
│   ├── se/              Security Reference Monitor
│   ├── ex/              Executive (atom tables, callbacks, mutex)
│   └── tests/           gtest unit tests
│
└── aki/                 AI Kernel Interface (broker→userspace `winx-akid`, ADR-0071)
    ├── src/
    │   ├── broker.rs    MCP Broker JSON-RPC 2.0
    │   ├── perms.rs     motor permisos deny-all
    │   ├── dispatch.rs  enrutador de tool calls
    │   ├── audit.rs     log BLAKE2s hash-chain
    │   ├── ipc/         UNIX socket + proto MCP
    │   └── tools/       11 módulos, 43 tools
    └── tests/
```

### 3.3 HAL — Hardware Abstraction Layer

La HAL es mínima y propia. Solo abstrae lo que el kernel necesita para ser portable:

| Función HAL | x86-64 | aarch64 |
| --- | --- | --- |
| Entry point firmware | UEFI/BIOS → `boot.S` | UEFI/U-Boot → `boot.S` |
| Gestor de interrupciones | Local APIC + IOAPIC | GICv3/GICv4 |
| Acceso a registros CPU | MSR (`msr.c`) | System registers (`sysreg.c`) |
| Tabla de páginas | 4-level/5-level (`pgtable.c`) | VMSAv8-64 48-bit VA (`pgtable.c`) |
| Interfaz de syscall | `syscall`/`sysret` | `svc #0` / `eret` |

**Syscall ABI**: los números de syscall NT son idénticos entre arquitecturas; solo cambia la instrucción de invocación y los registros de paso de argumentos. La tabla maestra vive en `kernel/winx-nt/syscalls.def`.

### 3.4 Linux Fork

Linux 6.18.1 LTS forkeado con parches WinX:

| Parche | Descripción |
| --- | --- |
| `0001-winx-nt-syscall-table.patch` | Tabla de syscalls NT paralela a la tabla POSIX |
| `0002-winx-aki-module-hook.patch` | Hooks de carga del módulo AKI |
| `...` | Parches adicionales de integración |

**Lo que no se toca** en el fork de Linux (cuando es posible):
- Scheduler (CFS + EEVDF).
- VFS (Virtual File System).
- Stack de red (netfilter, nftables).
- Drivers hardware (USB, PCI, NVMe, AHCI, GPU DRM/KMS).
- IPC mecanismos Linux (pipes, sockets, futex).

### 3.5 WinX-NT — Subsistema NT

WinX-NT implementa la semántica de NT6 (Vista+) como módulos kernel que se apoyan sobre primitivas Linux. La implementación es **clean-room**: basada en la referencia de ReactOS (GPL 2.0), no en código propietario de Microsoft.

#### 3.5.1 Process Manager (PM)

```
EPROCESS  ←──────────── mapeado a ──────────────► task_struct Linux
ETHREAD   ←──────────── mapeado a ──────────────► thread_info Linux
```

- Procesos, threads, jobs, sesiones NT.
- Estados: `Initialized` → `Ready` → `Running` → `Standby` → `Waiting` → `Terminated`.
- Priority inversion prevention (mutex NT semantics).
- Process isolation: cada EPROCESS tiene handle table propia (via OB).

**Estado en v1.0**: implementación funcional para arranque y ejecución de apps Win32 básicas. Job objects y sesiones completas: v1.x.

#### 3.5.2 Memory Manager (MM)

- Section objects: archivos proyectados en memoria (base de PE loader y DLLs compartidas).
- Working sets por proceso.
- VAD trees (Virtual Address Descriptors): describen el espacio de direcciones de cada proceso.
- Large Pages: 2 MB (x86-64) + 2 MB/1 GB (aarch64).
- Demand paging sobre el paginador de Linux.

**Estado en v1.0**: funcional para carga PE y heap NT. Copy-on-write, demand paging y section sharing: v1.x.

#### 3.5.3 I/O Manager (IO)

- IRPs (I/O Request Packets) sintéticos sobre el VFS de Linux.
- Device objects y driver objects en el namespace NT.
- File objects con semántica NT: sharing modes, byte-range locking, completion ports.
- IRQL emulado en software: `PASSIVE_LEVEL`, `APC_LEVEL`, `DISPATCH_LEVEL`.
- Sin WDM/KMDF en v1.0: drivers Windows nativos no son compatibles (requiere wrapper, planificado v1.x+).

**Estado en v1.0**: IRPs funcionales para operaciones de archivo vía VFS. Drivers legacy Windows: no soportados en v1.0.

#### 3.5.4 Object Manager (OB)

- Namespace global: `\??` · `\Device` · `\Driver` · `\GLOBAL??` · `\REGISTRY`.
- Tipos de objeto: Process, Thread, Event, Mutex, Semaphore, Section, File, Key, Token.
- Handle tables por proceso con reference counting.
- Inheritance y duplication de handles entre procesos.

#### 3.5.5 Registry Manager (CM)

- Hives en formato `regf` (compatible con Windows NT desde NT4).
- Hives del sistema: `HKLM\SYSTEM`, `HKLM\SOFTWARE`, `HKLM\SAM`, `HKLM\SECURITY`.
- Hive de usuario: `HKCU` → `~/.winx-registry/NTUSER.DAT`.
- Almacenados en `/var/winx/registry/` y montados en el namespace NT como `\REGISTRY\`.
- Acceso desde userspace vía `advapi32.dll` → `ntdll.dll` → syscalls NT Registry.

#### 3.5.6 Security Reference Monitor (SE/SRM)

- SIDs (Security Identifiers) para usuarios y grupos.
- ACLs (Access Control Lists) en objetos NT.
- Tokens de acceso por proceso/thread.
- Puente SID ↔ UID/GID POSIX para compatibilidad con herramientas Linux (`ls -l`, `stat`, `chown`).
- `lsass.exe` (Tier 1) implementa la política de seguridad de alto nivel; SRM valida las decisiones en kernel.

### 3.6 AKI — AI Kernel Interface

Módulo kernel independiente escrito en Rust (`no_std`). Expone un servidor MCP (Model Context Protocol, JSON-RPC 2.0) sobre un UNIX socket.

```
/run/winx/aki.sock  (0660 root:winx)
         │
    AKI Broker
    ├── perms.rs   deny-all default; matriz agente×tool
    ├── dispatch.rs  enruta tool call → implementación concreta
    ├── audit.rs   hash-chain BLAKE2s + firma Ed25519 en audit log
    └── tools/     43 tools en 11 categorías
```

**Principios inmutables del AKI**:
- UNIX socket únicamente (sin TCP/UDP/QUIC en el binario).
- Default deny-all: sin configuración, ninguna tool responde.
- Audit log append-only (`chattr +a`) con hash-chain inmutable.
- El kernel arranca sin AKI. `rmmod aki` es seguro y deja el sistema funcional.

> Documentación completa: [AKI_Developer_Guide.md](../aki/AKI_Developer_Guide.md)

### 3.7 Estado del Tier 0 — qué hay y qué falta

| Componente | Estado actual | Qué falta para v1.0 |
| --- | --- | --- |
| HAL x86-64 | ✅ Scaffolding completo (`.S`, `.c`) | Integración de prueba real en QEMU |
| HAL aarch64 | ✅ Scaffolding completo | Integración de prueba real en QEMU |
| Linux fork | 🟡 Definido (parches documentados) | Clonar Linux 6.18.1 LTS + aplicar parches |
| WinX-NT PM | 🟡 Arquitectura definida, stubs | Implementación completa, tests gtest |
| WinX-NT MM | 🟡 Arquitectura definida, stubs | Section objects, VAD funcional |
| WinX-NT IO | 🟡 Arquitectura definida, stubs | IRPs sobre VFS Linux |
| WinX-NT OB | 🟡 Arquitectura definida, stubs | Handle tables, namespace NT |
| WinX-NT CM | 🟡 Arquitectura definida, stubs | Parser `regf`, mount hives |
| WinX-NT SE | 🟡 Arquitectura definida, stubs | SID/ACL, puente POSIX |
| AKI (`winx-akid`) | 🟡 12 tools reales boot-verificadas / 31 ENOSYS (rc12) | Completar primitivas C; broker en userspace (ADR-0071) |
| Syscall ABI | ✅ `syscalls.def` definido (ABI freeze) | Implementación de los ~450 syscalls |

**Leyenda**: ✅ completo · 🟡 scaffolding / diseño definido, implementación pendiente · ❌ no comenzado

---

## 4. Tier 1 — Sistema Base

> **Referencia completa**: [02_Sistema_Base.md](../../02_Sistema_Base.md)
>
> **Código fuente**: `subsystems/`

El Tier 1 es el **userspace mínimo** que convierte un kernel en un sistema utilizable. No requiere GUI. Un sistema con solo Tier 0 + Tier 1 puede funcionar en modo servidor, TTY o instalador.

### 4.1 Cadena de arranque del userspace

```
Firmware (UEFI/BIOS/U-Boot)
         │
         ▼
Bootloader (GRUB2 / systemd-boot)
         │
         ▼
Kernel WinX (Linux 6.18.1 LTS + módulos WinX-NT)
         │
         ▼
initramfs  (mkosi; monta raíz, carga drivers esenciales)
         │
         ▼
winxos-init  ──── PID 1 ────────────────────────────────────────┐
         │                                                      │
         ├──► Monta /proc, /sys, /dev, /run                    │
         ├──► Carga hives de registro NT (SYSTEM, SOFTWARE)    │
         ├──► Lanza lsass.exe    (SRM + autenticación)         │
         ├──► Lanza services.exe (Service Control Manager)     │
         ├──► Lanza csrss.exe    (Win32 subsystem server)      │
         └──► Sesión de login (TTY o → Tier 2)                 │
                                                               │
         winxos-init supervisa y reinicia procesos críticos ◄───┘
```

### 4.2 Componentes del Tier 1

#### winxos-init (PID 1)

PID 1 propio escrito en Rust. **No** usa systemd como PID 1 (decisión arquitectónica: NT no tiene "units").

Responsabilidades:
- Montaje del sistema de archivos virtual.
- Carga de hives de registro desde `/var/winx/registry/`.
- Secuenciación de servicios críticos: `lsass` → `services` → `csrss`.
- Supervisión: reinicia servicios críticos si caen.
- Modo recovery (single-user).

systemd queda disponible como gestor de servicios Linux opcionales, pero no es PID 1 en WinX.

#### lsass.exe (Local Security Authority)

Implementación propia. Gestiona:
- Autenticación local (contraseñas + tokens NT).
- Emisión de tokens de acceso para sesiones.
- SAM (Security Account Manager): base de datos local de cuentas.
- Política de seguridad local (LSA Policy).

#### services.exe (Service Control Manager, SCM)

Escrito en Rust. Equivalente al SCM de NT:
- Gestiona el ciclo de vida de servicios Win32.
- Tipos: `WIN32_OWN_PROCESS`, `WIN32_SHARE_PROCESS`, `KERNEL_DRIVER` (via WinX-NT).
- Dependencias entre servicios y orden de arranque.
- Integra con `EventLog` para logs de servicio.
- API de control: `StartService`, `StopService`, `QueryServiceStatus`.

#### csrss.exe (Client/Server Runtime Subsystem)

Fusión de Wine `wineserver` + ReactOS `csrss/csrsrv/`. Atiende llamadas LPC desde apps Win32 para:
- Creación de procesos Win32 (extiende `NtCreateProcess`).
- Gestión de consolas (Win32 Console API).
- Mensajería de ventanas (con `user32`).
- Notificaciones de shutdown.

#### winx-libc (glibc 2.40 fork)

Fork de **glibc 2.40** (no musl, justificado por compatibilidad Wine y NSS completo). Cambios WinX:
- Deshabilitada integración `nscd`.
- Path layout adaptado a `/usr/winx/`.
- Compilada `--enable-stack-protector=strong`.

#### ntdll.dll + DLLs Win32

`ntdll.dll` es el único puente entre userspace y el kernel. Ninguna otra DLL hace syscalls NT directamente.

```
App Win32 → kernel32.dll → ntdll.dll → syscall/svc → WinX-NT (kernel)
```

| DLL | Base | Función |
| --- | --- | --- |
| `ntdll.dll` | Wine + ReactOS | Syscall stubs + PE loader |
| `kernel32.dll` | Wine 11 | API Win32 base (CreateFile, CreateProcess…) |
| `user32.dll` | Wine 11 | UI primitives (mensajes, ventanas, input) |
| `gdi32.dll` | Wine 11 | Graphics Device Interface |
| `advapi32.dll` | Wine 11 | Registry + SCM + SRM API |
| `ole32.dll` | Wine 11 | COM in-process básico |
| `uxtheme.dll` | ReactOS | Motor de temas `.msstyles` |

Política de upstream: los parches portables se envían a Wine; los parches WinX-specific se mantienen en el fork.

#### winxos-pkg

Gestor de paquetes offline-first escrito en Rust. Formato `.wxpkg`:

```
nombre-version-arch.wxpkg
├── manifest.toml      metadatos + dependencias + scripts
├── content.tar.zst    archivos del paquete
└── signature.minisig  firma minisign Ed25519 del maintainer
```

Verifica firmas minisign en cada instalación. Soporta repos múltiples. Offline-first: no contacta la red sin acción explícita del usuario.

#### winx-cmd

Shell CLI compatible con `cmd.exe` (NT). Base: ReactOS `base/shell/cmd/`. Con tab completion y editing avanzado.

**PowerShell** no está en Tier 1; se instala como addon Tier 4.

### 4.3 Estado del Tier 1 — qué hay y qué falta

| Componente | Estado | Qué falta para v1.0 |
| --- | --- | --- |
| `winxos-init` | 🟡 Arquitectura definida | Implementación Rust completa |
| `lsass.exe` | 🟡 Arquitectura definida | SAM, LSA Policy, autenticación |
| `services.exe` | 🟡 Arquitectura definida | SCM completo, dependencias de servicios |
| `csrss.exe` | 🟡 Arquitectura definida | LPC, consolas, shutdown |
| `winx-libc` | ❌ No iniciado | Clonar glibc 2.40, aplicar parches WinX |
| `ntdll.dll` | ❌ No iniciado | Fork Wine, adaptar syscall stubs a WinX-NT |
| `kernel32.dll` + DLLs | ❌ No iniciado | Fork Wine 11, eliminar Wine server deps |
| `winxos-pkg` | 🟡 Formato definido | Implementación Rust, descarga + verificación |
| `winx-cmd` | ❌ No iniciado | Fork ReactOS cmd, adaptación paths NT |
| `winxos-update` | 🟡 Arquitectura definida | Implementación daemon offline-first |
| `winxos-installer` | 🟡 Arquitectura definida | TUI ratatui + modo GUI web (React+MUI sobre winx-jr) |

---

## 5. Tier 2 — Desktop

> **Referencia completa**: [03_Desktop_y_Servicios.md](../../03_Desktop_y_Servicios.md) (sección Tier 2)
>
> **Código fuente**: `apps/desktop/`

El Tier 2 es el entorno gráfico esencial de WinX. Es Wayland-native. No asume ningún servicio IA (Tier 3). Un sistema Tier 0+1+2 es un escritorio completo y funcional sin IA.

### 5.1 Compositor — winxos-compositor

| Aspecto | Valor |
| --- | --- |
| Base | greenfield sobre **wlroots 0.20.x + SceneFX 0.5** (consumido como librería, sin fork propio) |
| Protocolo | Wayland nativo + XWayland (apps X11 legacy) |
| Lenguaje | C++20 |
| GPU backend | **Vulkan-first** (wlr_vk_renderer), fallback GLES2, DRM/KMS (Linux) |
| Arquitecturas | x86-64 + aarch64 |
| ADR | [ADR-0026](../../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md) |

Características principales:
- HiDPI nativo (escalado fraccional 1.0–3.0x).
- Multi-monitor con disposición NT-compatible (coordenadas absolutas de pantalla).
- Composición HDR (donde la GPU lo soporta).
- Integración UxTheme para decoración de ventanas en estilo NT.
- XWayland embedded para apps X11/Win32 legacy.

Flujo de renderizado:
```
App Win32 → gdi32.dll/user32.dll → csrss.exe (Win32 server)
         │                              │
         │                         Wayland protocol
         │                              │
         └──────────────────────► winxos-compositor
                                        │
                                   DRM/KMS (Linux)
                                        │
                                      GPU/display
```

### 5.2 WinX UxTheme Engine

Motor de temas visual del sistema. Formato `.msstyles` compatible con Windows XP/7/10.

- Skins incluidos en ISO: `WinX-Classic`, `WinX-Modern`, `WinX-Dark`.
- SDK: `winx-theme-sdk` (disponible en Tier 1) para crear temas de terceros.
- Editable desde WinX Settings → Apariencia.

### 5.3 Open-Shell (Menú Inicio + Taskbar)

Fork de **Open-Shell** (MIT) como shell de escritorio. WinX añade:
- Integración nativa con `winxos-pkg` (búsqueda + instalación de apps desde el menú).
- Notification area conectada a `EventLog`.
- Hotkey configurable para invocar JarWinX Shell (Win+A por defecto).
- Skin sincronizado con el tema UxTheme activo.

### 5.4 WinX Settings

Panel de control unificado, la aplicación flagship del escritorio. React 18 + MUI v6 + TypeScript (strict) sobre winx-jr (ADR-0032).

```
WinX Settings
├── Apariencia       Temas .msstyles, fondo, fuentes, cursor, efectos
├── Pantalla         Resolución, escalado, multi-monitor, HDR, color profile
├── Sistema          Info HW, rendimiento, gestión memoria, IRQL viewer
├── Red              NICs, Wi-Fi, VPN, DNS-over-HTTPS (Unbound local)
├── Privacidad       Telemetría (siempre OFF, no editable), permisos cámara/mic/audio
├── IA / MCP         Modelos winx-models instalados, agentes AKI, permisos por tool MCP
├── Usuarios         Cuentas locales, SIDs, ACL de grupos
├── Servicios        SCM browser (services.exe), start/stop servicios
├── Almacenamiento   Particiones, montajes NT \??\, S.M.A.R.T., quotas
├── Energía          Perfil de energía, suspend/hibernate, batería
└── Tweak Center     Servicios desactivables, opciones de boot, Wine prefix manager
```

Arquitectura modular: cada sección es un plugin `.so` cargado dinámicamente. SDK para plugins de terceros.

### 5.5 JarWinX Files

Gestor de archivos. **Greenfield React 18 + MUI v6 + TypeScript sobre winx-jr** (MIT). No es un fork de ninguna aplicación externa.

- Acceso transparente a paths NT (`\??\C:\`) y POSIX (`/home/usuario`).
- Vistas: Iconos, Detalles, Mosaicos, Columnas.
- Índice de búsqueda local con Tantivy (Rust).
- Integración winx-terminal + JarWinX Shell (clic derecho → "preguntar a IA sobre este archivo").
- ADR: [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)

### 5.6 winx-terminal

Terminal del sistema. React 18 + MUI v6 + xterm.js v5 sobre `winx-jr` (ADR-0059, retira el fork de `foot`).

- Profiles: cmd.exe, bash, PowerShell Core (si instalado).
- Renderer GPU-accelerated (Wayland nativo).
- Panel lateral JarWinX Shell embebido (Tier 3, toggle Ctrl+Shift+A — deshabilitado si JarWinX Shell no está instalado).
- ADR: [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)

### 5.7 WinX Task Manager

Fork de **ReactOS taskmgr**. Pestañas:
- Procesos, Rendimiento, Historial, Detalles, Servicios.
- Pestaña **IA**: modelos winx-models cargados en VRAM, tokens/s, agentes MCP activos (solo visible con Tier 3 instalado).

### 5.8 Applets esenciales

| Applet | Base | Función |
| --- | --- | --- |
| `notepad` | ReactOS | Editor de texto |
| `calc` | ReactOS | Calculadora científica |
| `mspaint` | ReactOS | Editor gráfico básico |
| `regedit` | ReactOS | Editor de registro NT |
| `wordpad` | ReactOS | Editor RTF |
| `winx-charmap` | propio | Mapa de caracteres Unicode |
| `winx-snipping` | propio | Captura de pantalla |

### 5.9 Estado del Tier 2 — qué hay y qué falta

| Componente | Estado | Qué falta para v1.0 |
| --- | --- | --- |
| `winxos-compositor` | 🟡 Arquitectura definida | Implementación greenfield C, integración wlroots 0.20.x + SceneFX 0.5 |
| `winx-uxtheme` | 🟡 Diseño definido | Fork ReactOS uxtheme, 3 skins |
| Open-Shell | ❌ No iniciado | Fork, adaptación WinX-NT, skins |
| WinX Settings | 🟡 Secciones definidas | Implementación React+MUI sobre winx-jr; secciones como módulos React (ADR-0032) |
| JarWinX Files | ❌ No iniciado | Implementación greenfield React+MUI sobre winx-jr, namespace NT (ADR-0034) |
| winx-terminal | 🟡 React+MUI+xterm.js (ADR-0059) | Perfiles, PTY vía AKI, panel JarWinX Shell |
| WinX Task Manager | ❌ No iniciado | Fork ReactOS taskmgr, pestaña IA |
| Applets (notepad…) | ❌ No iniciado | Fork ReactOS, compilación WinX |

---

## 6. Tier 3 — Servicios

> **Referencia completa**: [03_Desktop_y_Servicios.md](../../03_Desktop_y_Servicios.md) (sección Tier 3)
>
> **Código fuente**: `apps/services/`

Los servicios Tier 3 son **daemons opcionales**. Ninguno bloquea el arranque del sistema ni del escritorio. Se activan en `WinX Settings → Servicios` o via `winxos-pkg install`.

Cada servicio Tier 3 expone sus capacidades al sistema a través del AKI (registrando tools MCP propias o habilitando categorías de tools existentes).

### 6.1 JarWinX Shell — El asistente IA del sistema

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-shell` |
| Base | fork **opencode** (MIT) |
| Backend LLM | winx-models (runtime local llama.cpp + shim con API compatible Ollama en `127.0.0.1:11434`) |
| Modelos default | Qwen2.5 0.5B (light) · Qwen2.5 1.5B (large/drafting) · SmolLM2-360M — todos horneados en la ISO (baked-in) |
| UI | terminal-mode + panel embebido en winx-terminal |
| Conexión AKI | `/run/winx/aki.sock` |
| Voz | opcional, requiere `winx-speech` |

El runtime LLM que sirve estos modelos es **winx-models** (ver §6.10): un servidor estático llama.cpp (`winx-llama-server`, loopback `:11435`) más un shim Python (`winx-models-serve`) que expone una API compatible con Ollama en `http://127.0.0.1:11434`, de modo que el `OllamaClient` de JarWinX Shell funciona sin cambios. Los modelos vienen horneados en la ISO. Detalle en §6.10.

JarWinX Shell no es un chatbot: es un **agente que ejecuta acciones reales** en el sistema operativo a través del AKI. Implementa el patrón ReAct (Reasoning + Acting): el LLM razona qué tool invocar, la invoca, observa el resultado y continúa razonando.

Modos de uso:
```bash
jarwinx ask "cuánta RAM libre tengo"          # pregunta rápida
jarwinx do "instala Firefox y configúralo"    # tarea con ejecución
jarwinx code --file App.tsx "añade dark mode" # pair-programming
jarwinx chat                                  # sesión interactiva
```

> Documentación completa del agente IA: [AKI_Developer_Guide.md §7](../aki/AKI_Developer_Guide.md)

### 6.2 WinX Speech

| Aspecto | Valor |
| --- | --- |
| Binario | `winx-speech` (daemon) |
| STT | whisper.cpp (MIT) — Whisper tiny/base/small/medium |
| TTS | Piper (MIT) — voces neuronales `es_ES-davefx-*`, `en_US-*` |
| Wake word | "Hola JarWinX" (es) / "Hey JarWinX" (en) — whisper.cpp tiny.en |
| Socket | `/run/winx/jarwinx.sock` |
| AKI tools | `speech.tts`, `speech.stt`, `speech.list_voices` |

**Estado en v1.0**: STT y TTS on-demand funcionales. Wake word ("Hola JarWinX") se añade en v1.2 (ADR-0012).

### 6.3 WinX-JR — JavaScript/TypeScript Runtime

| Aspecto | Valor |
| --- | --- |
| Binario | `winx-jr` |
| Base | fork **Bun** (MIT) |
| Motor JS | JavaScriptCore (WebKit, LGPL 2.1 — enlazado dinámicamente) |
| Targets de build | `winx-x86_64`, `winx-aarch64`, `browser` (JarWinX Server) |
| Formato output | `.wxapp` single-file (native) o bundle estático (web) |

WinX-JR es el runtime de las aplicaciones nativas `.wxapp`. Produce binarios autocontenidos que incluyen el runtime WinX-JR, el bundle JS/TS compilado y los assets.

```bash
winx-jr build --target winx-x86_64    # binario nativo x86-64
winx-jr build --target winx-aarch64   # binario nativo ARM64
winx-jr build --target browser        # bundle para JarWinX Server
winx-jr run ./mi-app.wxapp            # ejecutar app nativa
winx-jr dev                           # servidor de desarrollo con hot-reload
```

> Documentación completa de desarrollo `.wxapp`: [wxapp_Developer_Guide.md](../developer/wxapp_Developer_Guide.md)

### 6.4 JarWinX Server — Acceso remoto por navegador

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-serverd` |
| Stack | Axum 0.8 + tokio-rustls (Rust) |
| Puerto | 8899 (TLS obligatorio) |
| Autenticación | PAM local + JWT Ed25519 |
| Apps servidas | `.wxapp` compiladas con `--target browser` |
| AKI bridge | WebSocket `/api/aki` con whitelist adicional |

JarWinX Server permite acceder al escritorio WinX desde cualquier navegador moderno, sin instalar cliente. Las apps `.wxapp` se sirven como bundles web estáticos con un bridge WebSocket al AKI local.

**Deshabilitado por defecto**. Solo para localhost/LAN; no está diseñado para exposición a internet directa.

> Documentación completa: [09_JarWinX_Server.md](../../09_JarWinX_Server.md)

### 6.5 JarWinX Meet

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-meetd` (daemon) + UI `.wxapp` |
| Función | Videoconferencia local + transcripción IA + RAG de documentos |
| Integración | AKI tools (`speech.stt` + `ai.chat` + `fs.search`) |

Caso de uso IA avanzado: transcribe la reunión en tiempo real con whisper.cpp, hace RAG en documentos locales y ofrece sugerencias contextuales al usuario.

> Documentación completa: [ADR-0034](../../decisions/ADR-0034-jarwinx-meet.md)

### 6.6 JarWinX Mesh (v1.3)

Federación inter-equipo del AKI. Permite que el JarWinX Shell de un equipo WinX invoque tools del AKI de otro equipo en la misma red, con mTLS + Noise Protocol y audit log en ambos equipos.

**Deshabilitado por defecto**. Requiere configuración explícita por peer y por capability.

### 6.7 WinX Firewall GUI

Interfaz gráfica para gestionar las reglas nftables del firewall deny-all. Integra con AKI tools `net.firewall.*`.

### 6.8 WinX Store (cliente GUI)

Cliente GUI (React+MUI sobre winx-jr) para el WinX Store. Permite buscar, instalar y actualizar paquetes `.wxpkg` sin usar la terminal. La CLI `winxos-pkg` es Tier 1; la GUI es Tier 3.

### 6.9 JarWinX Flow (v1.x)

Motor no-code de automatización de tareas (ADR-0027). Alternativa WinX al n8n (rechazado por licencia fair-code). Orquesta tools MCP en flujos visuales. Planificado para después de v1.0.

### 6.10 winx-models — Runtime LLM local (llama.cpp)

`winx-models` es el runtime que ejecuta los modelos de lenguaje que consumen JarWinX Shell, JarWinX Meet y las apps `.wxapp` vía la tool `ai.*` del AKI. Dos piezas:

| Pieza | Función |
| --- | --- |
| `winx-llama-server` | Servidor estático llama.cpp (loopback `:11435`, API OpenAI). Build self-contained (~12 MB) vía `apps/winx-models/build-server.sh` (cmake estático, `-DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DLLAMA_CURL=OFF`). |
| `winx-models-serve` | Shim Python que traduce y expone una **API compatible con Ollama en `http://127.0.0.1:11434`** (`/api/tags`, `/api/chat` stream y no-stream), de modo que el `OllamaClient` existente funciona sin cambios. |

- **Catálogo** (`apps/winx-models/catalog.json`, fuente de verdad): Qwen2.5 0.5B (~469 MB), Qwen2.5 1.5B (~1066 MB, default drafting) y SmolLM2-360M — todos Apache-2.0 (Llama excluido por no-OSI). Cada entrada fija `sha256`, `min_ram_gb` y `baked` (horneado en la ISO). `model_dir = /var/lib/winx/models`.
- **CLI `winx-models`**: `list` (+`--json`), `pull <id>` (descarga + verificación sha256), `path <id>` y `default` (RAM-consciente: lee `/proc/meminfo` y elige el mayor modelo cuyo `min_ram_gb` quepa).
- **Servicio** `winx-models.service` (systemd, opt-in): `IPAddressDeny=any` + loopback, `ExecStart=/usr/local/bin/winx-models-serve`.
- Los modelos vienen **horneados en la ISO**: no requieren descarga; se copian a disco al instalar.

> Referencia canónica de desarrollo (catálogo, CLI, cómo añadir un modelo, bridge `ai.*`): [wxapp_Developer_Guide.md §9.4](../developer/wxapp_Developer_Guide.md).

### 6.11 Estado del Tier 3 — qué hay y qué falta

| Componente | Estado | Qué falta para v1.0 |
| --- | --- | --- |
| `jarwinx-shell` | 🟡 Arquitectura definida | Fork opencode, bindings WinX-NT, ReAct loop |
| `winx-speech` (STT/TTS) | ❌ No iniciado | Fork whisper.cpp + Piper, socket IPC |
| Wake word "Hola JarWinX" | ❌ No iniciado | v1.2 (ADR-0012) |
| `winx-jr` | 🟡 Arquitectura definida | Fork Bun, targets WinX, compilador `.wxapp` |
| `jarwinx-serverd` | 🟡 Arquitectura definida | Axum, auth PAM, AKI WebSocket bridge |
| `jarwinx-meetd` | 🟡 ADR-0010 aprobado | Implementación completa |
| `jarwinx-mesh` | 🟡 ADR pendiente | v1.3 post-release |
| WinX Firewall GUI | ❌ No iniciado | App React+MUI sobre winx-jr + integración nftables vía host nativo |
| WinX Store GUI | ❌ No iniciado | cliente React+MUI sobre winx-jr, búsqueda, ratings |
| JarWinX Flow | 🟡 ADR-0027 propuesto | v1.x post-release |

---

## 7. Tier 4 — Addons

> **Referencia completa**: [04_Aplicaciones_Addons.md](../../04_Aplicaciones_Addons.md)
>
> **Manifiestos**: `addons/`

Los addons son **paquetes `.wxpkg` instalables desde el WinX Store**. No forman parte de la ISO base. El usuario elige qué instala. Cada addon declara su tier mínimo requerido, arquitecturas soportadas y, opcionalmente, las tools MCP que añade al sistema.

### 7.1 Catálogo oficial v1.0

| Addon | Categoría | Licencia | x86-64 | aarch64 | Tier req. |
| --- | --- | --- | --- | --- | --- |
| VSCodium | Desarrollo | MIT | ✅ | ✅ | 2 |
| LibreOffice | Productividad | MPL-2.0/LGPL | ✅ | ✅ | 2 |
| MarkText | Productividad | MIT | ✅ | ✅ | 2 |
| JarWinX Tweaks | Utilidades | MIT | ✅ | ⚠️ FEX | 2 |
| Firefox ESR | Navegador | MPL-2.0 | ✅ | ✅ | 2 |
| GIMP | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| Inkscape | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| Krita | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| OBS Studio | Multimedia | GPL-2.0 | ✅ | ✅ | 2 |
| VLC | Multimedia | GPL-2.0/LGPL | ✅ | ✅ | 2 |
| Thunderbird | Productividad | MPL-2.0 | ✅ | ✅ | 2 |
| KeePassXC | Seguridad | GPL-2.0+ | ✅ | ✅ | 2 |
| Wireshark | Red | GPL-2.0 | ✅ | ✅ | 2 |
| Syncthing | Red | MPL-2.0 | ✅ | ✅ | 1 |
| PowerShell Core 7 | Desarrollo | MIT | ✅ | ✅ | 1 |
| Git | Desarrollo | GPL-2.0 | ✅ | ✅ | 1 |
| OpenSSH | Red | BSD | ✅ | ✅ | 1 |
| OpenCode Agents | IA | MIT | ✅ | ✅ | 3 |
| Zabbix Agent | Monitorización | GPL-2.0 | ✅ | ✅ | 1 |

**Leyenda**: ✅ nativo · ⚠️ FEX-Emu (emulación x86-64 sobre ARM64)

**Excluidos explícitamente** del catálogo oficial:
- **n8n**: licencia fair-code (no OSI-approved) — evaluado y rechazado (ADR-0001, ADR-0008).
- **Nmap**: licencia NPSL (no OSI-approved).
- **Ladybird Browser**: pre-alpha, sin HTML5 completo — diferido a v1.x+.

### 7.2 Formato `.wxapp` vs `.wxpkg`

| Formato | Descripción | Instalación |
| --- | --- | --- |
| `.wxpkg` | Paquete binario clásico (binarios, libs, assets) | `winxos-pkg install` |
| `.wxapp` | App TypeScript/React compilada con WinX-JR | `winx-jr run` o WinX Store |

Las apps `.wxapp` se distribuyen también como `.wxpkg` para el Store; el paquete envuelve el `.wxapp` binary con el manifest de distribución.

---

## 8. Infraestructura externa

> **Referencia completa**: [07_WinX_StoreAndUpdate.md](../../07_WinX_StoreAndUpdate.md)

La infraestructura de distribución no es un tier WinX: vive en repos hermanos, desplegados en VPS Ubuntu. Los contratos de API son **congelados v1** (OpenAPI 3.1) y los clientes WinX (`winxos-pkg`, `winxos-update`, `winxos-store`) los consumen como contratos inmutables.

| Servicio | Repo hermano | URL pública | Función |
| --- | --- | --- | --- |
| WinX Store Server | `winx-store-server` | `store.winxos.eu` | Catálogo de paquetes, búsqueda, descarga |
| WinX Update Server | `winx-update-server` | `update.winxos.eu` | Canal de actualizaciones del sistema |
| CDN | — | `cdn.winxos.eu` | Distribución de ISOs y `.wxpkg` grandes |
| Key Server | — | `keys.winxos.eu` | Claves públicas minisign de maintainers |

**Regla**: los agentes IA no pueden modificar estos contratos sin aprobación humana.

---

## 9. Capas transversales del sistema

### 9.1 Multi-arquitectura end-to-end

Cada componente del sistema existe en dos sabores binarios:

```
Componente ──► build x86_64 ──► winx-x86_64.iso
           └─► build aarch64 ─► winx-aarch64.iso
```

Apps Win32 en ARM64 (cuando no hay binario nativo ARM64):

```
App Win32 x86-64 (binario)
         │
    FEX-Emu (LGPL)           ← emulador JIT x86-64 → ARM64
         │
    Wine ARM64 nativo         ← capa de compatibilidad Win32
         │
    WinX-NT (aarch64)
```

Overhead FEX-Emu: ~30% en cargas CPU-bound, ~10% en I/O-bound. Aceptable hasta que existan binarios ARM64 nativos de las apps.

### 9.2 Privacidad como capa transversal

La privacidad no es un componente; es una restricción que aplica a todos los tiers:

```
nftables (deny-all)
         │  solo permite:
         ├─► loopback (lo)
         ├─► DNS-over-HTTPS → Unbound (local, puerto 853)
         ├─► store.winxos.eu, update.winxos.eu, cdn.winxos.eu (solo cuando usuario inicia acción)
         └─► hosts whitelisted por usuario (via AKI net.firewall.allow)

AKI audit log ←── toda acción IA queda registrada aquí (append-only)

WINX_TELEMETRY=OFF ←── hardcoded en releases oficiales (imposible activar sin recompilar)
```

### 9.3 Sistema de build

| Herramienta | Uso |
| --- | --- |
| GCC 13 | Kernel C (Linux fork, HAL) |
| Clang/LLVM 18 | C++ (WinX-NT; las apps GUI son TypeScript/React+MUI sobre winx-jr), cross-compile aarch64 |
| Rust 1.79+ (edition 2021) | AKI, winxos-init, services.exe, winxos-pkg, winxos-update |
| Zig 0.13 | Parte del toolchain WinX-JR (fork Bun) |
| llvm-mingw | Cross-compile para targets PE (apps Win32 nativas) |
| mkosi | Build reproducible de ISOs (`SOURCE_DATE_EPOCH` fijado) |
| minisign | Firma de paquetes y releases |
| Bun | Desarrollo de apps `.wxapp` (TypeScript/React) |

### 9.4 IPC inter-componentes

Los componentes WinX se comunican mediante mecanismos bien definidos, sin acoplamiento arbitrario:

| Mecanismo | Usado por |
| --- | --- |
| Syscalls NT (via ntdll) | Apps Win32 → WinX-NT kernel |
| LPC (Local Procedure Call) | Apps Win32 → csrss.exe |
| Wayland Protocol | Apps GUI → winxos-compositor |
| UNIX socket MCP | Agentes IA → AKI |
| InterWinX bus | Apps .wxapp ↔ Apps .wxapp (IPC de alto nivel) |
| REST/WebSocket (localhost) | Browser → JarWinX Server → AKI |

> Documentación del bus IPC de apps: [08_InterWinX_com.md](../../08_InterWinX_com.md)

---

## 10. Cadena de boot completa — del firmware a la app

```
1. FIRMWARE
   UEFI / BIOS / U-Boot detecta el dispositivo de boot

2. BOOTLOADER
   GRUB2 o systemd-boot carga el kernel WinX + initramfs
   (EFI shim para Secure Boot en x86-64)

3. KERNEL WinX (Tier 0)
   HAL inicializa: MMU, interrupciones, timers
   Linux 6.18.1 LTS: inicializa scheduler, VFS, red, drivers
   WinX-NT módulos: PM, MM, IO, OB, CM, SE se registran
   [opcional] AKI: modprobe aki → /run/winx/aki.sock disponible

4. INITRAMFS (mkosi-generated)
   Monta /proc, /sys, /dev
   Detecta y monta raíz del sistema
   Carga módulos de drivers adicionales
   Pasa control a winxos-init

5. winxos-init (PID 1) — Tier 1
   Monta /var/winx/registry → carga hives NT (SYSTEM, SOFTWARE)
   Lanza: lsass.exe → services.exe → csrss.exe
   Inicia servicios Tier 1 registrados en SCM

6. SESIÓN DE USUARIO
   Login: TTY (modo headless) o → Tier 2
   [Si Tier 2] winxos-compositor arranca (Wayland)
   Open-Shell carga (menú inicio + taskbar)
   Escritorio disponible

7. SERVICIOS OPCIONALES — Tier 3
   [Si instalados y habilitados]
   jarwinx-shell: disponible en panel winx-terminal
   winx-speech: /run/winx/jarwinx.sock disponible
   winx-jr: runtime para .wxapp listo
   jarwinx-serverd: puerto 8899 para acceso web

8. APP DE USUARIO — Tier 4 / .wxapp
   El usuario lanza VSCodium, Firefox, o una .wxapp propia
   La app llama Win32 API → ntdll → WinX-NT syscalls
   Si la app usa IA: @winxos/aki → /run/winx/aki.sock → AKI tools

Tiempo objetivo boot completo a escritorio: <8 s (NVMe x86-64) · <12 s (SSD aarch64)
```

---

## 11. Estado actual del proyecto (mayo 2026)

### 11.1 Qué está completado

| Fase | Estado | Descripción |
| --- | --- | --- |
| Fase 0: Documentación + scaffold | ✅ Completo | 13 docs de arquitectura, ADR-0001 a ADR-0028, scaffolding completo del repo |
| Fase 1: Infra de build | ✅ Completo | Toolchain, scripts CI, mkosi config, fetch scripts |

### 11.2 Qué está pendiente

| Fase | Estado | Descripción |
| --- | --- | --- |
| Fase 2: Descarga selectiva de upstream | ⬜ Pendiente | Clonar repos upstream (Linux, Wine, glibc, wlroots, Bun, llama.cpp…) |
| Fase 3: Fork & rebrand Tier 0 | ⬜ Pendiente | Linux 6.18.1 LTS → WinX Linux, aplicar parches |
| Fase 4: Implementación Tier 0 | ⬜ Pendiente | WinX-NT (PM/MM/IO/OB/CM/SE), AKI 43 tools |
| Fase 5: Tier 1 | ⬜ Pendiente | ntdll, DLLs Wine, winxos-init, csrss, winxos-pkg |
| Fase 6: Primer boot Live ISO | ⬜ Pendiente | Boot a winx-cmd en QEMU x86-64 + aarch64 |
| Fase 7: Tier 2 Desktop | ⬜ Pendiente | Compositor, Open-Shell, Settings, JarWinX Files |
| Fase 8: Tier 3 Servicios IA | ⬜ Pendiente | JarWinX Shell, winx-speech, winx-jr |
| Fase 9: Tier 4 Addons + Store | ⬜ Pendiente | Paquetes .wxpkg, cliente Store |
| Fase 10: Infra externa | ⬜ Pendiente | Store Server + Update Server en VPS Ubuntu |
| Fase 11: Paridad ARM64 real | ⬜ Pendiente | Tests en hardware real: Apple Silicon, Ampere |
| Fase 12: RC + ABI freeze | ⬜ Pendiente | QA completo, certificación reproducible-build |
| Fase 13: v1.0 GA | ⬜ Pendiente | ISOs firmadas, documentación final, release |

### 11.3 Hitos de validación por fase

| Hito | Criterio objetivo | Comandos de validación |
| --- | --- | --- |
| v0.1 — Boot básico | Boot a `winx-cmd` en QEMU x86-64 y aarch64 | `make qemu-test ARCH=x86_64` |
| v0.2 — Wine básico | `notepad.exe` y `calc.exe` ejecutan | `winxos-pkg install notepad && notepad` |
| v0.3 — Escritorio | Wayland + Settings (4 módulos) + Explorer | `make qemu-test ARCH=x86_64 TIER=2` |
| v0.4 — AKI | 20 tools MCP funcionales; `winxos-pkg` con 20 paquetes | `aki-cli list-tools` |
| v0.5 — IA | JarWinX Shell + winx-models (Qwen2.5); primera .wxapp | `jarwinx ask "hola"` |
| v0.6 — Skins + ARM | 3 skins UxTheme; FEX-Emu funcional en aarch64 | `make qemu-test ARCH=aarch64` |
| v0.7 RC | QA completo en HW real; bug freeze | `make vbox-test ARCH=x86_64` |
| v1.0 GA | 7 criterios de release (§11.4) | verificación manual + CI |

### 11.4 Criterios de release v1.0 (todos obligatorios)

1. Bootea en ≥3 plataformas x86-64 reales + ≥3 aarch64 reales.
2. Instalable en dual-boot con Windows existente.
3. Ejecuta sin crash las 20 apps del catálogo Tier 4 oficial.
4. 43 tools AKI con cobertura ≥95% en CI.
5. Boot a escritorio <8 s (NVMe x86-64) · <12 s (SSD aarch64).
6. Cero telemetría detectable (tcpdump 24 h, sin egress no autorizado).
7. ISO SHA256 + firma minisign verificable, hash reproducible en 2 runners independientes.

---

## 12. Estructura del repositorio

```
winx/                         ← raíz del repositorio
│
├── kernel/                   ← Tier 0
│   ├── linux-fork/           Linux 6.18.1 LTS + parches WinX
│   ├── hal/                  HAL x86_64 + aarch64
│   ├── winx-nt/              Subsistema NT (PM/MM/IO/OB/CM/SE)
│   └── aki/                  AKI MCP Broker (Rust)
│
├── subsystems/               ← Tier 1
│   ├── init/                 winxos-init (PID 1)
│   ├── win32/                ntdll + DLLs Win32 (fork Wine)
│   ├── libc/                 winx-libc (fork glibc)
│   ├── security/             lsass + SRM
│   ├── services/             services.exe SCM
│   ├── pkg/                  winxos-pkg + winxos-update
│   └── cmd/                  winx-cmd
│
├── apps/                     ← Tier 2 + Tier 3
│   ├── desktop/              Compositor, Settings, Files, Console, Applets
│   ├── services/             JarWinX Shell, winx-speech, winx-jr, jarwinx-serverd…
│   └── sdk/                  @winxos/* SDK packages para .wxapp
│
├── addons/                   ← Tier 4
│   ├── manifests/            manifests .wxpkg por addon
│   └── scripts/              scripts de empaquetado
│
├── toolchain/                ← herramientas de build
│   ├── mkosi/                configuración mkosi por arch
│   ├── scripts/              PowerShell (host) + Bash (CI/WSL)
│   └── cross/                sysroots y toolchains cross
│
├── packages/                 ← repo local .wxpkg (para desarrollo)
│
├── tests/                    ← tests de integración multi-arch
│   ├── tier0/
│   ├── tier1/
│   ├── tier2/
│   ├── tier3/
│   └── privacy/              tests egress/telemetría
│
├── docs/                     ← documentación técnica
│   ├── 01_Arquitectura_Kernel.md
│   ├── …
│   ├── Arquitectura_WinX_OS.md  ← este documento
│   └── decisions/            ADR-0001 a ADR-0028
│
└── .github/                  ← CI/CD + PROJECT-GUIDELINES.md
```

> Layout completo y canónico: [Estructura_WinX_SRC.md](../../Estructura_WinX_SRC.md)

---

## 13. Convención de nombres

WinX usa tres formas canónicas según el contexto:

| Forma | Cuándo | Ejemplos |
| --- | --- | --- |
| `kebab-case` | Binarios, paquetes, rutas, sockets, CLI args | `jarwinx-shell`, `winxos-pkg`, `jarwinx-serverd` |
| `PascalCase` | UI, docs de usuario, títulos de secciones | `JarWinX Shell`, `WinX Settings`, `WinX-JR` |
| `snake_case` | Código: variables, funciones Rust/C, claves JSON | `jarwinx_shell`, `aki_socket_path` |

Prefijos reservados:
- `winx-*`: componentes del sistema base, herramientas oficiales, SDK.
- `jarwinx-*`: servicios Tier 3 de la marca JarWinX (asistente IA, reuniones, servidor).
- `wx*`: formatos de archivo y descriptores (`.wxpkg`, `.wxapp`, `wxsi`).

---

## 14. Guía de referencia rápida para contribuidores

### ¿Dónde pongo mi código?

```
¿El código necesita ejecutarse en Ring 0?
  └─► kernel/  (Tier 0)
      ¿Es HAL? → kernel/hal/
      ¿Es WinX-NT? → kernel/winx-nt/<subsistema>/
      ¿Es AKI? → kernel/aki/

¿El código corre en userspace pero sin GUI?
  └─► subsystems/  (Tier 1)

¿El código necesita Wayland/GUI pero NO necesita winx-models/Speech?
  └─► apps/desktop/  (Tier 2)

¿El código es un daemon opcional (IA, voz, runtime JS)?
  └─► apps/services/  (Tier 3)

¿Es una app instalable por el usuario desde el Store?
  └─► addons/manifests/ + distribución via Store (Tier 4)
```

### Checklist antes de hacer PR

- [ ] ¿Compilas y testeas en x86-64 Y aarch64? (`make all ARCH=x86_64` + `ARCH=aarch64`)
- [ ] ¿Tu código pasa `make lint` (clippy + clang-tidy + shellcheck + biome)?
- [ ] ¿Ninguna telemetría nueva? (`grep -r "telemetry\|tracking\|analytics" src/`)
- [ ] ¿SPDX header MIT en cada archivo nuevo?
- [ ] ¿Tier correcto? ¿Sin dependencias hacia tiers superiores?
- [ ] ¿Tests pasan en QEMU para ambas arquitecturas?
- [ ] ¿PR description con tier afectado, architecturas probadas, riesgo de privacidad?

### Comandos de build frecuentes

```bash
# Build kernel completo (ambas arch)
make all ARCH=x86_64
make all ARCH=aarch64

# ISO mínima de desarrollo
make iso-x86_64-minimal
make iso-aarch64-minimal

# Tests en QEMU
make qemu-test ARCH=x86_64
make qemu-test ARCH=aarch64

# Test de aceptación ISO (x86-64 con VirtualBox CLI)
make vbox-test ARCH=x86_64 ISO=out/winx-minimal-x86_64.iso
# Para aarch64 siempre QEMU (VirtualBox no soporta guest ARM en host x86)
make qemu-test ARCH=aarch64

# Lint completo
make lint

# Docs locales
mdbook serve docs/
```

### Documentos clave por área de trabajo

| Área | Documento | ADR |
| --- | --- | --- |
| Kernel / HAL | [01_Arquitectura_Kernel.md](../../01_Arquitectura_Kernel.md) | ADR-0004 |
| Sistema base (Tier 1) | [02_Sistema_Base.md](../../02_Sistema_Base.md) | ADR-0001 |
| Desktop + Servicios (T2/T3) | [03_Desktop_y_Servicios.md](../../03_Desktop_y_Servicios.md) | ADR-0001 |
| Addons / Store (Tier 4) | [04_Aplicaciones_Addons.md](../../04_Aplicaciones_Addons.md) | ADR-0008 |
| ISO + Roadmap | [05_ISO_v1_MVP.md](../../05_ISO_v1_MVP.md) | — |
| Dependencias OSS | [06_Fuentes_OSS.md](../../06_Fuentes_OSS.md) | ADR-0008 |
| Store + Update Server | [07_WinX_StoreAndUpdate.md](../../07_WinX_StoreAndUpdate.md) | ADR-0009 |
| IPC inter-apps | [08_InterWinX_com.md](../../08_InterWinX_com.md) | — |
| JarWinX Server (acceso web) | [09_JarWinX_Server.md](../../09_JarWinX_Server.md) | ADR-0028 |
| Catálogo canónico de componentes | [10_Catalogo_Servicios.md](../../10_Catalogo_Servicios.md) | — |
| Política de upstream sync | [11_UpstreamSyncPolicy.md](../../11_UpstreamSyncPolicy.md) | ADR-0016 |
| Desarrollo .wxapp (React) | [wxapp_Developer_Guide.md](../developer/wxapp_Developer_Guide.md) | ADR-0006 |
| AKI / MCP / IA | [AKI_Developer_Guide.md](../aki/AKI_Developer_Guide.md) | ADR-0005, 0012 |
| Arquitectura general (este doc) | [Arquitectura_WinX_OS.md](Arquitectura_WinX_OS.md) | ADR-0001..0028 |

---

**Última actualización**: 20 de mayo de 2026
**Versión**: 1.0
**Tier afectado**: transversal (0, 1, 2, 3, 4)
**ADRs de referencia**: [ADR-0001](../../decisions/ADR-0001-four-tier-separation.md) hasta [ADR-0037](../../decisions/ADR-0037-jarwinx-server-remote-browser-access.md)
