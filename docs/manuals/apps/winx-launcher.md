# winx-launcher — Guía de uso

> **Tier**: 2 (desktop esencial)
> **App**: `winx-launcher` (`.wxapp` React + MUI sobre `winx-jr`)
> **Spec**: [tier2-winx-launcher.md](../../specs/tier2-winx-launcher.md) · **ADR**: [ADR-0061](../../decisions/ADR-0061-winx-shell-experience.md)
> **Última actualización**: 2026-06-24 (rc12)

---

## 1. Qué es

El **lanzador de aplicaciones** de WinX OS, estilo Launchpad de macOS: una rejilla a pantalla completa,
con efecto Glass, desde la que abres cualquier app instalada (`.wxapp` o Win32/PE).

## 2. Uso

- **Abrir**: icono del dock, tecla de lanzador del teclado, o `«Hola JarWinX, abre el lanzador»`.
- **Buscar**: empieza a escribir para filtrar por nombre/categoría.
- **Favoritos**: clic derecho → *Añadir a favoritos*; se mantienen entre sesiones.
- **Fijar al dock / propiedades**: menú contextual por app.

## 3. Notas

- El lanzador solo gestiona **apps**. La búsqueda de archivos y contenidos es **Spotlight** del panel
  (`winx-panel`), no el lanzador.
- Lanza procesos a través del AKI (`process.spawn`); no requiere privilegios.

## 4. Privacidad

- Sin telemetría, sin red. Favoritos y orden se guardan en `~/.config/winx/winx-launcher/`.

## 5. Referencias
- [tier2-winx-launcher.md](../../specs/tier2-winx-launcher.md) · [13_ExperienciaWinXOS.md](../../13_ExperienciaWinXOS.md) · [winx-settings.md](winx-settings.md).
