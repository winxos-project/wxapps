# Spec — Tier 0: Kernel WinX

> **Estado**: borrador v0.1 · **revisión de coherencia 2026-06-24 (rc12)** — ver banner ⬇
> **Tier**: 0
> **Owner**: maintainers kernel
> **Cobertura**: `linux-fork` (Linux 6.18.1 LTS patcheado), `winx-nt` (subsistema NT propio), `aki` (Agent Kernel Interface / broker MCP), `hal` (Hardware Abstraction Layer multi-arch).
> **Documento arquitectónico de referencia**: [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) — visión arquitectónica que esta spec extiende a nivel de subsistema con interfaces, ABI kernel, dependencias y métricas.

---

> **⚠️ Estado real (2026-06-24, rc12) — divergencias con esta spec v0.1:**
> - **AKI**: el catálogo vigente es **v1.2 = 43 tools** (no 12), con **12 reales boot-verificadas / 31 ENOSYS**. Fuente canónica: `kernel/aki/src/tools/` + `dispatch.rs`.
> - **AKI integración**: se construye **in-tree builtin Rust-for-Linux** (`CONFIG_WINX_AKI=y`, `drivers/winx/winx_aki.rs`), no como módulo `.ko`. **ADR-0071** reubica el broker a daemon **userspace `winx-akid`** (Ring 0 solo para latencia real); contrato MCP intacto.
> - **CFI ⊥ Rust**: `CONFIG_CFI_CLANG` y `CONFIG_RUST` son excluyentes en 6.18 con rustc 1.85 (ADR-0025/0052; resuelto por 0071).
> - **Parches kernel**: el banner es **0004** y la sysfs-identity **0005** (no 0003/0004); ya implementados y boot-verificados (`sysfs_identity.c`, 6.18.0-winx1).
> - **MSRV Rust kernel**: **1.85** (no 1.79). `syscalls.def`: ~459 entradas reales.

## 0. Cómo leer este documento

- Una sección por subsistema (§1 linux-fork, §2 winx-nt, §3 aki, §4 hal).
- Plantilla canónica [README.md](README.md) §2 aplicada.
- ABI commitment: **estable** para la tabla `syscalls.def` desde v1.0; **inestable** para interfaces internas kernel-internas.
- Privacidad: ningún subsistema Tier 0 puede tener red saliente. Ningún subsistema Tier 0 puede generar identificadores únicos hardware.

---

## 1. `linux-fork`

### 1.1 Identidad

- Nombre: `linux-fork` (kebab) · `LinuxFork WinX` (Pascal, UI raro — uso interno) · `linux_fork` (código).
- Lenguaje: C (kernel coding style).
- Base: **Linux 6.18.1 LTS** + parches WinX (`kernel/linux-fork/patches/`).
- Licencia: GPL-2.0 (heredada).
- Posición: ring 0; base de Tier 0; Tier 1+ se ejecuta como userspace sobre este kernel.

### 1.2 Responsabilidades

- **Sí**: scheduler CFS/EEVDF, MM (memoria virtual), VFS, networking (sin drivers cloud telemetry), drivers hardware (whitelisted), syscalls Linux UAPI, exposición identidad WinX vía `/sys/kernel/winx/*` (patch 0004), banner WinX (patch 0003 — mantiene `uname -s = Linux` por compatibilidad userspace, ver [../../kernel/README.md](../../kernel/README.md) §"Identidad WinX vs Linux").
- **No**: semántica NT (eso es `winx-nt`); broker MCP (eso es `aki`); userspace.

### 1.3 Interfaces públicas

| Interfaz | Tipo | ABI |
|---|---|---|
| Linux syscalls UAPI | syscall | **estable** (upstream Linux) |
| `/sys/kernel/winx/version` (read) | sysfs | **estable v1** (patch 0004) |
| `/sys/kernel/winx/aki_module` (read) | sysfs presencia AKI | estable v1 |
| `/sys/kernel/winx/identity` (read) | sysfs descripción WinX | estable v1 |
| `/proc/version` | conserva formato Linux + sufijo `+winx-<ver>` | estable v1 |
| `uname -s` | retorna `Linux` (Plan A, compat glibc/systemd/wine/docker) | **inmutable** |
| `/etc/os-release` | identifica como `ID=winx` | estable v1 |

### 1.4 Dependencias

