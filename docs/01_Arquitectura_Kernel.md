# 01 — Tier 0: Arquitectura del Kernel WinX

> **Tier 0** define el núcleo del sistema operativo: el kernel Linux 6.x LTS parcheado, el subsistema NT (WinX-NT), la HAL multi-arquitectura y el AI Kernel Interface (AKI) con su MCP Broker. Sin este tier no hay sistema operativo.

---

## 1. Visión técnica

WinX es un kernel híbrido construido sobre tres capas integradas:

```
┌──────────────────────────────────────────────────────────────┐
│  Ring 3 — Userspace (Tier 1 hacia arriba)                    │
├──────────────────────────────────────────────────────────────┤
│  Ring 0 — KERNEL WinX                                        │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  WinX-NT Subsystem  (PM · MM · IO · OB · RM · SRM)   │    │
│  │  AKI / MCP Broker   (interfaz IA boundary 0/3)       │    │
│  └──────────────────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Linux 6.18.1 LTS Fork (scheduler · vfs · net · ipc)  │    │
│  └──────────────────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  HAL — Hardware Abstraction Layer                    │    │
│  │  hal/x86_64/   │   hal/aarch64/                      │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
                Hardware: x86-64 · ARM64
```

**Decisiones clave**:

- Base Linux: estabilidad de drivers, scheduler probado, ecosistema OSS.
- WinX-NT como módulos kernel + servicios in-kernel para semántica NT (handles, objects, IRP).
- HAL minimalista propia por arquitectura, **no** la HAL de NT5/ReactOS.
- AKI como módulo independiente cargable; el kernel arranca sin AKI.

---

## 2. HAL multi-arquitectura

### 2.1 Estructura

```
kernel/hal/
├── common/                 # API HAL unificada (headers)
│   ├── hal.h               # hal_init, hal_irq, hal_io, hal_mmio, hal_timer
│   └── arch.h              # tipos arch-agnostic (paddr_t, vaddr_t, ...)
├── x86_64/
│   ├── boot.S              # entry point UEFI/BIOS
│   ├── apic.c              # Local APIC + IOAPIC
│   ├── msr.c               # Model-Specific Registers
│   ├── syscall.S           # syscall/sysret stubs
│   └── pgtable.c           # paginación 4-level/5-level
└── aarch64/
    ├── boot.S              # entry point UEFI ARM
    ├── gic.c               # GICv3/GICv4 interrupt controller
    ├── sysreg.c            # registros sistema ARMv8.2+
    ├── svc.S               # svc #0 (syscall ARM64)
    └── pgtable.c           # paginación VMSAv8-64 (48-bit VA)
```

### 2.2 Plataformas objetivo v1.0

| Arch    | Plataforma               | Bootloader            | Estado               |
| ------- | ------------------------ | --------------------- | -------------------- |
| x86-64  | PC genérico UEFI         | GRUB2 / systemd-boot  | Primaria             |
| x86-64  | PC genérico BIOS legacy  | GRUB2                 | Soportada            |
| x86-64  | QEMU q35 / KVM           | GRUB2                 | CI/CD                |
| aarch64 | Apple Silicon (M1/M2/M3) | m1n1 + U-Boot + GRUB2 | Primaria (via Asahi) |
| aarch64 | Ampere Altra workstation | UEFI + GRUB2          | Primaria             |
| aarch64 | Snapdragon X Elite       | UEFI + systemd-boot   | Soportada            |
| aarch64 | Raspberry Pi 5 (8 GB)    | U-Boot + EFI shim     | Soportada (dev)      |
| aarch64 | QEMU virt                | EDK2 + GRUB2          | CI/CD                |

### 2.3 Syscall ABI

| Arch    | Instrucción | Convención de paso                                 |
| ------- | ----------- | -------------------------------------------------- |
| x86-64  | `syscall`   | NT-style: `rcx`=ID, `r10,rdx,r8,r9,...` argumentos |
| aarch64 | `svc #0`    | NT-style: `x8`=ID, `x0..x7` argumentos             |

Los syscall numbers son **idénticos** entre arquitecturas. La tabla de syscalls vive en `kernel/winx-nt/syscalls.def` y se genera por preprocesador para ambas arch.

---

## 3. Subsistema WinX-NT

