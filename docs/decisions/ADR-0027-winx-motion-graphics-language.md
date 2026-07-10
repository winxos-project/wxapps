# ADR-0027: Línea gráfica WinX — motion-system, blur, shadows y compositor effects

- **Estado**: aceptado
- **Tier afectado**: 2
- **Autores**: @core-team
- **Fecha**: 2026-05-21

## Contexto

[ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md) define que
`winxos-compositor` es greenfield sobre wlroots con renderer Vulkan-first.
Esto deja sin definir el **lenguaje visual** del desktop: cómo se mueven
las ventanas, cómo se difumina el fondo bajo los paneles, qué sombras
proyectan, qué curvas siguen las transiciones, cómo se compone HDR y
scaling fraccional.

Sin una decisión normativa, cada subsistema Tier 2 (compositor, Settings,
Explorer, Terminal, applets) inventaría su propia línea gráfica y el
resultado sería incoherente. Además, los efectos GPU no son cosméticos:
afectan al pipeline de render del compositor (damage tracking, color
management, scaling), al consumo energético en portátiles y a la latencia
de input.

Restricciones duras heredadas:

- **Wayland-only**, sin X11 en boot path (ADR-0026).
- **Multi-arch** x86_64 + aarch64 (ADR-0002).
- **Cero telemetría** (ADR-0003); ningún efecto puede requerir red.
- **Reproducible** (ADR-0045); animaciones deterministas en tests
  (curva + duración + frame budget fijos).
- **MIT-only** para código WinX original; deps OSS solo OSI-approved
  (ADR-0004).
- **Accesibilidad**: todo lo decidido aquí debe poder reducirse o
  desactivarse vía `prefer-reduced-motion` y `prefers-reduced-transparency`.

## Decisión

WinX adopta una **línea gráfica propia** llamada **"WinX Motion"**,
implementada como módulo del compositor (`subsystems/winxos-compositor/src/effects/`)
y expuesta como tokens reutilizables al resto de Tier 2 vía un manifiesto
versionado (`/winx/share/winx-motion/tokens.v1.json`).

### 1. Renderer y pipeline

- Renderer **Vulkan** por defecto (`wlr_vk_renderer`), fallback GLES2.
- Pipeline de render por frame:
  1. Damage tracking (wlroots) → región dirty.
  2. Pase **content** (clientes Wayland + XWayland opcional).
  3. Pase **effects** (blur, shadows, rounded corners) sobre buffers
     intermedios.
  4. Composición final con color management + scaling fraccional.
- **Color**: sRGB por defecto, soporte BT.2100/HDR detrás de feature
  flag (`winx-motion.hdr=1`), Wayland color-management protocol cuando
  estabilice upstream.
- **Scaling fraccional**: `wp_fractional_scale_v1` obligatorio.

### 2. Sistema de tokens (WinX Motion v1)

`tokens.v1.json` es **contrato congelado** a partir de v1.0 (ABI estable).
Define:

#### 2.1 Duraciones (ms)

| token            | valor | uso                                          |
| ---------------- | ----- | -------------------------------------------- |
| `duration.xs`    | 80    | feedback inmediato (hover, press)            |
| `duration.s`     | 160   | apertura de menús, tooltips                  |
| `duration.m`     | 240   | apertura de ventanas, transiciones de pestaña |
| `duration.l`     | 360   | minimizar / maximizar / snap                 |
| `duration.xl`    | 520   | workspace switch, transición de desktop      |

Bajo `prefer-reduced-motion`: todas las duraciones se colapsan a `0` y
las animaciones se sustituyen por crossfade de `duration.xs`.

#### 2.2 Curvas (cubic-bezier)