- Build: `winx-devkit-iso` Stage 2 (gcc 13, make, flex, bison, bc, dwarves, openssl-dev).
- Runtime: HAL del arch (`hal/x86_64/` o `hal/aarch64/`).
- Conflicts: ningún otro kernel en root partition.

### 1.5 Configuración

- `kernel/Kconfig.winx` (símbolos `CONFIG_WINX*`).
- Defaults: `CONFIG_WINX_BANNER=y`, `CONFIG_WINX_SYSFS_IDENTITY=y`, `CONFIG_WINX_AKI=m` (módulo).
- Drivers cloud / telemetry: `n` forzado por defconfig WinX.

### 1.6 Privacidad y seguridad

- **Telemetría**: cero. Drivers que envían telemetría upstream (`drivers/staging/`) deshabilitados.
- **Red saliente kernel-initiated**: ninguna (sin `connect()` desde código kernel; networking solo a iniciativa userspace).
- **Hardening**: KASAN/UBSAN en builds debug; `CONFIG_STACKPROTECTOR_STRONG`, `CONFIG_FORTIFY_SOURCE`, `CONFIG_INIT_ON_ALLOC_DEFAULT_ON`, `CONFIG_INIT_ON_FREE_DEFAULT_ON`.
- **Identificadores únicos**: prohibido exponer serial number CPU, MAC, UUID DMI por defecto en `/sys/` o `/proc/`. Tier 1 puede leer pero no envía.

### 1.7 Empaquetado y build

- Bundle: `winx-kernel-<ver>-<arch>.tar.zst` (imagen + módulos + headers en paquete `winx-kernel-headers` para devkit).
- Reproducible: sí (ADR-0007); gate `verify-reproducible-no-cache` (ADR-0017).
- Firma: `release.key` (minisign Ed25519); imagen kernel firmada para Secure Boot v1.x.
- Multi-arch: x86_64 + aarch64 obligatorio (PROJECT-GUIDELINES §4).

### 1.8 Tests

- Boot QEMU x86_64 + aarch64 (gate CI).
- KASAN/UBSAN en builds debug.
- Linux kernel selftests (`tools/testing/selftests/`).
- Patches WinX (0001-NNNN) deben aplicarse limpiamente sobre 6.18.1 LTS upstream.

### 1.9 Métricas

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Boot a userspace (QEMU SSD) | <5 s | <3 s | <2 s |
| RAM kernel idle | <80 MB | <60 MB | <50 MB |
| Patches WinX aplicados sobre LTS | 5 | 12 | <20 |
| Rebase con LTS minor release | manual | semi-auto | auto en CI |

### 1.10 Gaps

- Patch 0003 (banner) y 0004 (sysfs identity) son placeholders; pendiente implementación real.
- Política de rebase con LTS minor (n+1) automatizada — gap kernel-1.
- Hardening defconfig completo (revisar con `kernel-hardening` checklist) — antes v1.0.

### 1.11 Referencias

- [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) §2.
- [../../kernel/README.md](../../kernel/README.md).
- [../../kernel/linux-fork/patches/README.md](../../kernel/linux-fork/patches/README.md).
- ADR-0004, ADR-0017, ADR-0007.

---

## 2. `winx-nt`

### 2.1 Identidad

- Nombre: `winx-nt` (kebab) · `WinX-NT` (Pascal, UI) · `winx_nt` (código).
- Lenguaje: C + C++20 (subsistemas).
- Base: clean-room propio inspirado en ReactOS (PM, MM, IO, OB, RM, SRM).
- Licencia: MIT (código propio) + GPL-2.0 (donde toca código kernel Linux).
- Posición: ring 0; **built-in** al kernel WinX (no módulo) — ver [Lectura A](../01_Arquitectura_Kernel.md) §3.

### 2.2 Responsabilidades

