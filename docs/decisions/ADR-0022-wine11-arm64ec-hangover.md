# ADR-0022: Win32-on-ARM64 sobre Wine 11 (ARM64EC) + Hangover

- **Estado**: aceptado
- **Tier afectado**: 1
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Supersedes**: — (actualiza la baseline de import de ADR-0019, ADR-0020; supersede el rol del addon `fex-emu`)
- **Documentos relacionados**: [docs/MEJORAS.md §14.2](../../archivo/docs/MEJORAS.md), [ADR-0019](ADR-0019-ntdll-fork-strategy.md), [ADR-0020](ADR-0020-win32-dlls-fork-strategy.md)

## Contexto

El diseño original (ADR-0019/0021) planeaba forkear las DLLs Win32 desde
**Wine 9.x** y ejecutar binarios x86-64 sobre ARM64 mediante **FEX-Emu** como
capa propia separada (`addons/fex-emu`, RF1). En Q2 2026:

- **Wine 11** emula x86-64 sobre ARM64 nativamente vía **ARM64EC** (solo se
  emula el código de la app, no todo Wine → mucho más rápido).
- **Hangover 11** integra Wine + FEX/Box64 de forma probada y mantenida upstream.

Además, las 6 DLLs Tier 1 (`ntdll`, `kernel32`, `user32`, `gdi32`, `advapi32`,
`msvcrt`) siguen **MANIFEST-ONLY** en el código (no se ha hecho aún el import).
Esto convierte el momento en óptimo para cambiar la baseline **antes** de
escribir código y evitar re-trabajo.

## Decisión

1. La **baseline de import** de ADR-0019/0021 pasa de Wine 9.x a **Wine 11**.
2. La ruta Win32-on-ARM64 primaria es **ARM64EC** (Wine 11); **Hangover 11** es
   la capa de emulación para binarios x86-64 puros.
3. El addon propio `addons/fex-emu` queda **marcado como candidato a
   deprecación**: su función (binfmt x86-64→intérprete) la cubre Hangover. Se
   mantiene como fallback hasta validar Hangover en HW ARM64 real.
4. El import efectivo se planifica para **v1.3** (Win32-on-ARM + Mesh).

## Alternativas consideradas

### Alternativa A — Mantener Wine 9.x + FEX propio
- Pros: diseño ya documentado.
- Contras: emula todo Wine (lento); más código propio que mantener; diverge de upstream.
- Descartada porque: Wine 11 ARM64EC es estrictamente superior en rendimiento y mantenimiento.

### Alternativa B — Box64 directo sin Hangover
- Pros: ligero.
- Contras: integración manual con Wine; sin la cobertura de Hangover.
- Descartada porque: Hangover ya integra y prueba Wine+FEX/Box64.

## Consecuencias

### Positivas
- Menor superficie de mantenimiento (se elimina integración FEX propia).
- Apps Win32 ARM64 más rápidas (emulación selectiva ARM64EC).
- Convergencia con upstream Wine.

### Negativas / riesgos
- Dependencia de la madurez de ARM64EC en la rama estable de Wine (validar antes de migrar).
- Re-validación de las DLLs forkeadas sobre la nueva baseline.

### Acciones derivadas
- [ ] Actualizar ADR-0019/0021: baseline Wine 9.x → Wine 11.
- [ ] Actualizar `docs/06_Fuentes_OSS.md` (Wine 9.x → 11; añadir Hangover 11).
- [ ] Marcar `addons/fex-emu/manifest.toml` como `deprecated = true` (candidato, no eliminar aún).
- [ ] PoC Hangover 11 en HW ARM64 (RPi5 / X13s / Ampere).

## Verificación

Smoke test Win32 (notepad/cmd) sobre ARM64 vía ARM64EC y vía Hangover; medición
tokens/s y latencia frente a FEX. `privacy-audit.yml` verde (Hangover sin red).

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md), [06_Fuentes_OSS.md](../06_Fuentes_OSS.md)
- ADRs relacionados: ADR-0019, ADR-0020, ADR-0013