WinX-NT replica la semántica de NT4/NT5/NT6 pero **no** copia código de NT. Implementación clean-room basada en ReactOS (GPL 2.0), Wine (LGPL 2.1) y desarrollo propio.

### 3.1 Process Manager (PM)

- Procesos, threads, jobs, sesiones.
- Modelo: `EPROCESS` + `ETHREAD` mapeados a `task_struct` Linux.
- Estados: `Initialized`, `Ready`, `Running`, `Standby`, `Terminated`, `Waiting`, `Transition`.
- Base: ReactOS `ntoskrnl/ps/`.

### 3.2 Memory Manager (MM)

- Section objects (memory-mapped files NT-style).
- Working sets por proceso.
- Large Pages (2 MB x86-64 / 2 MB+1 GB aarch64).
- VAD trees (Virtual Address Descriptors).
- Base: ReactOS `ntoskrnl/mm/`.

### 3.3 I/O Manager (IO)

- IRP (I/O Request Packets) sintéticos sobre VFS Linux.
- Device objects + driver objects.
- File objects con semántica NT (sharing modes, locking).
- IRQL emulado en software (PASSIVE/APC/DISPATCH).
- Base: ReactOS `ntoskrnl/io/`.

### 3.4 Object Manager (OB)

- Namespace global `\??`, `\Device`, `\Driver`, `\GLOBAL??`.
- Tipos de objeto: Process, Thread, Event, Mutex, Semaphore, Section, File, Key.
- Handle tables por proceso.
- Base: ReactOS `ntoskrnl/ob/`.

### 3.5 Registry Manager (RM)

- Formato `regf` binario nativo.
- Hives: HKLM, HKCU, HKCR, HKU, HKCC.
- Almacenamiento físico en `/var/winx/registry/{SYSTEM,SOFTWARE,DEFAULT,SAM,SECURITY}.hiv`.
- Base: ReactOS `ntoskrnl/config/`.

### 3.6 Security Reference Monitor (SRM)

- SIDs, ACLs, DACL/SACL, tokens.
- Mapeo SID ↔ UID/GID Linux para integración con permisos POSIX.
- LSASS userspace (Tier 1).
- Base: ReactOS `ntoskrnl/se/`.

---

## 4. AKI — AI Kernel Interface

