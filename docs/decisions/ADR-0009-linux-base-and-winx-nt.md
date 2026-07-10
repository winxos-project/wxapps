# ADR-0009: Linux 6.x LTS como base + subsistema NT propio (WinX-NT) en lugar de fork puro de NT o de ReactOS

- **Estado**: aceptado
- **Tier afectado**: 0 (kernel)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [02_Sistema_Base.md](../02_Sistema_Base.md), [06_Fuentes_OSS.md](../06_Fuentes_OSS.md)

---

## Contexto

WinX necesita un kernel que combine:

1. **Estabilidad y soporte de hardware** comparable al estado del arte 2026.
2. **Semántica NT** suficiente para ejecutar apps Win32 nativamente (handles, objects, IRPs, registry, SIDs/ACLs).
3. **Drivers ARM** maduros (Asahi, Mali, V3D, etc.).
4. **Scheduler, networking, FS** probados a escala.

Opciones evaluadas:

- **A. Fork puro de Windows NT** → imposible (cerrado, sin código fuente legal).
- **B. ReactOS standalone** → ReactOS es excelente como referencia clean-room de NT, pero su kernel está lejos de la madurez de hardware/driver necesaria, especialmente en ARM64.
- **C. Fork del kernel de NT vía leaks** → ilegal y descartado por completo.
- **D. Linux 6.x LTS + módulos kernel-space que aporten semántica NT (PM/MM/IO/OB/RM/SRM) + DLLs Win32 en userspace** → **elegida**.

## Decisión

### Capas del kernel WinX

```
┌──────────────────────────────────────────────────────────────┐
│  Ring 0 — KERNEL WinX                                        │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  WinX-NT Subsystem  (PM · MM · IO · OB · RM · SRM)   │    │
│  │  AKI / MCP Broker   (módulo cargable independiente)  │    │
│  └──────────────────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Linux 6.18 LTS Fork (scheduler · vfs · net · ipc)   │    │
│  └──────────────────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  HAL — hal/x86_64/  ·  hal/aarch64/                  │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
```

### Decisiones específicas

