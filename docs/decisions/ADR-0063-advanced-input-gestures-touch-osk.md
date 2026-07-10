# ADR-0063: Entrada avanzada — gestos `libinput`, táctil `wl_touch`, teclado en pantalla (`input-method-v2`) y perfil tablet

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop — compositor + panel)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0031](ADR-0031-compositor-direct-scanout-vrr.md),
  [ADR-0002](ADR-0002-multi-architecture.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-2](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog pedía "gestos trackpad" y "layout táctil / nubixOS para tablets" (< 1280 px). En un
web-OS se resolvía con *pointer events*; en WinX la entrada la procesa el compositor vía
`libinput`. Las tablets son un caso de uso de primer orden en aarch64 ([ADR-0002]). Faltaban:
gestos multitáctiles, entrada `wl_touch` de primera clase, un teclado en pantalla (OSK) y un
perfil de panel responsive.

## Decisión

1. El **compositor** reconoce gestos `libinput` (swipe 3/4 dedos, pinch) y los mapea a acciones
   del WM: swipe-3-arriba → Mission Control (OS-3.4); swipe-3-horizontal → cambiar espacio
   (OS-8); pinch-out → app drawer; pinch-in → escritorio. Configurable. Expone
   `zwp_pointer_gestures_v1` a clientes que lo soporten.
2. **Táctil**: `wl_touch` end-to-end (tap=click, long-press=click-derecho, arrastre), scroll
   cinético y *edge swipe*. Rotación por `iio-sensor-proxy` opcional.
3. **OSK**: el compositor implementa `input-method-v2` + `text-input-v3`. El teclado es un
   cliente `layer-shell`; se **reutiliza un OSK OSI** (`wvkbd`/`squeekboard`) antes de escribir
   uno propio (ponytail, NOTAS-INGENIERIA.md §8.5). Layouts ES/EN/FR alineados con [ADR-0067].
4. **Perfil tablet** en `winx-panel`: breakpoint < 1280 px, *touch targets* ≥ 44 px, dock/iconos
   ampliados, TopBar compacta; seleccionable como modo de sesión.

## Consecuencias

**Positivas**: experiencia táctil y de trackpad nativa; reaprovecha la lógica de spaces/Mission
Control del compositor; tablets ARM64 de primera clase.
**Negativas / a gestionar**: la calibración de gestos depende del driver/hardware; el OSK
externo añade una dependencia que debe empaquetarse y mantenerse al día.

## Referencias

`libinput` gestures, Wayland `wl_touch`, `zwp_pointer_gestures_v1`, `input-method-unstable-v2`,
`text-input-unstable-v3`.
