# ADR-0093: HAL — capa de abstracción de hardware multi-arch (kernel/hal)

- **Estado**: aceptado
- **Tier afectado**: 0 (kernel / `kernel/hal/`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Aprobación §8.3**: concedida (2026-06-19) para las primitivas Ring 0 (LAPIC/GIC MMIO, IDT/IRQ, MMU, timer). No altera el ABI de syscalls ([ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)).
- **Documentos relacionados**: [ADR-0002](ADR-0002-multi-architecture.md) (multi-arch), [ADR-0025](ADR-0025-memory-hardening-cfi-mte.md) (hardening), [ADR-0086](ADR-0086-winx-nt-executive-architecture.md) (ejecutivo NT que la consume), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md)

> Documenta retroactivamente el diseño de un área ya construida (`kernel/hal/`, ~880 LOC)
> que carecía de ADR canónico dedicado (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

WinX-NT (Tier 0) y la HAL deben correr sobre x86-64 **y** aarch64 desde el día uno
([ADR-0002](ADR-0002-multi-architecture.md)). El ejecutivo NT ([ADR-0086](ADR-0086-winx-nt-executive-architecture.md))
necesita una frontera única y portable hacia el hardware: arranque, trampa de syscall,
interrupciones, MMU y temporización. Sin esa frontera, el código del ejecutivo se llenaría
de `#ifdef` por arquitectura y sería intestable.

## Decisión

`kernel/hal/` es la **única** capa que toca registros de hardware y ensamblador. Se organiza en:

- `common/` — contrato neutro de arquitectura (tipos, prototipos `winx_hal_*`, dispatch hacia `Ke`).
- `x86_64/` — entry de arranque, IDT de 256 vectores, **LAPIC xAPIC MMIO** + timer periódico,
  ruta `int 0x2e`/`syscall` → `winx_nt_syscall_dispatch`, consola serie.
- `aarch64/` — entry, **GICv3** (distribuidor/redistribuidor + ICC), `svc` → dispatch, timer.

Reglas:

1. **El ensamblador vive solo en `kernel/hal/`** (verificado por `check-asm-policy.sh` en CI).
2. La HAL **no** depende de Tier 1+ (regla de oro, [ADR-0001](ADR-0001-four-tier-separation.md)).
3. `winx_hal_irq_handler` enruta la IRQ al despacho de `Ke` en ambas arquitecturas
   (aarch64 `ICC_IAR1_EL1`→dispatch→EOI; x86_64 vector→dispatch→LAPIC EOI), con **paridad**
   funcional entre arch ([ADR-0002](ADR-0002-multi-architecture.md)).
4. El toolchain es Clang 18 con CFI ([ADR-0025](ADR-0025-memory-hardening-cfi-mte.md)).

## Consecuencias

- **Positivas**: ejecutivo NT portable sin `#ifdef`; arranque real en QEMU verificable; frontera
  de hardware auditada y aislada; CFI activo en el kernel (el AKI salió a userspace, [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)).
- **Riesgos**: el código Ring 0 es §8.3; requiere validación en HW físico (LAPIC/GIC reales,
  calibración de timer) más allá de QEMU. MTE solo aplica a aarch64 con HW que lo soporte.

## Verificación

- `check-asm-policy.sh` (CI): no hay `asm` inline fuera de `kernel/hal/`.
- Boot en QEMU **SMOKE PASS** en ambas arch (LAPIC+timer / GICv3): commit `ec76d26`.
- [ ] Validación en hardware físico x86-64 y aarch64 (LAPIC/GIC, calibración de timer).

## Referencias

- `kernel/hal/README.md`, [ADR-0002](ADR-0002-multi-architecture.md), [ADR-0086](ADR-0086-winx-nt-executive-architecture.md).
