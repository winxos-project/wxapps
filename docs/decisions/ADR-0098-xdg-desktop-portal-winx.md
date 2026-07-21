# ADR-0098: Portal XDG de WinX (xdg-desktop-portal-winx)

- **Estado**: aceptado
- **Tier afectado**: 2/3 (`apps/xdg-desktop-portal-winx/`, C++)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0030](ADR-0030-jarwinx-files-react-mui.md) (FileChooser), [ADR-0064](ADR-0064-screencapture-screencast-presentation.md) (Screenshot/ScreenCast), [ADR-0026](ADR-0026-compositor-tier2-wlroots.md) (compositor), [ADR-0003](ADR-0003-privacy-by-design.md)

> Documenta retroactivamente un área construida (`xdg-desktop-portal-winx`) sin ADR canónico del
> portal (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

Las apps sandboxed y Wayland necesitan un backend de `xdg-desktop-portal` (D-Bus) para
operaciones que requieren mediación del escritorio: elegir ficheros, capturar pantalla, ajustes,
impresión. WinX provee su propio backend integrado con el compositor ([ADR-0026](ADR-0026-compositor-tier2-wlroots.md))
y el explorador ([ADR-0030](ADR-0030-jarwinx-files-react-mui.md)).

## Decisión

`apps/xdg-desktop-portal-winx/` (C++/CMake) implementa el backend de portal de WinX. Interfaces:

- **FileChooser** — implementada, integrada con `jarwinx-files`.
- **Screenshot / ScreenCast** — previstas ([ADR-0064](ADR-0064-screencapture-screencast-presentation.md)), pendientes.
- **Settings / Print** — pendientes.

Reglas:

1. **Frontera de confianza**: los datos D-Bus del cliente (títulos, rutas) son **no confiables**.
   Nunca se interpolan en `system()`/shell; se invoca con `g_spawn_*` y `argv` explícito.
2. Sin red ni telemetría ([ADR-0003](ADR-0003-privacy-by-design.md)); solo D-Bus de sesión.

## Consecuencias

- **Positivas**: apps Wayland/sandboxed obtienen file-picker nativo; base para Screenshot/ScreenCast.
- **Riesgos**: faltan interfaces (Screenshot/Settings/Print); cada una es una superficie a endurecer.

## Verificación

- Fix de seguridad: inyección de shell en FileChooser eliminada (`g_spawn_sync` + argv, sin tempfile
  predecible); compila con `-Wall -Wextra` + glib — commit `b394d39`.
- [ ] Implementar Screenshot ([ADR-0064](ADR-0064-screencapture-screencast-presentation.md)), Settings y Print.

## Referencias

- [ADR-0030](ADR-0030-jarwinx-files-react-mui.md), [ADR-0064](ADR-0064-screencapture-screencast-presentation.md), [ADR-0026](ADR-0026-compositor-tier2-wlroots.md).
