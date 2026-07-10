# WinX_themes — Sistema de temas del desktop

> **🔒 v1-FROZEN** (RF3 — 2026-06-01): el formato `.wxtheme`, los tokens y el contrato de
> distribución son **inmutables** en v1.0. Modificaciones requieren aprobación humana (§8.3)
> + ADR explícito. Bloqueado por `freeze-guard.yml`.
>
> Define **qué es un tema en WinX**, qué partes componen un `.wxtheme`, qué tokens y assets se pueden personalizar y cómo se distribuye/firma. Es la referencia obligatoria para `winx-uxtheme` (motor Tier 2), para WinX Settings → Apariencia y para cualquier creador de temas terceros que publique en el Store.
>
> Documento complementario: [FONTAWESOME-Icons.md](../FONTAWESOME-Icons.md) (sistema de iconografía base). Motor y compositor: [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §1–§2. Distribución: [07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).

---

## 1. Principios

1. **Un tema es declarativo, no código.** Un `.wxtheme` es un paquete de assets + manifests TOML. No ejecuta binarios, no carga librerías. El motor `winx-uxtheme` interpreta los tokens y aplica el render.
2. **Separación de capas.** Paleta, tipografía, formas, iconos, decoración de ventana, sonidos y cursor son **capas independientes**. Un tema puede heredar capas de otro (`extends = "WinX-Dark"`) y override solo lo que cambia.
3. **Privacidad.** Un tema **no** puede:
   - Acceder a la red (no hay descarga de wallpapers remotos en runtime).
   - Cargar fuentes desde Google Fonts ni CDN — toda fuente viaja en el paquete.
   - Ejecutar JavaScript ni shaders no firmados.
4. **Multi-arquitectura.** Los assets de tema son arch-independientes. El sprite de iconos (ver [FONTAWESOME-Icons.md §6.3](../FONTAWESOME-Icons.md)) es idéntico en x86-64 y aarch64.
5. **Accesibilidad obligatoria.** Cada tema debe declarar un modo `high-contrast` o heredarlo de `WinX-Dark`. La validación rechaza temas que no cumplan WCAG AA en su esquema por defecto.
6. **Reversible.** `winxos-pkg remove <tema>` deja el sistema en el tema anterior; nunca rompe el boot ni el login.

---

## 2. Anatomía de un tema

Un `.wxtheme` es un archivo `.wxpkg` con `type = "theme"`. Estructura interna:

```
mi-tema.wxtheme/
├── manifest.toml            # nombre, autor, licencia, atribuciones, extends
├── tokens/
│   ├── color.toml           # paleta (light/dark/high-contrast)
│   ├── typography.toml      # familias y escalas
│   ├── shape.toml           # radius, esquinas, formas de contenedor
│   ├── motion.toml          # easings, duraciones
│   ├── elevation.toml       # sombras Material-like
│   └── sound.toml           # sonidos del sistema (opcional)
├── icons/
│   ├── overrides/           # SVG que sustituyen al pack base (opcional)
│   └── tints.toml           # tokens §5.1 del doc de iconos
├── window/
│   ├── decoration.toml      # bordes, botones min/max/close
│   └── shadow.toml          # sombras de ventana
├── shell/
│   ├── taskbar.toml         # taskbar (alto, blur, posición)
│   ├── start-menu.toml      # menú inicio
│   ├── panel.toml           # paneles laterales (JarWinX Shell, notifications)
│   └── desktop.toml         # grid, espaciado escritorio
├── cursor/                  # set de cursores (Xcursor compatible)
│   ├── default
│   ├── pointer
│   └── …
├── fonts/                   # .woff2/.ttf empaquetadas, licencia compatible
│   ├── primary/
│   └── monospace/
├── wallpapers/
│   ├── default.png          # 4K por defecto
│   ├── light.png
│   ├── dark.png
│   └── lock-screen.png
├── sounds/                  # opcional; .wav/.ogg
└── preview/
    ├── thumbnail.png        # 1280×800 para Store/Settings
    └── screenshots/*.png
```

### 2.1 `manifest.toml`

```toml
schema = "winx.theme/v1"
id     = "com.example.jarwinx-matrix"
name   = "JarWinX Matrix"
version = "1.0.0"
authors = ["WinX OS Project Contributors"]
license = "MIT"

description = "Tema futurista estilo EdeX/Matrix con fósforo verde y glow."
homepage    = "https://winxos.eu/themes/jarwinx-matrix"

extends = "WinX-Dark"                    # hereda lo que no se redefina
modes   = ["dark", "high-contrast"]      # qué modos provee este tema
default-mode = "dark"

# Atribuciones obligatorias (CC BY 4.0, SIL OFL, etc.)
[[attributions]]
component = "Font Awesome Free 7.2.0"
license   = "CC BY 4.0"
url       = "https://fontawesome.com"

[[attributions]]
component = "JetBrains Mono"
license   = "SIL OFL 1.1"
url       = "https://www.jetbrains.com/lp/mono/"

[compatibility]
winx-min = "1.0.0"                       # versión mínima del compositor
winx-max = "2.x"
```

### 2.2 Tokens (Design tokens)

WinX adopta un esquema **inspirado en Material 3** pero adaptado a la semántica NT. Todos los tokens viven en `tokens/*.toml`, son **valores planos** (no expresiones) y se resuelven en build-time del tema (no en runtime, para performance y auditabilidad).

Las **capas** y **slots** se documentan en §3–§5 a continuación.

---

## 3. Paleta — `tokens/color.toml`

Tokens **obligatorios** (un tema sin estos no valida):

```toml
[mode.dark]
# Brand / acento
color-accent              = "#39FF14"   # verde neón en Matrix
color-accent-on           = "#0A0E0A"
color-accent-container    = "#0F2A12"

# Superficies (jerarquía)
color-bg                  = "#000000"
color-surface             = "#06120A"
color-surface-elevated    = "#0B1A0E"
color-surface-overlay     = "#102916CC"

# Texto
color-fg                  = "#C8FFD1"
color-fg-muted            = "#7AB489"
color-fg-on-accent        = "#0A0E0A"

# Estados
color-success             = "#39FF14"
color-warning             = "#FFD500"
color-error               = "#FF3B5C"
color-info                = "#00E5FF"

# Bordes / dividers
color-outline             = "#1B3D22"
color-outline-strong      = "#39FF14"

# Iconos (heredados por FONTAWESOME-Icons §5.1)
icon-fill                 = "#39FF14"
icon-fill-hover           = "#A8FFB4"
icon-fill-active          = "#FFFFFF"
icon-fill-disabled        = "#39FF1466"
icon-border-color         = "#0F2A12"
icon-shadow               = "0 0 6px #39FF1499"
icon-glow                 = "0 0 12px #39FF14CC"
```

Reglas:

- Cada modo (`light`, `dark`, `high-contrast`) repite las mismas claves.
- Color en `#RRGGBB` o `#RRGGBBAA`. Sin `rgb()`, sin variables anidadas.
- Si `extends` provee un token y el tema no lo redefine, se hereda.

---

## 4. Tipografía — `tokens/typography.toml`

```toml
[families]
primary   = "Inter"               # UI general
monospace = "JetBrains Mono"      # terminal, código
display   = "Inter"               # títulos grandes

[scale]
caption   = { size = 11, line = 16, weight = 400 }
body      = { size = 13, line = 20, weight = 400 }
body-strong = { size = 13, line = 20, weight = 600 }
title-sm  = { size = 16, line = 24, weight = 600 }
title-md  = { size = 20, line = 28, weight = 600 }
title-lg  = { size = 28, line = 36, weight = 700 }
display   = { size = 48, line = 56, weight = 700 }

[features]
# OpenType features activables
ligatures = true
tabular-nums = true
```

Las fuentes **vienen empaquetadas en `fonts/`** con su licencia. El validador rechaza referencias a familias no presentes en el paquete o en el sistema base.

---

## 5. Forma, movimiento y elevación

### 5.1 `tokens/shape.toml`

```toml
[radius]
none = 0
xs   = 2
sm   = 4
md   = 8
lg   = 12
xl   = 20
full = 9999

[window]
border-radius = "lg"        # ventanas con esquinas redondeadas
title-bar-height = 32

[icon-container]
shape   = "rounded"          # square | rounded | circle | squircle | hexagon
padding-pct = 12
```

### 5.2 `tokens/motion.toml`

```toml
[duration]
instant = 0
fast    = 120
medium  = 200
slow    = 320
glacial = 600

[easing]
standard   = "cubic-bezier(0.2, 0.0, 0, 1.0)"
decelerate = "cubic-bezier(0.0, 0.0, 0.2, 1.0)"
accelerate = "cubic-bezier(0.4, 0.0, 1.0, 1.0)"
emphasized = "cubic-bezier(0.3, 0.0, 0.0, 1.0)"
```

### 5.3 `tokens/elevation.toml`

```toml
[shadow]
e0 = "none"
e1 = "0 1px 2px #00000040"
e2 = "0 2px 6px #00000055"
e3 = "0 6px 16px #00000066"
e4 = "0 12px 28px #00000077"
e5 = "0 24px 48px #00000088"
```

---

## 6. Iconografía dentro del tema

Un tema **no** redibuja iconos: usa el set base de [FONTAWESOME-Icons.md](../FONTAWESOME-Icons.md) y aplica tokens (`icon-fill`, `icon-glow`, `icon-container-shape`, animaciones §5.4 de ese doc).

Si un tema necesita un icono específico que **no** existe en FA o quiere reemplazar el aspecto de uno concreto:

```
icons/
├── overrides/
│   └── apps/
│       └── robot.svg          # sustituye solo "apps/robot" para este tema
└── tints.toml
```

```toml
# icons/tints.toml
[category.system] fill = "#39FF14"
[category.files]  fill = "#A8FFB4"
[category.apps]   fill = "#39FF14"

[icon."status/spinner"] anim = "spin"
[icon."status/spinner"] glow = "0 0 8px #39FF14"
```

Reglas:

- Override solo de **glyph**, manteniendo viewBox `0 0 640 640` (estándar FA 7.x solid).
- Si el override incluye un SVG nuevo, su licencia debe ser declarada en `manifest.toml [[attributions]]`.
- Prohibido sobrescribir `winx-uxtheme/xdg-mapping.toml` (lo gestiona el sistema, no el tema).

---

## 7. Decoración de ventana y chrome

### 7.1 `window/decoration.toml`

```toml
[buttons]
order   = ["minimize", "maximize", "close"]    # también ["close", "minimize", "maximize"] al estilo macOS
style   = "winx-classic"                       # winx-classic | flat | floating
size    = 24
spacing = 4

[buttons.close]
fg = "color-fg"
bg = "transparent"
fg-hover = "#FFFFFF"
bg-hover = "color-error"

[border]
width   = 1
color   = "color-outline"
active-color = "color-accent"

[title-bar]
height     = 32
background = "color-surface-elevated"
font       = "title-sm"
```

### 7.2 `shell/taskbar.toml`

```toml
height        = 40
position      = "bottom"            # bottom | top | left | right
background    = "color-surface-overlayCC"
backdrop-blur = 16                  # px de blur Gaussiano (compositor wlroots)
border-top    = "1px solid color-outline"

[start-button]
icon = "system/house"
label-visible = false

[clock]
format = "HH:mm"                    # 24h por defecto
```

### 7.3 `shell/start-menu.toml`, `panel.toml`, `desktop.toml`

Mismo patrón: tokens declarativos sobre el slot correspondiente. La especificación completa de slots vive en [tier2-desktop.md](tier2-desktop.md); este documento define qué subset es **modificable por temas**.

---

## 8. Sonidos del sistema (opcional)

```
sounds/
├── notification.ogg
├── error.ogg
├── jarwinx-wake.ogg
└── shutdown.ogg
```

```toml
# tokens/sound.toml
notification = "sounds/notification.ogg"
error        = "sounds/error.ogg"
jarwinx-wake   = "sounds/jarwinx-wake.ogg"
shutdown     = "sounds/shutdown.ogg"

[volume]
default = 0.6
```

Formato: `.ogg` (Vorbis), 48 kHz, mono o estéreo, máx 300 KB por sonido. Validador rechaza `.mp3` (patentes históricas) y `.wav` sin compresión (peso).

---

## 9. Modos de color

Cada tema declara los modos que provee (`manifest.toml > modes`). El usuario los conmuta en WinX Settings → Apariencia.

| Modo            | Cuándo aplica                                                                |
| --------------- | ---------------------------------------------------------------------------- |
| `light`         | Esquema claro estándar                                                       |
| `dark`          | Esquema oscuro estándar                                                      |
| `high-contrast` | Cumplimiento WCAG AAA, bordes 2 px, sin gradientes, foco visible siempre     |
| `auto`          | No es un modo del tema; lo resuelve el compositor según hora o sensor de luz |

Un tema **debe** proveer al menos uno de `light` o `dark` **y** `high-contrast` (o heredarlo de `extends`).

---

## 10. Temas built-in v1.0

| Tema           | Modo default | Estilo                             | Tier                |
| -------------- | ------------ | ---------------------------------- | ------------------- |
| `WinX-Classic` | light        | XP/7 sólido, sin blur              | Tier 2 (en ISO)     |
| `WinX-Modern`  | light        | Fluent-like, blur sutil            | Tier 2 (en ISO)     |
| `WinX-Dark`    | dark         | Oscuro neutro, base para `extends` | Tier 2 (en ISO)     |
| `JarWinX Matrix` | dark         | Fósforo verde, glow, CRT (§11)     | Tier 4 (`.wxtheme`) |
| `JarWinX Neon`   | dark         | Cyberpunk magenta/cyan             | Tier 4 (`.wxtheme`) |

Los temas Tier 4 se distribuyen vía Store; no entran en la ISO base.

---

## 11. `JarWinX Matrix` — especificación detallada (estilo EdeX/Matrix)

Tema futurista de inspiración "terminal CRT años 90 + The Matrix + edex-ui". Caso de uso de referencia para validar la expresividad del sistema.

### 11.1 Paleta

```toml
[mode.dark]
color-accent              = "#39FF14"   # phosphor green
color-accent-on           = "#031003"
color-accent-container    = "#0A1F0C"

color-bg                  = "#000000"
color-surface             = "#020A04"
color-surface-elevated    = "#06120A"
color-surface-overlay     = "#0B1A0ECC"

color-fg                  = "#C8FFD1"
color-fg-muted            = "#5A8F66"
color-fg-on-accent        = "#031003"

color-success             = "#39FF14"
color-warning             = "#FFD500"
color-error               = "#FF3B5C"
color-info                = "#00E5FF"   # cyan acento secundario

color-outline             = "#143C1A"
color-outline-strong      = "#39FF14"

icon-fill                 = "#39FF14"
icon-fill-hover           = "#A8FFB4"
icon-fill-active          = "#FFFFFF"
icon-glow                 = "0 0 10px #39FF14CC"
icon-border-style         = "glow"
icon-border-width         = 1
icon-border-color         = "#39FF1466"
```

### 11.2 Tipografía

```toml
[families]
primary   = "JetBrains Mono"
monospace = "JetBrains Mono"
display   = "Major Mono Display"

[features]
ligatures = true
tabular-nums = true
```

Toda la UI en monospace. Refuerza la estética terminal.

### 11.3 Forma y motion

```toml
[radius]
none = 0; xs = 0; sm = 0; md = 2; lg = 2; xl = 4   # esquinas casi rectas
[window] border-radius = "sm"; title-bar-height = 28

[icon-container] shape = "square"; padding-pct = 8

[duration] fast = 80; medium = 140; slow = 220   # reactivo, sin floreos
[easing]   standard = "linear"                   # CRT-like, sin curvas Bézier complejas
```

### 11.4 Decoración de ventana

- Bordes 1 px en `color-outline-strong` cuando la ventana tiene foco; `color-outline` cuando no.
- Halo `0 0 12px #39FF1466` alrededor del borde activo (efecto fósforo).
- Botones `min/max/close` como **glyphs FA** (`window-minimize`, `window-maximize`, `xmark`) con tinte verde y glow en hover.
- Sin sombras Material; usar solo glow.

### 11.5 Efectos especiales (slots opcionales que el compositor honra)

```toml
[effects]
scanlines      = { enabled = true, opacity = 0.08, spacing-px = 3 }
crt-curvature  = { enabled = false }                  # opt-in; costoso GPU
flicker        = { enabled = true, intensity = 0.04 } # uniform random
phosphor-decay = { enabled = true, ms = 60 }          # texto deja estela tenue
chromatic-aberration = { enabled = false }
```

El compositor (`winxos-compositor`) implementa estos efectos como **shaders firmados** que viven en `/usr/share/winx/shaders/` y se referencian por id. Un tema **no** puede inyectar GLSL arbitrario.

### 11.6 Wallpaper "código cayendo"

```toml
[wallpaper]
type      = "animated-shader"
shader-id = "winx.matrix-rain.v1"

[wallpaper.params]
column-speed-px-s = 80
glyph-set         = "katakana-ascii"
fg-color          = "color-accent"
bg-color          = "color-bg"
fps-cap           = 30                       # ahorro batería
disable-on-battery = true                    # respeta perfiles de energía
```

El shader `winx.matrix-rain.v1` se distribuye firmado dentro del paquete o se referencia desde el sistema si está disponible. Cumple con el principio §1: no se ejecuta código no firmado.

### 11.7 Sonidos

```toml
notification = "sounds/beep-soft.ogg"     # 880 Hz, 80 ms
error        = "sounds/beep-error.ogg"    # 220 Hz, 250 ms
jarwinx-wake   = "sounds/modem-chirp.ogg"   # nostalgia
shutdown     = "sounds/crt-poweroff.ogg"  # decay 600 ms
```

### 11.8 Cursor

Cursor reticular tipo "+" verde 24×24 px, con halo `0 0 6px #39FF14`. Variante `wait` = `spinner` FA con `anim-spin` + glow.

### 11.9 Iconografía

Sin overrides; usa el set base FA con tokens §11.1. Categorías `files/`, `system/`, `apps/` se tintan con `color-accent`. Estado `disabled` baja a `#39FF1466`. Estado `hover` aclara a `#A8FFB4`. `spinner.svg` siempre con `anim-spin` y glow.

---

## 12. Formato `.wxtheme` y distribución

- Extensión: `.wxtheme` (alias técnico de `.wxpkg type=theme`).
- Manifest top-level del `.wxpkg` declara `type = "theme"` y referencia el `manifest.toml` del tema.
- Firma: minisign con clave del autor; el Store (ver [07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)) valida firma + checksum + atribuciones antes de listar.
- Instalación: `winxos-pkg install com.example.jarwinx-matrix.wxtheme` deja los assets en `/usr/share/winx/themes/<id>/`.
- Activación: WinX Settings → Apariencia → Temas, o `winxos-settings set appearance.theme com.example.jarwinx-matrix`.
- Reversible: `winxos-pkg remove com.example.jarwinx-matrix` restablece el tema anterior (`WinX-Dark` o el que estuviera activo).

### 12.1 Validador `winx-theme-lint`

Herramienta CLI (Tier 1, parte del `winx-devkit`) que ejecuta antes de publicar:

```pwsh
winx-theme-lint ./mi-tema/                      # estructura, manifest, tokens
winx-theme-lint --a11y ./mi-tema/               # contraste WCAG por modo
winx-theme-lint --build -o mi-tema.wxtheme      # empaqueta y firma
```

Checks:

1. Esquemas TOML.
2. Tokens obligatorios presentes en cada modo declarado.
3. Atribuciones cubren todas las fuentes/iconos/sonidos importados.
4. Contraste mínimo (`color-fg` sobre `color-bg` y sobre `color-surface`): AA en `light/dark`, AAA en `high-contrast`.
5. Tamaño total del `.wxtheme` ≤ 50 MB (umbral revisable para temas con muchos wallpapers).
6. Sin binarios, sin shaders no firmados, sin URLs externas en runtime.

---

## 13. SDK para creadores de temas

- `bun create winx-theme <id>`: bootstrap del esqueleto §2 con `WinX-Dark` como base.
- `winx-theme-lint`: validador (§12.1).
- Live-preview: WinX Settings → Apariencia → "Cargar tema en desarrollo" (selecciona un directorio sin firmar; solo visible en compilaciones dev).
- Docs API completa: [winx-devkit.md](winx-devkit.md) sección "Themes".

---

## 14. Anti-patrones

| Anti-patrón                                               | Por qué                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| Embeber JavaScript o WebAssembly en el `.wxtheme`         | Rompe el principio "tema = declarativo"                           |
| Descargar wallpapers/fuentes desde URL en runtime         | Privacidad; rompe instalaciones offline                           |
| Solo proveer modo `dark` sin `high-contrast`              | Falla validación de accesibilidad                                 |
| Override de paths fuera de los slots documentados         | Rompe garantías de aislamiento; rechazado por el motor            |
| Hardcodear `#hex` directamente en `decoration.toml` etc.  | Romper override por modo / por usuario                            |
| Usar logos brand (Microsoft, Apple, Discord…) como acento | Trademarks; ver [FONTAWESOME-Icons.md §3.4](../FONTAWESOME-Icons.md) |
| Reproducir shaders GLSL no firmados                       | Riesgo seguridad GPU; rechazado por el compositor                 |

---

## 15. Referencias

- Iconografía base: [FONTAWESOME-Icons.md](../FONTAWESOME-Icons.md)
- Compositor + motor: [03_Desktop_y_Servicios.md §1–§2](../03_Desktop_y_Servicios.md)
- Distribución y firma: [07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)
- Formato `.wxpkg`: [wxpkg-format.md](wxpkg-format.md)
- Privacidad: [ADR-0003](../decisions/ADR-0003-privacy-by-design.md)
- Catálogo de componentes: [10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md)

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Versión del schema `winx.theme/v1`**: 1.0
