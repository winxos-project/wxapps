# Spec — winx-launcher (Lanzador de aplicaciones)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) · [../13_ExperienciaWinXOS.md](../13_ExperienciaWinXOS.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-launcher` (*WinX Launcher* — menú de inicio / Launchpad macOS-like).
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr`, Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winx-launcher/`.

## 2. Responsabilidades
- Rejilla de apps a pantalla completa (Launchpad), búsqueda incremental, categorías y **Favoritos** persistentes.
- Lanzar apps `.wxapp` y binarios Win32/PE; menú contextual (fijar al dock, propiedades).
- **No hace**: indexado de archivos/contenido (eso es Spotlight del `winx-panel`, [ADR-0061](../decisions/ADR-0061-winx-shell-experience.md)); se limita a apps.

## 3. Interfaces públicas
- Lee el catálogo de apps instaladas (manifiestos `.wxapp` + `.desktop`); lanza vía AKI `process.spawn`.
- Layer-shell (`wlr-layer-shell`) para el overlay a pantalla completa, gobernado por `winxos-compositor`.
- ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/desktop` (lista de apps), `@winxos/aki`.
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/winx-launcher/` (favoritos, orden, tamaño de rejilla) — persistencia local (no `localStorage` efímero).

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **ninguna**.
- Permiso AKI `process.spawn` (trust L1, declarado en `wxapp.toml`).

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch.

## 8. Tests
- Unitarios del filtro de búsqueda y orden de favoritos; smoke QEMU (abre, busca, lanza app).

## 9. Métricas de éxito
- Apertura del overlay < 120 ms; búsqueda < 8 ms; animación 60 fps.

## 10. Gaps / roadmap
- v1.0: rejilla + búsqueda + favoritos. v1.x: carpetas de apps, sugerencias de JarWinX (apps recientes/contexto).

## 11. Referencias
- [13_ExperienciaWinXOS.md](../13_ExperienciaWinXOS.md), [ADR-0061](../decisions/ADR-0061-winx-shell-experience.md), [ADR-0029](../decisions/ADR-0029-winx-panel-react-mui.md).