| token              | valor                          | uso                              |
| ------------------ | ------------------------------ | -------------------------------- |
| `ease.standard`    | `(0.2, 0.0, 0.0, 1.0)`         | mayoría de movimientos UI        |
| `ease.decelerate`  | `(0.0, 0.0, 0.2, 1.0)`         | elementos que entran             |
| `ease.accelerate`  | `(0.4, 0.0, 1.0, 1.0)`         | elementos que salen              |
| `ease.emphasized`  | `(0.2, 0.0, 0.0, 1.0)` doble   | snap, maximizar (overshoot leve) |

Sin spring physics en v1: simplifica determinismo en tests. Spring
opcional llega tras v1.1 detrás de feature flag.

#### 2.3 Elevación y sombras

5 niveles de elevación, sombras renderizadas como **gaussian blur de
alpha** sobre buffer separado (no texturas pre-bakeadas):

| nivel | offset Y | blur radius | alpha | uso                          |
| ----- | -------- | ----------- | ----- | ---------------------------- |
| `0`   | 0        | 0           | 0.00  | superficies planas           |
| `1`   | 1        | 2           | 0.08  | botones, chips               |
| `2`   | 2        | 6           | 0.12  | tarjetas, popovers           |
| `3`   | 4        | 12          | 0.16  | ventanas no focus            |
| `4`   | 8        | 24          | 0.20  | ventana en focus, modales    |

#### 2.4 Blur de fondo

Backdrop blur dual-pass (downsample + upsample, "Dual Kawase") con dos
presets:

| token          | radius | passes | uso                          |
| -------------- | ------ | ------ | ---------------------------- |
| `blur.light`   | 12     | 2      | hover preview, tooltips      |
| `blur.strong`  | 32     | 3      | barra de tareas, menús, lock |

Bajo `prefers-reduced-transparency`: blur se sustituye por color sólido
con alpha 0.92.

#### 2.5 Esquinas redondeadas

| token            | radius (px @ scale 1.0) |
| ---------------- | ----------------------- |
| `radius.s`       | 4                       |
| `radius.m`       | 8                       |
| `radius.l`       | 12                      |
| `radius.window`  | 10                      |

Anti-aliasing por shader (signed distance field), no por overdraw.

### 3. Animaciones canónicas

Lista cerrada en v1.0. Cada operación tiene **una sola** animación
oficial; subsistemas Tier 2 no inventan variantes:

- `window.open` — fade-in + scale 0.96→1.0, `duration.m`, `ease.decelerate`.
- `window.close` — fade-out + scale 1.0→0.96, `duration.s`, `ease.accelerate`.
- `window.minimize` — translate hacia taskbar + scale 0.4, `duration.l`,
  `ease.emphasized`.
- `window.maximize` / `snap` — bounds tween, `duration.l`, `ease.emphasized`.
- `workspace.switch` — slide horizontal, `duration.xl`, `ease.standard`.
- `menu.open` / `popover.open` — fade + translate-y 8px→0, `duration.s`,
  `ease.decelerate`.
- `focus.change` — sombra de elevación 3↔4 interpolada, `duration.xs`,
  `ease.standard`.

### 4. Frame budget y energía

- Target **60 fps** en hardware mínimo soportado.
- Modo **120 fps** habilitado si el output reporta refresh ≥ 120 Hz.
- En portátil bajo batería (`upower` ≤ 20 %), el compositor reduce blur
  a `blur.light` global y desactiva `workspace.switch` slide (crossfade
  `duration.s` en su lugar). Cambio reversible al conectar AC.
- `prefer-reduced-motion` del usuario tiene prioridad sobre todo lo
  anterior.

### 5. Distribución y contrato

- Tokens publicados en `/winx/share/winx-motion/tokens.v1.json`,
  versionados; v1 es **congelado** a partir de v1.0 de WinX.
- Header C correspondiente:
  `subsystems/winxos-compositor/include/winxos-compositor/motion.h`
  con `enum`s y `static const` para que cualquier subsistema Tier 2
  consuma los mismos valores sin parsear JSON en runtime.
