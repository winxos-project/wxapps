# ADR-0019: Estrategia de fork de `ntdll` desde Wine

- **Estado**: aceptado (aprobación humana 2026-05-29, §8.3)
- **Tier afectado**: 1
- **Autores**: @core-team
- **Fecha**: 2026-05-20

## Contexto

`ntdll.dll` es el punto de entrada userspace para todas las syscalls NT en
WinX. Wine 11 implementa `dlls/ntdll/` con soporte multi-arch (x86_64 y
aarch64), separación `ntdll/unix` (POSIX host) ↔ `ntdll/` (PE Win32),
ARM64EC nativo, y una matriz amplia de tests `winetest`.

Reescribir `ntdll` desde cero (greenfield) implicaría ~50 k LOC, regressions
contra apps reales, y romper compatibilidad de comportamiento (errores
`STATUS_*`, layout TEB/PEB, ordinales) que aplicaciones Windows consumen.
Wine ya resolvió ese problema durante 20 años.

Por contra, `ntdll` en WinX debe dialogar con **WinX-NT** (subsistema NT
propio de Tier 0), no con un host POSIX cualquiera. Las syscalls salen a
través de `kernel/winx-nt/syscalls.def` (ABI congelada v1.0) en lugar del
puente `unix_funcs` que Wine usa contra Linux glibc/Mach.

## Decisión

1. **Fork-and-graft de Wine**. Se importa `wine/dlls/ntdll/` completo dentro
   de `subsystems/ntdll/` (Tier 1), preservando estructura, licencia LGPL
   2.1 original e historial de Wine como `upstream/` (subtree, no
   submodule).
2. **Cambios WinX en `winx/`**: cualquier modificación específica de WinX
   vive en archivos prefijados `winx_*.c` o en `subsystems/ntdll/winx/`.
   Los archivos originales de Wine se tocan solo para hooks puntuales
   marcados con `#ifdef WINX_NT_NATIVE`.
3. **Sustitución de la capa Unix**. `dlls/ntdll/unix/` se reemplaza por
   `subsystems/ntdll/winx-nt/`, que invoca las syscalls de WinX-NT
   directamente (vector `int 0x2e` en x86_64 o `svc #0` en aarch64, con
   números definidos en `kernel/winx-nt/syscalls.def`). El parche de Wine
   queda registrado en `subsystems/ntdll/patches/0001-replace-unix-layer.patch`.
4. **Licencia**: archivos Wine permanecen **LGPL 2.1**. Archivos nuevos
   WinX (en `winx/`) son **dual MIT + LGPL 2.1** para mantener compatibilidad
   de enlace. Header SPDX explícito en cada archivo nuevo.
5. **Sync upstream**: política definida en ADR-0005. `ntdll` resincroniza
   con Wine ≥1 vez/release (rama `wine-11.x`). Baseline migrada de Wine 9.x
   a Wine 11 (ADR-0022).
6. **Tests**: `winetest ntdll` debe pasar al 100 % en x86_64 y aarch64
   antes de cerrar Fase 5. Tests adicionales WinX-NT en
   `tests/integration/ntdll/`.

## Alternativas consideradas

### Alternativa A — Greenfield Rust
- Pros: licencia MIT pura; sin deuda C de Wine; auditoría más fácil.
- Contras: ~3 años de trabajo; rompe compatibilidad sutil con apps Win32;
  duplica esfuerzo ya resuelto por Wine; riesgo de divergencia ABI.
- Descartada porque: el objetivo v1.0 es ejecutar apps Windows, no
  reimplementar Windows.

### Alternativa B — Linkear `libwine.so` y exportar `ntdll` como wrapper
- Pros: cero fork; sync automático con upstream.
- Contras: imposible reemplazar la capa Unix sin parches invasivos; Wine
  asume host Linux puro y bypass de WinX-NT; pierde la razón de ser del
  subsistema NT propio.
- Descartada porque: WinX necesita controlar el camino syscall.

### Alternativa C — Fork ReactOS `ntdll`
- Pros: ya escrito contra un kernel NT real.
- Contras: ReactOS apunta a NT 5.2; muchas APIs modernas (Win10+) faltan;
  comunidad/CI menos activa que Wine; menos soporte aarch64.
- Descartada porque: cobertura de API insuficiente; aarch64 inexistente.

## Consecuencias

### Positivas
- Tiempo a Tier 1 funcional reducido drásticamente.
- Cobertura `winetest` heredada como red de seguridad.
- Multi-arch x86_64 + aarch64 desde día uno (Wine ya lo soporta).

### Negativas / riesgos
- LGPL 2.1 obliga a enlace dinámico (ya alineado con política WinX).
- Deuda de sync con upstream Wine: cada release WinX implica merge.
- Posibles regresiones cuando WinX-NT cambia ABI (mitigado por
  `syscalls.def` congelado v1.0).

### Acciones derivadas
- [ ] Importar `wine/dlls/ntdll/` como subtree en `subsystems/ntdll/upstream/`
      tras finalizar el fetch de Fase 5.
- [ ] Generar parche inicial `0001-replace-unix-layer.patch` (stub).
- [ ] Documentar tabla de syscalls WinX-NT ↔ syscalls Linux equivalentes
      en `kernel/winx-nt/docs/syscall-mapping.md`.
- [ ] Añadir job CI `winetest-ntdll-x86_64` y `winetest-ntdll-aarch64`.
- [ ] Crear ADR-0020 para `kernel32`/`user32`/`gdi32` siguiendo este
      patrón.

## Verificación

- `winetest ntdll` en QEMU x86_64 y aarch64 con 0 fallos críticos.
- Auditoría licencia: cada archivo `subsystems/ntdll/winx/*.c` lleva header
  SPDX dual; cada archivo heredado de Wine conserva su header LGPL.
- CI valida que el commit de sync upstream no toca archivos `winx/`.

## Referencias

- Documentos: [02_Sistema_Base.md](../02_Sistema_Base.md),
  [04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md),
  [06_Fuentes_OSS.md](../06_Fuentes_OSS.md),
  [11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md)
- ADRs relacionados: ADR-0009, ADR-0004, ADR-0005, ADR-0021, ADR-0022
- Upstream: <https://gitlab.winehq.org/wine/wine/-/tree/wine-11.0/dlls/ntdll>
