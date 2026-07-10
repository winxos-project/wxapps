# ADR-0073: Render por software y cadena de fallback del arranque gráfico

- **Estado**: aceptado (2026-06-18, aprobación §8.3 blanket de sesión)
- **Tier afectado**: 2
- **Autores**: @maintainers-desktop
- **Fecha**: 2026-06-18

## Contexto

El arranque gráfico debe funcionar en hardware y VM heterogéneos, con y sin GPU acelerada.
El compositor glass `winxos-compositor` usa SceneFX/`fx_renderer` (**GLES2**) y **requiere
render-node acelerado**; SceneFX **no admite el backend pixman** (castea a `fx_gles_render_pass`).
Sin `/dev/dri/renderD*` (p.ej. VM sin virgl, o Intel sin firmware GuC) el glass cae. La
política de degradación se decidió de facto en sesiones de build (NOTAS-INGENIERIA.md §9.19/§9.23) sin ADR.

## Decisión

Cadena de fallback canónica del arranque gráfico, de mayor a menor capacidad:

1. **GPU acelerada** (`/dev/dri/renderD*`): `winxos-compositor` glass (SceneFX/GLES2).
2. **Sin render-node**: exportar `LIBGL_ALWAYS_SOFTWARE=1`, `GALLIUM_DRIVER=llvmpipe`,
   `WLR_RENDERER_ALLOW_SOFTWARE=1` (Mesa llvmpipe / lavapipe ya en el rootfs) → glass por CPU
   (lento pero arranca).
3. **Fallback de seguridad**: **Weston** con `--renderer=pixman` (2D CPU puro). Limitación
   conocida: Weston no implementa `wlr-layer-shell` → el panel WinX no se ancla (sólo barra).
4. **KMS mínimo**: basta `/dev/dri/card0` (simpledrm/vmwgfx, ver kernel DRM). **No** usar la
   entrada GRUB `nomodeset` para gráfico (borra KMS → sin `/dev/dri`).

Pendiente (no bloqueante v1.0): compositor de fallback **sin SceneFX** (wlroots plano +
pixman + layer-shell) para conservar el panel sin GPU.

## Alternativas consideradas

### Alternativa A — Degradar SceneFX a pixman in-place
- Contras: SceneFX castea a `fx_gles_render_pass` → crash. **Imposible** técnicamente.

### Alternativa B — Exigir GPU siempre
- Contras: rompe VM sin virgl y HW sin firmware; inaceptable para una ISO live.

## Consecuencias

### Positivas
- Arranque gráfico garantizado en CPU; criterio único y reproducible.

### Negativas / riesgos
- En modo Weston-fallback se pierde la experiencia WinX (sólo barra) hasta el compositor plano.

### Acciones derivadas
- [ ] Implementar compositor de fallback con layer-shell (preserva panel sin GPU).
- [ ] Mantener llvmpipe/lavapipe en el rootfs.

## Verificación

- QEMU `-vga std` (bochs, sin acel): comprobar arranque a glass-software o Weston-pixman.
- Comprobar ausencia de `nomodeset` en la entrada GRUB gráfica.

## Referencias

- ADRs relacionados: ADR-0026, ADR-0049, ADR-0074
- NOTAS-INGENIERIA.md §9.17, §9.19, §9.23
