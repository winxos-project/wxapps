# ADR-0031: Compositor — direct scanout, VRR y explicit sync

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.3](../../archivo/docs/MEJORAS.md), [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md)

## Contexto

`winxos-compositor` (fork wlroots, hoy STUB sin pipeline de render) puede
incorporar técnicas modernas de presentación que reducen latencia y consumo:
**direct scanout** para apps fullscreen (evita composición innecesaria),
**VRR/adaptive sync**, y **explicit sync** (ya estándar en Wayland). Conviene
adoptarlas al diseñar el pipeline de render, no como retrofit.

## Decisión

El pipeline de render de `winxos-compositor` incorpora desde su diseño:

1. **Direct scanout** para superficies fullscreen opacas.
2. **VRR / adaptive sync** en salidas que lo soporten.
3. **Explicit sync** (Wayland) en la ruta GPU.
4. Planificado para **v1.2** (junto al pipeline de render real del compositor).

## Consecuencias

### Positivas
- Menor latencia en juegos y vídeo; menor consumo en idle.
- Mejor experiencia en pantallas de alta tasa de refresco.

### Negativas / riesgos
- Direct scanout requiere manejo cuidadoso de formatos/modificadores DRM.
- VRR puede exponer parpadeo en algunos paneles (lista de exclusión).

### Acciones derivadas
- [ ] Implementar pipeline de render con direct scanout opt-in por superficie.
- [ ] Soporte VRR configurable en `winxos-settings` (sección Display).
- [ ] Integrar explicit sync en la ruta de buffers GPU.

## Verificación

Medición de latencia (frame time, presentación) con/sin direct scanout; VRR
visible en monitor compatible; sin tearing con explicit sync.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0026