> **Enmendado por [ADR-0071](decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (aceptado 2026-06-17).**
> El broker/dispatch de AKI **deja de ser un módulo Ring 0** y pasa a un **daemon
> userspace privilegiado (`winx-akid`, Tier 1)** con capabilities Linux acotadas. El
> contrato MCP (socket `/run/winx/aki.sock`, JSON-RPC 2.0, catálogo de tools) **no
> cambia**. El kernel se reserva solo para drivers de acelerador (ADR-0015) y, en su
> caso, helpers eBPF/sched_ext. El texto y el diagrama "Ring 0" de esta sección quedan
> como referencia histórica hasta su redibujado (acción derivada del ADR-0071).

AKI es un módulo kernel independiente que expone una superficie MCP (Model Context Protocol) al userspace, permitiendo a asistentes locales orquestar el sistema sin escapar del host.

```
       Tier 3 (userspace)              Ring 0
   ┌───────────────────────┐    ┌────────────────────┐
   │  JarWinX Shell           │    │                    │
   │ (opencode+winx-models)│◄──►│   AKI Module       │
   └───────────────────────┘    │   ┌──────────────┐ │
                                │   │ MCP Broker   │ │
                                │   │ (Rust)       │ │
                                │   └──────────────┘ │
                                │   ┌──────────────┐ │
                                │   │ Tool Dispatch│ │
                                │   └──────────────┘ │
                                └─────────┬──────────┘
                                          │
                              ┌───────────┼───────────┐
                              ▼           ▼           ▼
                            WinX-NT     Linux      Servicios
                            (PM/MM/...)  (vfs/net)  (systemd)
```

### 4.1 Tool catalog v1.2 (43 herramientas — ABI congelada)

El catálogo MCP del AKI está **congelado como ABI v1** ([ADR-0008](decisions/ADR-0008-abi-freeze-v1-rf3.md)).
La versión vigente es **v1.2 = 43 tools** = 40 del catálogo v1.0 (RF3, 2026-06-01) + `clipboard.*`
([ADR-0017](decisions/ADR-0017-aki-clipboard-tools.md)) + `process.write`/`process.resize`
([ADR-0060](decisions/ADR-0060-aki-process-write-resize.md)) + `jarwinx.aiml_match`
([ADR-0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md)). Nombres reales en
`kernel/aki/src/tools/` + `dispatch.rs`.

| Categoría  | Tools (nombres reales del catálogo)                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Core / IPC | `aki.ping`, `ipc.connect`                                                                                          |
| Process    | `process.spawn`, `process.kill`, `process.list`, `process.info`, `process.wait`, `process.write`, `process.resize` |
| Filesystem | `fs.read`, `fs.write`, `fs.list`, `fs.stat`, `fs.search`                                                           |
| Registry   | `reg.create`, `reg.read`, `reg.write`, `reg.list`, `reg.delete`                                                    |
| Network    | `net.status`, `net.connections`, `net.interfaces`                                                                  |
| Services   | `svc.list`, `svc.start`, `svc.stop`, `svc.status`                                                                  |
| Packages   | `pkg.list`, `pkg.install`, `pkg.remove`, `pkg.search`                                                              |
| Display    | `display.info`, `display.screenshot`                                                                               |
| Audio      | `audio.play`, `audio.volume_get`, `audio.volume_set`                                                               |
| Power      | `power.status`, `power.shutdown`, `power.reboot`, `power.sleep`                                                    |
| Speech     | `speech.tts`, `speech.stt`                                                                                         |
| Shell      | `shell.exec`, `shell.eval`                                                                                         |
| Clipboard  | `clipboard.read`, `clipboard.write`, `clipboard.list`, `clipboard.clear` (ADR-0017, Tier 2)                        |
| IA         | `jarwinx.aiml_match` (ADR-0057)                                                                                    |

> **Estado de implementación (rc12)**: **12 tools reales boot-verificadas / 31 ENOSYS** (las
> primitivas de hardware/registro devuelven `ENOSYS` hasta su port; ver NOTAS-INGENIERIA.md §9.25-9.26). El
> broker se reubica a daemon userspace **`winx-akid`** por [ADR-0071](decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md):
> Ring 0 retiene solo primitivas de latencia real; el contrato MCP, el socket y el catálogo de 43
> tools **no cambian**. Toda llamada MCP requiere autorización explícita en `WinX Settings → IA/MCP`.

### 4.2 Modelo de permisos

- Por defecto: **deny-all**.
- Por agente y por tool, configurable.
- Auditoría inmutable en `/var/log/winx/aki-audit.log` (append-only).
- Sin red externa: el broker AKI no acepta conexiones TCP, solo UNIX socket `/run/winx/aki.sock`.

---

## 5. Capa de compatibilidad Win32 (referencia)

La traducción Win32 → WinX-NT se realiza en Tier 1 mediante DLLs forkeadas de Wine. Ver [02_Sistema_Base.md](02_Sistema_Base.md).

El kernel **no** expone API Win32 directamente. Solo expone la NT syscall surface (~450 syscalls de NT6). Las DLLs `kernel32.dll`, `user32.dll`, `gdi32.dll`, etc. residen en userspace y traducen llamadas Win32 a syscalls NT.

---

## 6. Drivers

### 6.1 Estrategia

- Reutilizar **drivers Linux nativos** (mayoría del hardware).
- **No** implementar wrapper WDM/KMDF en v1.0 (proyecto de 5+ años).
- Para hardware con driver solo Windows: documentar incompatibilidad y proponer alternativa.

### 6.2 GPU

| GPU                 | Driver                 | Arquitecturas   |
| ------------------- | ---------------------- | --------------- |
| Intel               | i915 + Mesa3D          | x86-64          |
| AMD                 | amdgpu + Mesa3D        | x86-64, aarch64 |
| NVIDIA (open)       | nouveau + NVK (Vulkan) | x86-64          |
| Apple Silicon       | asahi DRM + Mesa Asahi | aarch64         |
| Mali (ARM)          | Panfrost               | aarch64         |
| Broadcom VC6 (RPi5) | V3D                    | aarch64         |

### 6.3 Audio, red, USB, almacenamiento

- Audio: PipeWire (userspace) sobre ALSA (kernel).
- Red: stack Linux + nftables.
- USB: USBcore Linux.
- Almacenamiento: drivers Linux (ext4, btrfs, NTFS3, exFAT).

---

## 7. Bootstrap y reproducible builds

### 7.1 Toolchain

| Componente    | Versión     | Uso                                       |
| ------------- | ----------- | ----------------------------------------- |
| GCC           | 13.x        | Kernel C                                  |
| Clang/LLVM    | 18.x        | Cross-compilation, módulos C++            |
| Rust          | 1.79+       | AKI, MCP Broker, winxos-pkg               |
| Zig           | 0.13        | Soporte cross-compile (algunos servicios) |
| Binutils      | 2.42        | LD, AS                                    |
| GNU Make      | 4.4         | Kernel build                              |
| CMake + Ninja | 3.28 + 1.11 | Subsistemas                               |
| Meson         | 1.4         | Apps userspace                            |
| llvm-mingw    | 18.x        | Targets PE/COFF (apps Win32 nativas WinX) |

### 7.2 Cross-compilation

Triplets canónicos WinX:

```
x86_64-winx-linux-gnu     # x86-64 nativo
aarch64-winx-linux-gnu    # ARM64 nativo
x86_64-winx-pe            # PE/COFF para apps Win32 nativas en x86-64
aarch64-winx-pe           # PE/COFF para apps Win32 nativas en ARM64
```

### 7.3 Image builder

- **mkosi** (systemd) como generador principal de imágenes.
- Salida: `winx-v{X.Y}-{arch}.iso` firmadas reproducibles.
- Variable `SOURCE_DATE_EPOCH` fijada por release.
- Hash SHA256 + firma minisign publicada por release.

### 7.4 Self-hosting

La imagen WinX v1.0 incluye su propio toolchain (GCC + Clang + Rust + Zig). A partir de v1.0, WinX puede compilar WinX (`make iso` desde dentro del SO).

---

## 8. ABI estabilidad

A partir de v1.0:

- **NT syscall numbers**: congelados. Nuevos syscalls solo añaden, nunca renumeran.
- **ntdll.dll exports**: estables. Solo añadir, nunca quitar.
- **kernel32 / user32 / gdi32**: estables para apps Win32.
- **AKI MCP schema**: versionado semver. Tools nuevos vía nueva versión minor.

Esto permite que apps `.wxapp` y apps Win32 compiladas contra WinX v1.0 funcionen en v1.x sin recompilación.

---

## 9. Mapa de fuentes OSS

Ver [06_Fuentes_OSS.md](06_Fuentes_OSS.md) para el catálogo completo. Las dependencias críticas del Tier 0:

| Componente   | Fuente                             | Licencia |
| ------------ | ---------------------------------- | -------- |
| Linux Kernel | https://kernel.org (6.18.1 LTS)    | GPL 2.0  |
| ReactOS NTOS | https://github.com/reactos/reactos | GPL 2.0  |
| MCP spec     | https://modelcontextprotocol.io    | MIT      |

**Referencias clean-room (no copia)**: análisis arquitectónico de NT5 vía https://github.com/jnavarroc/srv03rtm-anika y https://github.com/jnavarroc/windows-nt5. WinX no incorpora código de estos repositorios; sirven exclusivamente para validar semántica NT.

---

## 10. Métricas de éxito Tier 0

| Métrica                      | v0.1          | v0.5                    | v1.0                       |
| ---------------------------- | ------------- | ----------------------- | -------------------------- |
| Arquitecturas booteables     | x86-64 (QEMU) | x86-64 + aarch64 (QEMU) | x86-64 + aarch64 (HW real) |
| Syscalls NT implementados    | 50            | 200                     | 450                        |
| Tools MCP funcionales        | 0             | 20                      | 40                         |
| Overhead syscall NT vs Linux | <2x           | <1.5x                   | <1.2x                      |
| Boot time kernel (a init)    | <5s           | <3s                     | <2s                        |
| Consumo RAM kernel idle      | <100 MB       | <80 MB                  | <60 MB                     |

---

**Siguiente tier**: [02_Sistema_Base.md](02_Sistema_Base.md) — userspace mínimo, ntdll, DLLs Win32, csrss, init.
