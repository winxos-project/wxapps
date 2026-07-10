# ADR-0056: `uxtheme.dll` fijada como Tier 1 (no Tier 2)

- Estado: aceptado
- Tier afectado: 1 (Sistema Base)
- Autores: @core-team
- Fecha: 2026-06-05
- Supersede / Consolida: —
- Gate §8.3: No (no toca `syscalls.def` ni OpenAPI v1)
- Documentos relacionados: [ADR-0020](ADR-0020-win32-dlls-fork-strategy.md) (fork DLLs Win32), [ADR-0022](ADR-0022-wine11-arm64ec-hangover.md) (Win32-on-ARM64)

---

## Contexto

`uxtheme.dll` implementa el sistema de temas visuales de Windows (visual styles).
Inicialmente se asumió Tier 2 (desktop) porque afecta la apariencia de apps Win32.

Sin embargo, la DLL debe estar disponible **antes** de que arranque el compositor,
porque `user32.dll` y `gdi32.dll` (Tier 1) llaman a funciones de `uxtheme.dll`
durante la inicialización de ventanas.

## Decisión

`uxtheme.dll` se clasifica como **Tier 1 — Sistema Base**, no Tier 2.

- Ubicación: `subsystems/winx-uxtheme/` (ya existe como scaffold).
- Compilada como DLL PE x86_64 y aarch64 junto al resto de `subsystems/`.
- Depende de: `user32.dll`, `gdi32.dll`, `ntdll.dll` (todas Tier 1).
- No depende del compositor (Tier 2) ni de componentes React.

## Consecuencias

- El buildfile de Tier 1 incluye `winx-uxtheme` en su lista de DLLs PE.
- Tier 2 (apps React+MUI) sigue usando `@winxos/theme` para su sistema de temas.
- Compatibilidad: apps Win32 que llamen `SetWindowTheme` / `IsThemeActive` obtendrán respuesta sin el compositor activo.

## Referencias

- [ADR-0022](ADR-0022-wine11-arm64ec-hangover.md) — Win32-on-ARM64 sobre Wine 11.
- Fase 2 ROADMAP §4.2.
