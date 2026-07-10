# ADR-0013: Adopción de NTSYNC para sincronización NT acelerada por kernel

- **Estado**: aceptado
- **Tier afectado**: 0 + 1
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Supersedes**: —
- **Documentos relacionados**: [docs/MEJORAS.md §14.2](../../archivo/docs/MEJORAS.md), [ADR-0009](ADR-0009-linux-base-and-winx-nt.md), [ADR-0019](ADR-0019-ntdll-fork-strategy.md)

## Contexto

Las primitivas de sincronización NT (eventos, mutexes, semáforos, keyed events)
emuladas en userspace son un cuello de botella clásico para apps Win32
multihilo, juegos y software profesional con muchos locks. El driver **NTSYNC**
ya es **mainline en Linux** y expone estas primitivas aceleradas por kernel; Wine
upstream lo usa por defecto donde está disponible.

WinX-NT (Tier 0) y `ntdll` (Tier 1) hoy emulan estas primitivas en userspace.
NTSYNC entra de forma natural tras el rebase a 6.18 LTS (ADR-0009), donde el
driver está disponible sin backports.

## Decisión

Integrar **NTSYNC** en la ruta de sincronización de WinX-NT/`ntdll`:

1. `ntdll` usa `/dev/ntsync` (NTSYNC) cuando el kernel lo expone; degrada a
   emulación userspace si no está disponible (compatibilidad).
2. El kernel WinX habilita `CONFIG_NTSYNC` en `Kconfig.winx`.
3. Planificado para **v1.3**, condicionado a ADR-0009 (6.18 LTS) o backport.

## Alternativas consideradas

### Alternativa A — Emulación userspace pura (estado actual)
- Pros: sin dependencia de kernel.
- Contras: cuello de botella en apps multihilo/juegos.
- Descartada porque: NTSYNC mainline ofrece ganancia material sin coste de mantenimiento.

### Alternativa B — esync/fsync (eventfd)
- Pros: disponible sin NTSYNC.
- Contras: semántica NT imperfecta; deprecado en favor de NTSYNC upstream.
- Descartada porque: NTSYNC es la dirección oficial y semánticamente correcta.

## Consecuencias

### Positivas
- Mejora notable en apps Win32 multihilo, juegos y software con muchos locks.
- Alinea WinX-NT con la dirección de Wine upstream.

### Negativas / riesgos
- Requiere kernel con NTSYNC (gate sobre ADR-0009).
- Ruta dual (kernel + fallback) que mantener y testear.

### Acciones derivadas
- [ ] Habilitar `CONFIG_NTSYNC` en `kernel/Kconfig.winx`.
- [ ] Implementar detección `/dev/ntsync` + fallback en `ntdll`.
- [ ] Benchmark multihilo (antes/después) en x86-64 y aarch64.

## Verificación

Benchmark de locks/eventos (p. ej. suite de stress NT) muestra mejora con NTSYNC
activo; fallback funciona sin el driver. Tests Tier 1 multihilo verdes en ambas arch.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0009, ADR-0019, ADR-0009