- Bindings TS para `.wxapp` (Tier 3) en `subsystems/winx-jr/sdk/motion.d.ts`
  (Fase 8).

## Alternativas consideradas

### Alternativa A — Material Design 3 tokens directos
- Pros: sistema maduro, documentación amplia, curvas validadas.
- Contras: orientado a apps mobile/web, no a compositor desktop;
  branding Google.
- Descartada: usamos como **inspiración** (duraciones, curvas
  standard/decelerate/accelerate) pero no como contrato.

### Alternativa B — Fluent Design (Microsoft Acrylic/Mica)
- Pros: nativo desktop, blur dual-pass conocido.
- Contras: especificación cerrada, semántica de marca Windows, no hay
  tokens públicos versionados.
- Descartada por dependencia de spec no abierta.

### Alternativa C — Adwaita / libadwaita tokens
- Pros: OSS, integrado con GTK4, documentado.
- Contras: atado al ecosistema GNOME/GTK; WinX no usa GTK como toolkit
  principal (Settings es Qt6).
- Descartada por incompatibilidad de toolkit primario.

### Alternativa D — Spring physics (estilo iOS / Hyprland)
- Pros: sensación orgánica.
- Contras: no determinista en frame-skip, complica tests de regresión
  screenshot, requiere tuning por densidad de pantalla.
- Descartada en v1; revisitable post-v1.1 detrás de feature flag.

## Consecuencias

### Positivas

- Lenguaje visual coherente en todo Tier 2 con contrato único.
- Tests de regresión screenshot fiables (curvas + duraciones fijas).
- Roadmap GPU claro: Vulkan + Dual Kawase + SDF corners.
- Compatibilidad explícita con `prefer-reduced-motion` y
  `prefers-reduced-transparency`.
- Separación limpia entre **policy** (tokens.v1.json) y **mecanismo**
  (pipeline render del compositor).

### Negativas / riesgos

- Tokens congelados a partir de v1.0: cualquier cambio post-v1 exige
  versión v2 paralela (deuda de mantenimiento).
- Implementar Dual Kawase + SDF rounded corners + 5 niveles de sombra
  bien optimizados es trabajo no trivial. Mitigación: scope mínimo
  realista (blur.strong + 2 niveles de sombra) en primer hito, resto
  itera.
- Vulkan renderer todavía es opcional en wlroots vs GLES2 (más usado).
  Mitigación: GLES2 como fallback obligatorio.

### Acciones derivadas

- [ ] Crear `subsystems/winxos-compositor/include/winxos-compositor/motion.h`
      con tokens v1 como constantes C.
- [ ] Crear `subsystems/winxos-compositor/share/tokens.v1.json` (instalable
      en `/winx/share/winx-motion/`).
- [ ] Esqueleto `src/effects/{blur.c,shadow.c,corners.c,animation.c}`.
- [ ] Test harness headless con captura framebuffer determinista
      (frame-by-frame, no wall-clock).
- [ ] ADR-0028 (cuando aplique): paleta de color WinX y temas.

## Verificación

- `tokens.v1.json` tiene schema JSON-Schema validado en CI.
- `motion.h` y `tokens.v1.json` mantienen paridad numérica (test CI).
- Animaciones canónicas tienen test screenshot regresivo determinista.
- `prefer-reduced-motion=1`: tests verifican que las duraciones se
  colapsan a 0 y solo queda crossfade.
- Auditoría tcpdump: cero egress (sin tracking de fuentes/iconos
  remotos en runtime).

## Referencias

- Docs: [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md)
- ADRs: [ADR-0002](ADR-0002-multi-architecture.md),
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0045](ADR-0045-reproducible-builds-and-signing.md),
  [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md),
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md)
- Inspiración (no contrato): Material Design 3, Fluent Design, libadwaita.
- Técnica blur: "Dual Kawase Blur" (Marius Bjørge, ARM, SIGGRAPH 2015).
