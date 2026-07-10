# ADR-0064: Captura de pantalla — `screencopy`/`image-copy-capture`, ScreenCast por portal + PipeWire y modo presentación

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop — compositor), 3 (portal `xdg-desktop-portal-winx`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0031](ADR-0031-compositor-direct-scanout-vrr.md),
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-3](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

"Grabación de pantalla" se planteaba con `MediaRecorder` del navegador. En WinX la fuente de
imagen la da el compositor (`ext-image-copy-capture-v1` / `wlr-screencopy-unstable-v1`) y la
distribución de streams se hace por **PipeWire** mediada por el **portal XDG** (`ScreenCast`),
que ya provee FileChooser. Además el backlog pedía "modo presentación".

## Decisión

1. El **compositor** implementa `ext-image-copy-capture-v1` (preferente) y/o
   `wlr-screencopy-unstable-v1` como fuente de frames.
2. La **grabación de vídeo y compartición de pantalla** se exponen **solo** a través del backend
   `ScreenCast` del portal XDG sobre **PipeWire**, con **consentimiento explícito** y selector de
   fuente (output/ventana). **Prohibida la captura silenciosa o de fondo** (ADR-0003).
3. **Captura fija** (`winx-screenshot`): área/ventana/pantalla, atajos `Impr Pant` /
   `Meta+Shift+S`, guardado en `~/Imágenes` + "copiar al portapapeles" ([ADR-0062]).
4. **Grabador** (`winx-recorder`): indicador en TopBar (punto rojo), codificación H.264/VP9 con
   componentes OSI (`gstreamer`/`wf-recorder`), salida a `~/Vídeos`.
5. **Modo presentación**: `zwp_idle_inhibit_v1` (inhibe salvapantallas/idle) + ocultar dock/
   TopBar + expandir ventana activa + "no molestar" automático.

## Consecuencias

**Positivas**: captura/streaming estándar y auditable; sin fugas; comparte mecanismo idle con el
lockscreen ([ADR-0065]).
**Negativas / a gestionar**: PipeWire y el portal añaden superficie de servicio; los códecs deben
mantenerse OSI ([ADR-0004]).

## Referencias

`ext-image-copy-capture-v1`, `wlr-screencopy-unstable-v1`, `org.freedesktop.portal.ScreenCast`,
PipeWire, `zwp_idle_inhibit_v1`.
