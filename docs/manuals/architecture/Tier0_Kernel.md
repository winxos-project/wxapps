# Tier 0 — Kernel

> **Referencia completa**: [docs/01_Arquitectura_Kernel.md](../../01_Arquitectura_Kernel.md)
> **ADRs**: [ADR-0009](../../decisions/ADR-0009-linux-base-and-winx-nt.md) · [ADR-0010](../../decisions/ADR-0010-aki-mcp-broker-tier0.md) · [ADR-0011](../../decisions/ADR-0011-filesystem-virtual-namespace.md) · [ADR-0021](../../decisions/ADR-0021-libc-glibc-vs-musl.md)
> **Código fuente**: `kernel/`

---

## Mapa del Tier 0

```
kernel/
├── linux-fork/     Linux 6.18.1 LTS + parches WinX
│   ├── arch/x86/
│   ├── arch/arm64/
│   ├── drivers/winx/
│   └── patches/
├── hal/
│   ├── common/     hal.h + arch.h
│   ├── x86_64/     boot.S · apic.c · msr.c · syscall.S · pgtable.c
│   └── aarch64/    boot.S · gic.c · sysreg.c · svc.S · pgtable.c
├── winx-nt/        Subsistema NT
│   ├── syscalls.def  ⚠ ABI freeze v1.0
│   ├── ps/         Process Manager
│   ├── mm/         Memory Manager
│   ├── io/         I/O Manager
│   ├── ob/         Object Manager
│   ├── config/     Registry Manager
│   ├── se/         Security Reference Monitor
│   └── ex/         Executive
└── aki/            AI Kernel Interface (Rust; broker→userspace `winx-akid`, ADR-0071)
    ├── src/
    │   ├── broker.rs
    │   ├── perms.rs
    │   ├── dispatch.rs
    │   ├── audit.rs
    │   ├── ipc/
    │   └── tools/    11 módulos, 43 tools
    └── tests/
```

---

## 1. HAL — Hardware Abstraction Layer

La HAL abstrae lo mínimo necesario para la portabilidad del kernel:

| Función HAL | x86-64 | aarch64 |
| --- | --- | --- |
| Entry point firmware | UEFI/BIOS → `boot.S` | UEFI/U-Boot → `boot.S` |
| Gestor de interrupciones | Local APIC + IOAPIC | GICv3/GICv4 |
| Acceso a registros CPU | MSR (`msr.c`) | System registers (`sysreg.c`) |
| Tabla de páginas | 4-level/5-level (`pgtable.c`) | VMSAv8-64 48-bit VA (`pgtable.c`) |
| Interfaz de syscall | `syscall`/`sysret` | `svc #0` / `eret` |

---

## 2. Linux 6.18.1 LTS Fork

Base de drivers y scheduler. Lo que WinX **no toca** si es posible:
- Scheduler (CFS + EEVDF), VFS, stack de red (netfilter/nftables), drivers hardware, IPC Linux.

Parches WinX sobre Linux:

| Parche | Descripción |
| --- | --- |
| `0001-winx-nt-syscall-table.patch` | Tabla de syscalls NT paralela a la POSIX |
| `0002-winx-aki-module-hook.patch` | Hooks de carga del módulo AKI |

---

## 3. WinX-NT — Subsistema NT

Implementación clean-room basada en ReactOS (GPL 2.0) como referencia. No contiene código propietario de Microsoft.

### 3.1 Process Manager (PM)

- `EPROCESS` ↔ `task_struct` Linux; `ETHREAD` ↔ `thread_info`.
- Procesos, threads, jobs, sesiones NT.
- Priority inversion prevention.
- Handle tables por proceso (via OB).

### 3.2 Memory Manager (MM)

- Section objects (PE loader, DLLs compartidas).
- VAD trees (Virtual Address Descriptors).
- Large Pages: 2 MB (x86-64) + 2 MB/1 GB (aarch64).
- Demand paging sobre el paginador de Linux.

### 3.3 I/O Manager (IO)

- IRPs sintéticos sobre VFS Linux.
- Device objects y driver objects en el namespace NT.
- File objects con semántica NT (sharing modes, byte-range locking, completion ports).
- IRQL emulado: `PASSIVE_LEVEL`, `APC_LEVEL`, `DISPATCH_LEVEL`.

### 3.4 Object Manager (OB)

- Namespace: `\??` · `\Device` · `\Driver` · `\GLOBAL??` · `\REGISTRY`.
- Tipos: Process, Thread, Event, Mutex, Semaphore, Section, File, Key, Token.
- Handle tables por proceso con reference counting e inheritance.

### 3.5 Registry Manager (CM)

- Hives en formato `regf` (compatible NT4+).
- `HKLM\SYSTEM`, `HKLM\SOFTWARE`, `HKLM\SAM`, `HKLM\SECURITY`.
- `HKCU` → `~/.winx-registry/NTUSER.DAT`.
- Almacenados en `/var/winx/registry/`, montados en `\REGISTRY\`.

### 3.6 Security Reference Monitor (SE/SRM)

- SIDs, ACLs, tokens de acceso por proceso/thread.
- Puente SID ↔ UID/GID POSIX.
- `lsass.exe` (Tier 1) gestiona la política de alto nivel.

### 3.7 Syscall ABI

Los números de syscall NT son idénticos entre arquitecturas. La tabla maestra vive en `kernel/winx-nt/syscalls.def` y está **congelada desde v1.0** (no modificar sin aprobación del equipo core).

---

## 4. AKI — AI Kernel Interface

Módulo kernel independiente escrito en Rust (`no_std`, cargable). Expone un servidor MCP (JSON-RPC 2.0) sobre `/run/winx/aki.sock` (UNIX socket, modo `0660 root:winx`).

**Principios inmutables**:
1. UNIX socket únicamente — sin TCP/UDP en el binario.
2. Default deny-all: sin configuración, ninguna tool responde.
3. Audit log append-only (`chattr +a`) con hash-chain BLAKE2s.
4. El kernel arranca sin AKI. `rmmod aki` es siempre seguro.
5. Multi-arquitectura: idéntico en x86-64 y aarch64.

> Documentación completa: [../aki/AKI_Developer_Guide.md](../aki/AKI_Developer_Guide.md)

---

## 5. Estado v1.0

| Componente | Estado | Qué falta |
| --- | --- | --- |
| HAL x86-64 | 🟡 Scaffolding completo | Integración real en QEMU |
| HAL aarch64 | 🟡 Scaffolding completo | Integración real en QEMU |
| Linux fork | 🟡 Parches documentados | Clonar Linux 6.18.1 LTS + aplicar parches |
| WinX-NT PM | 🟡 Stubs | Implementación + gtest |
| WinX-NT MM | 🟡 Stubs | Section objects, VAD funcional |
| WinX-NT IO | 🟡 Stubs | IRPs sobre VFS Linux |
| WinX-NT OB | 🟡 Stubs | Handle tables, namespace NT |
| WinX-NT CM | 🟡 Stubs | Parser `regf`, mount hives |
| WinX-NT SE | 🟡 Stubs | SID/ACL, puente POSIX |
| AKI (`winx-akid`) | 🟡 12 reales / 31 ENOSYS (rc12) | Completar primitivas C; broker userspace (ADR-0071) |
| Syscall ABI | ✅ `syscalls.def` definido (freeze) | Implementación ~450 syscalls |

**Leyenda**: ✅ completo · 🟡 scaffolding / diseño · ❌ no comenzado
