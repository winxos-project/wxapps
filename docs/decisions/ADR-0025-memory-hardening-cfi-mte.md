# ADR-0025: Endurecimiento de memoria — CFI, stack-clash y MTE (ARM64)

- **Estado**: aceptado
- **Tier afectado**: 1 (Sistema Base) + 0
- **Autores**: @core-team
- **Relacionado**: [ADR-0072](ADR-0072-cfi-rust-kernel-toolchain.md) documenta la exclusión CFI ⊥ Rust-in-kernel (rustc 1.85) y su resolución vía ADR-0071.
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.4](../../archivo/docs/MEJORAS.md), [04_Multi-arquitectura](../../.github/PROJECT-GUIDELINES.md)

## Contexto

Los subsistemas C/C++ (ntdll, DLLs Win32, csrss) son superficie clásica de
explotación de memoria. Las flags de endurecimiento del toolchain
(`-fcf-protection`, `-fstack-clash-protection`, `_FORTIFY_SOURCE`) y, en ARM64,
**MTE (Memory Tagging Extension)** no están aún sistematizadas. Rust ya aporta
seguridad de memoria donde se usa, pero hay mucho C/C++ por endurecer.

## Decisión

Aplicar endurecimiento de memoria transversal en el build de Tier 0/1:

1. **CFI**: `-fcf-protection` (x86-64 CET) y branch protection (`-mbranch-protection`)
   en ARM64.
2. **Stack-clash protection** (`-fstack-clash-protection`) + `_FORTIFY_SOURCE=3`.
3. **MTE** en ARM64 para asignaciones del sistema base donde el HW lo soporte
   (detección en runtime, degradación segura).
4. **Migración incremental a Rust** de componentes C/C++ de alto riesgo cuando sea
   viable (sin romper ABI).
5. Planificado para **v1.4** (endurecimiento).

## Consecuencias

### Positivas
- Mitiga clases enteras de exploits (ROP/JOP, overflow de stack, use-after-free
  con MTE).

### Negativas / riesgos
- MTE tiene coste de rendimiento/memoria; activar selectivamente.
- Algunas flags pueden requerir parches en forks upstream.

### Acciones derivadas
- [ ] Flags CFI/stack-clash/FORTIFY en los toolchain files de Tier 0/1.
- [ ] Soporte MTE opt-in (runtime detect) en el allocator del sistema base ARM64.
- [ ] Lista de componentes C/C++ candidatos a reescritura en Rust.

## Verificación

Verificar flags en binarios resultantes (`checksec`-equiv); test MTE en HW/QEMU
ARM64 que detecta un overflow tagueado; CI multi-arch verde.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0001