1. **Linux LTS** como base. La base **única y vigente es `6.18.1-winx1`** (Linux 6.18 LTS) para toda la línea de release (ver «Base Linux» más abajo). La regla permanente es: la base sigue siempre la LTS vigente al ciclo mayor en curso, sin tocar el árbol ya liberado de la versión anterior.
2. **WinX-NT** como conjunto de módulos kernel + servicios in-kernel que aportan la semántica NT:
   - **PM** (Process Manager): procesos, threads, jobs, sesiones (compatible con la NT process tree).
   - **MM** (Memory Manager): sections, working set, VADs, large pages.
   - **IO** (I/O Manager): IRPs, device objects, file objects, IRQL.
   - **OB** (Object Manager): namespace `\??\`, handles, object types.
   - **CM** (Configuration Manager): registry hives `regf` (HKLM/HKCU/...).
   - **SE/SRM** (Security Reference Monitor): SIDs, ACLs, tokens, mapeo SID↔UID/GID POSIX.
   - **EX**: atom tables, callbacks, mutex, etc.
3. **Base clean-room**: el código de WinX-NT se basa en la **referencia ReactOS** (GPL 2.0 / LGPL), no en leaks ni en NT propietario. Para componentes incompatibles con la inclusión in-kernel (licencia GPL+ vs Linux GPLv2-only) se reimplementan o se llevan a Tier 1 userspace (ej. `lsass`).
4. **HAL propia minimalista** por arquitectura, **no** la HAL de NT5/ReactOS. Solo lo necesario para arrancar y exponer interrupts, timers, paginación, syscall stubs.
5. **AKI** (AI Kernel Interface) vive en Tier 0 como **módulo independiente cargable**. El kernel arranca sin AKI. Ver [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md).
6. **NT syscall surface** ≈ 450 syscalls compatibles con NT6 (Vista+), congeladas como ABI a partir de v1.0 (`kernel/winx-nt/syscalls.def` es la fuente de verdad y requiere aprobación humana para cambiar, [.github/PROJECT-GUIDELINES.md §8.3](../../.github/PROJECT-GUIDELINES.md)).
7. **API Win32 no se expone desde el kernel**. Las DLLs `kernel32`, `user32`, `gdi32`, `advapi32`, etc. viven en Tier 1 (`subsystems/win32/`) y traducen Win32 → NT syscalls. Esto preserva la regla de tiers (ADR-0001) y permite usar las DLLs forkeadas de **Wine 11** como base (ADR-0022).
8. **Reutilizar drivers Linux nativos**. No se implementará wrapper WDM/KMDF en v1.0 (es un proyecto de 5+ años). Para hardware con driver solo-Windows, se documenta incompatibilidad y se propone alternativa.

## Alternativas consideradas

### Alternativa A — Fork puro de Windows NT
- **Descartada**: imposible legalmente (código cerrado, sin fuente legal disponible). Cualquier intento basado en leaks es ilegal y viola los términos de licencia de Microsoft.

### Alternativa B — ReactOS standalone como base de kernel
- Pros: implementación clean-room NT ya existente; años de ingeniería inversa compatible.
- Contras: kernel ReactOS muy lejos de la madurez en hardware/drivers 2026; aarch64 inexistente; sin scheduler moderno ni soporte Wayland; comunidad pequeña para el mantenimiento de bajo nivel.
- **Descartada**: insuficiente madurez de hardware especialmente en ARM64. Se usa como **referencia de implementación NT** (clean-room), no como base ejecutable.

### Alternativa C — NT vía leaks de código fuente
- **Descartada**: ilegal, incompatible con OSS, incompatible con el proyecto. Mencionado solo para ser explícitos.

### Alternativa D — Linux puro con POSIX (sin capa NT, Wine como único Win32)
- Pros: más simple; sin módulos in-kernel adicionales; Wine ya existente.
- Contras: semántica NT no disponible en kernel-space → imposibilidad de csrss, lsass, driver NDIS, services nativos; apps Win32 se ejecutan solo vía Wine x86 (sin apps Win32 ARM64).
- **Descartada**: WinX necesita la semántica NT en kernel-space para soportar apps Win32 nativas (ARM64 especialmente) y el modelo de seguridad NT completo.

## Consecuencias

### Positivas

- Hereda hardware support, scheduler, networking, drivers de Linux 6.x LTS.
- Tiempo a "boot real" reducido a meses, no años (vs reimplementar NT desde cero).
- Aarch64 funciona desde día uno gracias al ecosistema Linux ARM.
- Compatibilidad legal: todo el código es OSS auditable, sin riesgo de leaks.

### Negativas / riesgos

- Algunos comportamientos NT exóticos pueden requerir cambios en VFS/scheduler de Linux. Mitigación: parches mantenidos en `kernel/linux-fork/patches/`, intentar upstreamear lo viable.
- Convivencia de dos modelos de objetos (Linux fd vs NT handle). Mitigación: bridge unidireccional NT→fd en Object Manager, documentado.
- Licencia: el subsistema WinX-NT in-kernel hereda **GPLv2-only** (Linux); cualquier código kernel-space debe ser compatible. Componentes BSD/LGPL/MIT van a userspace.

### Acciones derivadas

- [ ] Documentar bridge NT-handle ↔ Linux-fd en `docs/manuals/architecture/`.
- [ ] Mantener `kernel/linux-fork/patches/` con índice de parches y estado de upstream candidatura.
- [ ] Congelar `kernel/winx-nt/syscalls.def` como contrato ABI en v1.0 (requiere aprobación humana per PROJECT-GUIDELINES §8.3).
- [ ] Implementar test de regresión de syscall surface en CI.

## Base Linux — única y vigente: **6.18.1-winx1**

> **La base del kernel WinX es Linux 6.18 LTS, versión exacta `6.18.1-winx1`.** Esto aplica a
> **toda** la línea de release (v1.0 GA y posteriores): es lo que compila el árbol, lo que imprime
> el banner (`0004-winx-kernel-banner.patch`), lo que fija `LINUX_VERSION` y lo que arrancan las
> ISOs rc11/rc12 firmadas (NOTAS-INGENIERIA.md §4.2, [RELEASE-1.0](../RELEASE-1.0.md)). **No hay** base 6.12
> en ninguna línea publicada.

| Base Linux | Estado | Notas |
| --- | --- | --- |
| **`6.18.1-winx1`** (Linux 6.18 LTS, soporte ~2028) | **vigente — única** | EEVDF maduro, NUMA, HW ARM64/NPU reciente; NTSYNC mainline sin backports. Banner/`LINUX_VERSION`/ISOs = `6.18.1-winx1`. |
| ~~6.12 LTS~~ | **descartada (plan no materializado)** | Un plan temprano congelaba v1.0 sobre 6.12; la línea se **rebaseó a 6.18.1 antes de cualquier GA**. Las menciones a "6.12" (ADR-0048, repos `linux-6.12.90` archivados) son **histórico**, no la base vigente. |

Esta sección absorbe la antigua decisión de rebase (antes ADR independiente del 2026-06-02): la
base del kernel tiene **una única fuente de verdad = `6.18.1-winx1`**. Futuras rebases mayores
seguirán la LTS vigente del ciclo, sin tocar el árbol ya liberado.

Reglas de futuros rebases mayores (a la siguiente LTS, partiendo de `6.18.1-winx1`):

1. **El ABI de `kernel/winx-nt/syscalls.def` (450 entradas, RF3) no cambia con el rebase**: se rebasa la base Linux, no el contrato NT. Validación contra `freeze-guard` (ver ADR de ABI Freeze).
2. Re-aplicar los parches WinX (`winx-nt-syscall-table`, `aki-module-hook`, `winx-kernel-banner`, `winx-sysfs-identity`) sobre la rama nueva vía `tools/kernel/apply-winx-patches.sh <tree>`.
3. Actualizar `LINUX_VERSION`, `Kconfig.winx`, banners y `sysfs_identity` a la versión nueva.
4. Pasar boot QEMU x86-64 **y** aarch64 + KASAN/UBSAN, y producir hash reproducible idéntico en la matrix A/B/C.
5. Actualizar `docs/06_Fuentes_OSS.md` (fila Linux Kernel) a la LTS vigente.

## Verificación

- `nm -D kernel/winx-nt/winx_nt.ko | grep -v "linux_kernel"` no devuelve símbolos de módulos no-GPL.
- `freeze-guard.yml` confirma `syscalls.def` sin cambios tras cualquier rebase; `repro-build.yml` produce hash idéntico en ambas arch.
- `make test ARCH=x86_64 TARGET=tier0` y `ARCH=aarch64` pasan sin errores.
- `scripts/check-nt-syscalls.sh` verifica que `syscalls.def` tiene exactamente N entradas sin cambios no aprobados.
- Boot QEMU minimal (sin Tier 1+) arranca a prompt sin crash ni panic.

## Referencias

- [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) — visión técnica completa Tier 0.
- [02_Sistema_Base.md](../02_Sistema_Base.md) — ntdll y DLLs Win32 sobre la NT syscall surface.
- [06_Fuentes_OSS.md](../06_Fuentes_OSS.md) — origen y licencia de cada componente.
- [.github/PROJECT-GUIDELINES.md §8.3](../../.github/PROJECT-GUIDELINES.md) — `syscalls.def` requiere aprobación humana.
