# ADR-0062: Portapapeles del sistema — `wl_data_device`, gestor de historial (`ext-data-control-v1`) y DnD entre apps

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop — compositor + panel), 0 (AKI, puente `clipboard.*`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0031](ADR-0031-compositor-direct-scanout-vrr.md),
  [ADR-0017](ADR-0017-aki-clipboard-tools.md),
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-1](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El doc de experiencia (nubixOS) modelaba copiar/pegar como un "clipboard compartido" en
`localStorage` entre `<div>`s React. En WinX cada app es una ventana Wayland real; la
transferencia de datos la gobierna el compositor vía `wl_data_device` (selección y DnD) y
`zwp_primary_selection_v1` (selección primaria/botón central). No existía aún un **gestor de
historial** ni el cableado real del grupo de tools `clipboard.*` del AKI ([ADR-0017]) al
`data-device` (hoy stub). Este ADR fija el mecanismo nativo y su política de privacidad.

## Decisión

1. El **compositor** implementa `wl_data_device_manager`, `zwp_primary_selection_v1` y DnD
   (`wl_data_device` drag) como única vía de intercambio entre apps. Nada de portapapeles
   simulado en la capa React.
2. El **historial** de portapapeles lo provee un cliente privilegiado del panel (`winx-clipd`)
   mediante `ext-data-control-v1` (observa la selección sin robar foco). UI en `winx-panel`
   (`Meta+V`): preview, fijar, borrar, límite configurable.
3. **Privacidad (ADR-0003)**: el historial vive **solo en memoria** por defecto; persistir a
   disco es opt-in y **cifrado**. Las entradas de apps que marquen el contenido como sensible
   (campos password / `content-hint`) **no se historizan**. Reinicio del panel ⇒ historial
   vacío salvo opt-in.
4. El puente **AKI `clipboard.*`** ([ADR-0017]) se conecta al `data-device` real con trust
   **L2** (confirmación humana antes de que un agente lea/escriba la selección).
5. DnD entre apps (`wl_data_device` drag) es la vía canónica para "arrastrar archivo a app"
   (p. ej. soltar imagen en el visor, adjuntar en correo).

## Consecuencias

**Positivas**: interoperabilidad estándar con cualquier cliente Wayland; aislamiento real entre
apps; sin egress; el agente IA opera el portapapeles bajo gate explícito.
**Negativas / a gestionar**: `ext-data-control-v1` es un protocolo wlroots — fijar versión en
el prefix del compositor; el historial cifrado opt-in añade gestión de clave (reusar keyring).

## Referencias

Wayland `wl_data_device`, `zwp_primary_selection_v1`, wlroots `ext-data-control-v1`.