- **Process Manager (PM)**: procesos NT (EPROCESS), threads (ETHREAD), TEB/PEB.
- **Memory Manager (MM)**: secciones NT, mapped views, VAD trees.
- **I/O Manager (IO)**: IRPs, IRQL, drivers NT (subset compatible Win32k consumido por `gdi32`/`user32`).
- **Object Manager (OB)**: namespace NT (`\??\`, `\Device\`, `\BaseNamedObjects\`).
- **Registry Manager (RM)**: hives binarios compatibles Windows (SYSTEM, SOFTWARE, SAM).
- **Security Reference Monitor (SRM)**: tokens, SIDs, ACLs NT (mapeo a UID/GID Linux donde aplique).
- **Tabla de syscalls NT**: definida en `kernel/winx-nt/syscalls.def` (450 syscalls v1.0).

### 2.3 Interfaces públicas

| Interfaz | ABI |
|---|---|
| Syscalls NT (`Nt*`) según `syscalls.def` | **estable v1** desde release v1.0 (FREEZE) |
| Namespace NT (`\??\`, `\Device\`, etc.) | estable v1 |
| Formato hive binario (compatible Windows) | estable v1 |
| Token/SID/ACL layout | estable v1 |
| LPC ports (Local Procedure Call) | estable v1 |

### 2.4 Dependencias

- Build: `winx-devkit-iso` Stage 2.
- Runtime: HAL del arch, `linux-fork` (built-in).
- Conflicts: ninguno (subsistema único).

### 2.5 Configuración

- `kernel/winx-nt/config/winx-nt.conf` (parámetros boot: tamaño pool, hives default).
- Cargado por `winxos-init` en boot.

### 2.6 Privacidad y seguridad

- **Telemetría**: cero.
- **Red**: ninguna (no hace networking).
- **Auditoría**: cada syscall añadida requiere PR + revisión (§8.3 bloqueado para agente automático).
- **Hardening**: SMEP/SMAP en x86_64; PAN en aarch64; KCFI cuando Clang lo soporte.

### 2.7 Empaquetado y build

- Built-in al kernel; no es módulo separado.
- Multi-arch: x86_64 + aarch64.
- Reproducible: sí (gate compartido con linux-fork).

### 2.8 Tests

- Tests in-tree `kernel/winx-nt/tests/` (kgdb + qemu).
- Wine ntdll conformance tests pasan contra el kernel.
- Boot QEMU → `winxos-init` → `ntdll.dll` carga → primera syscall NT exitosa.

### 2.9 Métricas

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Syscalls NT implementadas | 135 | 270 | 450 (FREEZE) |
| Wine ntdll tests passing | 70% | 90% | 100% |
| Overhead syscall NT vs Linux raw | <3x | <2x | <1.5x |

### 2.10 Gaps

- §8.3: `syscalls.def` **bloqueado**; nuevas syscalls requieren PR humano.
- Win32k.sys (graphics kernel-side) — evaluado para Tier 2 GPU stack, no v1.0.
- KTM (Kernel Transaction Manager) — fuera de scope.

### 2.11 Referencias

- [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) §3.
- [../../kernel/winx-nt/syscalls.def](../../kernel/winx-nt/syscalls.def).
- [tier1-system-base.md §3 (ntdll.dll)](tier1-system-base.md).
- ADR-0004.

---

## 3. `aki` (Agent Kernel Interface)

### 3.1 Identidad

- Nombre: `aki` (kebab) · `AKI` (Pascal) · `aki` (código).
- Lenguaje: Rust (edición 2021, MSRV 1.79).
- Base: propio.
- Licencia: MIT.
- Posición: módulo kernel cargable (`CONFIG_WINX_AKI=m`); broker MCP en ring 0 con superficie reducida y `unsafe` justificado.

### 3.2 Responsabilidades

- Exponer un **broker MCP (Model Context Protocol)** desde el kernel, con un set acotado de "tools" auditados (filesystem read, search, system info).
- Permitir que agentes en userspace (Tier 3 JarWinX Shell, Tier 4 herramientas dev) hagan llamadas estructuradas vía socket UNIX seguro.
- **Cero red**. Sin networking en el módulo; comunicación solo vía socket local `/run/winx/aki.sock`.

### 3.3 Interfaces públicas

| Interfaz | ABI |
|---|---|
| `/run/winx/aki.sock` (UNIX socket, MCP JSON-RPC) | **estable v1** |
| Tools MCP catalogadas en `kernel/aki/src/tools/` | versionadas por tool |
| `/sys/kernel/winx/aki_module` (read presencia) | estable v1 (patch 0004) |
| `/etc/winx/aki.toml` (permisos por consumidor) | estable v1 |

### 3.4 Dependencias

- Build: `winx-devkit-iso` Stage 2 + Rust 1.79 con triplet `*-winx-linux-gnu` + crates auditadas.
- Runtime: kernel WinX con `CONFIG_WINX_AKI=m`.

### 3.5 Configuración

- `/etc/winx/aki.toml`: lista de UIDs/GIDs autorizados, tools habilitadas por consumidor, límites rate-limit.
- Defaults: solo `root` + grupo `aki-users` acceden al socket.

### 3.6 Privacidad y seguridad

- **Cero red** (gate auditado en CI con tcpdump).
- **Cero telemetría**.
- Cada `unsafe` Rust documentado con bloque `// SAFETY:` (PROJECT-GUIDELINES §3.3).
- Audit log de cada call MCP (consumidor UID, tool, params hash, resultado código).
- Rate-limiting por consumidor para evitar DoS.
- §8.3: **`kernel/aki/` bloqueado** para cambios automáticos (superficie MCP del kernel).

### 3.7 Empaquetado y build

- Módulo `aki.ko` parte de `winx-kernel-<ver>-<arch>.tar.zst`.
- Reproducible: sí.
- Firma módulo: `release.key`.

### 3.8 Tests

- Tests cargo en `kernel/aki/tests/`.
- Integration QEMU: load módulo → llamar tool desde userspace → respuesta válida.
- Negative: UID no autorizado → denegado + audit log.
- Fuzz tools MCP con AFL++.

### 3.9 Métricas

| Métrica | v0.5 | v1.0 |
|---|---|---|
| Latencia call MCP simple (tool=fs.stat) | <5 ms | <2 ms |
| Tools MCP implementadas | 5 | 12 |
| RAM resident módulo | <2 MB | <1 MB |

### 3.10 Gaps

- Catálogo completo tools MCP a definir (gap aki-1).
- Política de tools-de-terceros (¿plugins fuera del árbol?) — decidir antes v1.0.
- §8.3 bloqueado para agente automático.

### 3.11 Referencias

- ADR-0005 (AKI como broker MCP Tier 0).
- [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md) (principal consumidor userspace).

---

## 4. `hal` (Hardware Abstraction Layer)

### 4.1 Identidad

- Nombre: `hal` (kebab) · `HAL` (Pascal, UI raro) · `hal` (código).
- Lenguaje: C + ASM (mínimo necesario por arch).
- Base: propio.
- Licencia: MIT (código propio).
- Posición: ring 0; capa bajo `linux-fork` que abstrae especificidades del arch (boot, page tables, syscall entry, interrupt controllers).

### 4.2 Responsabilidades

- **x86_64** (`kernel/hal/x86_64/`): boot 64-bit, APIC, MSR access, syscall/sysret entry, page tables 4/5-level.
- **aarch64** (`kernel/hal/aarch64/`): boot EL1, GIC v3, sysreg access, SVC entry, page tables (4KB granule, VA48).
- **common** (`kernel/hal/common/`): headers + interfaces compartidas (`arch.h`, `hal.h`).
- **No**: drivers de dispositivos (eso es `linux-fork/drivers/`).

### 4.3 Interfaces públicas

| Interfaz | ABI |
|---|---|
| API `hal/common/hal.h` (boot, IRQ enable/disable, MMU init) | **estable v1** entre arches |
| Punto entrada syscall (`syscall.S`, `svc.S`) | privado (consumido por kernel) |

### 4.4 Dependencias

- Build: `winx-devkit-iso` Stage 2 (gcc/clang con cross-compile).
- Runtime: hardware del arch (UEFI x86_64 o UEFI/u-boot aarch64).

### 4.5 Configuración

- `kernel/Kconfig.winx` selecciona arch.
- Defconfigs `defconfig-x86_64`, `defconfig-aarch64`.

### 4.6 Privacidad y seguridad

- Sin red.
- Boot validado por Secure Boot (x86_64) / Verified Boot (aarch64) cuando disponible v1.x.
- Hardening: SMEP/SMAP/UMIP (x86_64), PAN/UAO (aarch64), KPTI siempre activado.

### 4.7 Empaquetado y build

- Compilado in-tree con kernel; no es paquete separado.
- Multi-arch: x86_64 + aarch64 obligatorio.
- Reproducible: sí.

### 4.8 Tests

- Boot QEMU para ambas arches (gate CI).
- Tests kunit en `hal/common/tests/` (cuando exista).
- Validar context switch < N ciclos en cada arch.

### 4.9 Métricas

| Métrica | v1.0 |
|---|---|
| Boot a primera syscall NT (QEMU x86_64) | <1 s |
| Boot a primera syscall NT (QEMU aarch64) | <1.5 s |
| Overhead syscall path NT vs Linux raw | <10% |

### 4.10 Gaps

- riscv64 evaluado para v2.x (no v1.0).
- Soporte raw Apple Silicon (M1/M2) en aarch64 — depende de drivers asahi-linux upstream.

### 4.11 Referencias

- [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) §4.
- [../../kernel/hal/](../../kernel/hal/).
- ADR-0002 (multi-arquitectura).

---

## 5. Cross-cutting Tier 0

### 5.1 Cadena de boot

UEFI/u-boot → GRUB → kernel WinX (`linux-fork` + `winx-nt` built-in + `hal` arch) → carga módulo `aki` → handoff a `winxos-init` (Tier 1).

### 5.2 Identidad WinX vs Linux (Plan A)

- `uname -s` = `Linux` (inmutable, para compat glibc/systemd/wine/docker).
- `/proc/version` = `Linux ... +winx-<ver>`.
- `/etc/os-release` = `ID=winx`, `NAME="WinX"`.
- `/sys/kernel/winx/{version,identity,aki_module}` para introspección.
- Ver [../../kernel/README.md](../../kernel/README.md) §"Identidad WinX vs Linux".

### 5.3 ABI estable v1.0

- Tabla syscalls NT (`kernel/winx-nt/syscalls.def`).
- API HAL común (`kernel/hal/common/hal.h`).
- Socket AKI MCP (`/run/winx/aki.sock`).
- Sysfs identity (`/sys/kernel/winx/*`).

Cambios incompatibles requieren ADR + bump major.

### 5.4 §8.3 — bloqueado para agente automático

- `kernel/winx-nt/syscalls.def`.
- `kernel/aki/` (cualquier cambio en superficie MCP).
- Hardening defconfig (cambios deben pasar revisión humana).

### 5.5 Reproducibilidad y firma

- Todo el bundle `winx-kernel-<ver>-<arch>.tar.zst` debe dar hash bit-a-bit idéntico entre dos builders independientes (gate ADR-0007).
- Firma `release.key` (minisign Ed25519). Cache builds firmados con `cache.key` (ADR-0017).

---

## 6. Métricas globales Tier 0

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Boot QEMU x86_64 a `winxos-init` | <5 s | <3 s | <2 s |
| Boot QEMU aarch64 a `winxos-init` | <7 s | <4 s | <3 s |
| RAM kernel idle (x86_64) | <80 MB | <60 MB | <50 MB |
| Syscalls NT implementadas | 135 | 270 | 450 |
| Tools AKI MCP | 0 | 5 | 12 |

---

## 7. Roadmap de la propia spec

| Versión | Cambios | Trigger |
|---|---|---|
| v0.1 | Borrador inicial | hoy |
| v0.2 | Tabla `syscalls.def` completa enlazada con cobertura | sync con Tier 1 ntdll |
| v0.3 | Tool catalog AKI MCP formal | gap aki-1 cerrado |
| v1.0 | FREEZE ABI syscalls.def + HAL API + AKI socket | release WinX v1.0 |

---

## 8. Gaps específicos de esta spec

| # | Acción | Trigger |
|---|---|---|
| K0.1 | Implementación real patch 0003 (banner) y 0004 (sysfs identity) | Bloquea consumo desde Tier 1 (gap S1 / H5) |
| K0.2 | Defconfig WinX hardened (checklist kernel-hardening) | Antes v0.5 |
| K0.3 | Catálogo formal tools AKI MCP (gap aki-1) | Antes v0.5 (consumidor Tier 3) |
| K0.4 | Automatización rebase LTS minor en CI | Antes v1.0 |
| K0.5 | Política plugins MCP terceros | Antes v1.0 |

Se trasladan a [../PENDIENTES.md](../ROADMAP.md) sección Tier 0.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Relacionados**: [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [../../kernel/README.md](../../kernel/README.md), [tier1-system-base.md](tier1-system-base.md), [../decisions/ADR-0009-linux-base-and-winx-nt.md](../decisions/ADR-0009-linux-base-and-winx-nt.md), [../decisions/ADR-0010-aki-mcp-broker-tier0.md](../decisions/ADR-0010-aki-mcp-broker-tier0.md)
