# FONTAWESOME-Icons — Sistema de iconografía de WinX

> **🔒 v1-FROZEN** (RF3 — 2026-06-01): versión pin `7.2.0`, catálogo importado y reglas
> de personalización son **inmutables** en v1.0. Un bump de versión FA requiere PR + revisar
> [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md). Bloqueado por `freeze-guard.yml`.
> 
> Fuente oficial de la iconografía vectorial usada por **todo el desktop WinX** (Tier 2 + Tier 3) y por los temas distribuidos como `.wxtheme`. Documenta la versión congelada de Font Awesome, su licencia, el catálogo de iconos importados al repo, las reglas de personalización (color, borde, sombra, animación) y el pipeline de build que los convierte en assets listos para `winx-uxtheme`.
> 
> Documento complementario: [WinX_themes.md](specs/winx-themes.md). Ver también [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) §1–§2 (compositor y motor UxTheme) y [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md).

---

## 1. Por qué Font Awesome 7

| Criterio                         | Decisión                                                                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tamaño catálogo Free             | ~2.000 iconos cubren todo el chrome del desktop sin huecos                                                                                                     |
| Licencia compatible MIT-friendly | CC BY 4.0 (iconos) + SIL OFL 1.1 (fuentes) + MIT (código) — compatibles con la política de licencias del proyecto (ver [06_Fuentes_OSS.md](06_Fuentes_OSS.md)) |
| Formato base                     | SVG limpio, viewBox `0 0 640 640` (estándar 7.x solid), `path` único optimizable                                                                               |
| Estilo                           | Trazos sólidos consistentes, glyph metrics homogéneos → permiten skin override sin reabrir Illustrator                                                         |
| Velocidad de evolución           | Cadencia de releases predecible, no hay riesgo de discontinuación                                                                                              |
| Sin telemetría                   | Pack offline, sin CDN ni "Font Awesome Kit"; cumple [ADR-0003](decisions/ADR-0003-privacy-by-design.md)                                                        |
| Marca                            | Iconos brand (logos terceros) **se excluyen** del repo por restricciones de uso (ver §3.4)                                                                     |

**Versión pin**: `7.2.0` (release 2026-04).
**Fuente upstream**: <https://github.com/FortAwesome/Font-Awesome/tree/7.x>
**Branch congelado**: `7.x` (no `main`).
**Ruta canónica en upstream**: `svgs-full/<style>/<name>.svg`.

Cualquier bump (`7.2.0 → 7.3.0`) requiere PR específico siguiendo [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md) y re-ejecución del pipeline §6 para regenerar los assets derivados.

---

## 2. Estructura en el repositorio

```
icons/
├── LICENSE.md                      # CC BY 4.0 + SIL OFL 1.1 + MIT (atribución FA)
├── SOURCES.md                      # mapping <icono-lógico> ↔ <archivo upstream>
├── pin.txt                         # 7.2.0
├── solid/                          # estilo principal (chrome desktop)
│   ├── system/                     # gear, power-off, user, lock, bell…
│   ├── files/                      # folder, file, hard-drive…
│   ├── window/                     # window-minimize, xmark, ellipsis…
│   ├── actions/                    # plus, trash-can, copy, save…
│   ├── navigation/                 # arrow-*, chevron-*, bars, grip…
│   ├── media/                      # play, pause, volume-*, microphone…
│   ├── network/                    # wifi, ethernet, cloud, server…
│   ├── status/                     # circle-*, triangle-exclamation, battery-*…
│   └── apps/                       # terminal, code, calculator, robot…
└── regular/                        # variante outlined (modos accesibilidad)
    └── files/                      # folder, file (regular) — set mínimo
```

Convenciones:

- **Nombre de archivo**: idéntico al de upstream Font Awesome (`folder-blank.svg`, `circle-half-stroke.svg`). **Prohibido renombrar**, así un bump trivial es un `cp -r` controlado.
- **Categorías**: separación por uso semántico WinX, **no** por la taxonomía interna de FA. El mapping vive en [icons/SOURCES.md](../icons/SOURCES.md).
- **Nombre lógico WinX**: `winx-icon://<categoria>/<archivo-sin-ext>` (ej. `winx-icon://files/folder-blank`). Es el identificador que los temas, `winx-uxtheme` y los SDKs Tier 2 utilizan; nunca se referencia el path de disco directamente.

---

## 3. Licencia y atribución

### 3.1 Resumen

Font Awesome Free se distribuye bajo **tres licencias** distintas según el tipo de archivo:

| Tipo de archivo                | Licencia                                  | URL canónica                                   |
| ------------------------------ | ----------------------------------------- | ---------------------------------------------- |
| Iconos SVG (lo que importamos) | **CC BY 4.0**                             | <https://creativecommons.org/licenses/by/4.0/> |
| Fuentes (`.woff2`, `.ttf`)     | **SIL OFL 1.1** (no las usamos, ver §3.5) | <https://scripts.sil.org/OFL>                  |
| Código JS/CSS                  | **MIT** (no se importa)                   | <https://spdx.org/licenses/MIT.html>           |

### 3.2 Atribución obligatoria (CC BY 4.0)

CC BY 4.0 exige **mencionar al autor, indicar la licencia y señalar cualquier modificación**. WinX cumple esto en **tres niveles**:

1. **Comentario embebido** en cada SVG: cada archivo upstream ya trae `<!--! Font Awesome Free 7.2.0 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc. -->`. **No se elimina** durante el pipeline (regla CI en §6).
2. **Notice agregado** en [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) sección "Tier 2 — Iconografía".
3. **Pantalla "About WinX"** (WinX Settings → Sistema → Acerca de): bloque "Iconography by Font Awesome — CC BY 4.0" con link offline a `/usr/share/winx/licenses/font-awesome.txt`.

### 3.3 Modificaciones permitidas

CC BY 4.0 permite remix sin restricción adicional siempre que la atribución se conserve. Para WinX esto significa:

- **Permitido**: recolorear, añadir bordes, sombras, máscaras CSS/SVG, escalar, animar, recortar regiones, combinar varios iconos en un compuesto, generar variantes outlined a partir del solid.
- **Permitido**: regenerar el catálogo automáticamente desde `pin.txt` con `icons/sync.ps1` (Windows) y `icons/sync.sh` (in-target).
- **Obligatorio**: cualquier variante derivada que se publique fuera del repo (por ejemplo un `.wxtheme` en el Store) declara **"Contains icons derived from Font Awesome Free 7.2.0 — CC BY 4.0"** en su `manifest.toml` (campo `attributions`).

### 3.4 Iconos brand — **NO IMPORTADOS**

Los logos de terceros (`brands/*`) en Font Awesome son **marcas registradas de sus titulares**. La licencia FA permite distribuir el SVG pero **no autoriza** usarlos para representar nada que no sea la marca original ni para sugerir endorsement.

Decisión WinX:

- `icons/brands/` **no existe** en el repo.
- Si un addon (Tier 4) necesita un logo brand (ej. logo de Discord para un cliente), lo trae **dentro del propio `.wxpkg`** con su licencia y responsabilidad, **no** desde el set base.
- WinX **nunca** muestra logos brand en chrome del sistema (no hay logo de Microsoft, GitHub, etc. en el menú, taskbar o Settings).

### 3.5 Por qué no usamos las fuentes FA

Aunque SIL OFL 1.1 es compatible, embedir Font Awesome como **fuente** acopla el rendering al texto y dificulta la personalización (color sólido único, sin sombras nativas). WinX siempre consume los iconos como **SVG individuales** o como **sprite SVG** generado en build (§6), preservando la posibilidad de aplicar filtros y máscaras por icono.

---

## 4. Catálogo de iconos importados

Lista canónica del set base v1.0. Cualquier adición requiere PR que actualice esta tabla **y** `icons/SOURCES.md`. El nombre lógico WinX se forma como `winx-icon://<categoria>/<archivo>`.

### 4.1 system/ (chrome global y Settings)

| Archivo upstream            | Uso WinX                         |
| --------------------------- | -------------------------------- |
| `gear.svg`                  | Settings, menús de configuración |
| `sliders.svg`               | Tweak Center, perfiles avanzados |
| `power-off.svg`             | Menú apagar/reiniciar            |
| `user.svg`                  | Cuenta activa                    |
| `users.svg`                 | Gestión de usuarios              |
| `lock.svg` / `unlock.svg`   | Bloquear sesión, ACL             |
| `eye.svg` / `eye-slash.svg` | Mostrar/ocultar contraseña       |
| `bell.svg`                  | Notification area                |
| `bell-slash.svg`            | Modo concentración / no molestar |
| `magnifying-glass.svg`      | Búsqueda global (Win+S)          |
| `house.svg`                 | Inicio, home directory           |
| `palette.svg`               | Apariencia, selector de tema     |
| `paintbrush.svg`            | Editor de tema                   |
| `droplet.svg`               | Color accent                     |
| `sun.svg`                   | Modo claro                       |
| `moon.svg`                  | Modo oscuro                      |
| `circle-half-stroke.svg`    | Modo auto (sigue al sistema)     |
| `shield-halved.svg`         | Privacidad, firewall             |
| `key.svg`                   | Credenciales, llaves SSH         |
| `id-badge.svg`              | Perfil de usuario                |

### 4.2 files/ (JarWinX Files, diálogos abrir/guardar)

| Archivo upstream   | Uso WinX                                |
| ------------------ | --------------------------------------- |
| `folder-blank.svg` | Carpeta genérica (icono **base** §5.1)  |
| `folder.svg`       | Carpeta con tab (variante clásica)      |
| `folder-open.svg`  | Carpeta expandida en árbol              |
| `folder-tree.svg`  | Vista de jerarquía                      |
| `folder-plus.svg`  | Nueva carpeta                           |
| `file.svg`         | Documento genérico                      |
| `file-lines.svg`   | Texto / código                          |
| `file-image.svg`   | Imagen                                  |
| `file-video.svg`   | Vídeo                                   |
| `file-audio.svg`   | Audio                                   |
| `file-pdf.svg`     | PDF                                     |
| `file-zipper.svg`  | Comprimido (`.zip`, `.wxpkg`)           |
| `file-code.svg`    | Fuente / script                         |
| `hard-drive.svg`   | Unidad local                            |
| `database.svg`     | Volumen montado tipo store / index      |
| `floppy-disk.svg`  | Guardar (sí, sigue siendo el universal) |

### 4.3 window/ (decoración de ventanas)

| Archivo upstream        | Uso WinX                       |
| ----------------------- | ------------------------------ |
| `window-minimize.svg`   | Botón minimizar                |
| `window-maximize.svg`   | Botón maximizar                |
| `window-restore.svg`    | Botón restaurar                |
| `xmark.svg`             | Botón cerrar / cerrar diálogos |
| `ellipsis.svg`          | Menú overflow horizontal       |
| `ellipsis-vertical.svg` | Menú overflow vertical         |
| `bars.svg`              | Menú hamburguesa               |
| `grip-vertical.svg`     | Handle de drag                 |

### 4.4 actions/ (edición y acciones comunes)

| Archivo upstream              | Uso WinX                  |
| ----------------------------- | ------------------------- |
| `plus.svg` / `minus.svg`      | Añadir / quitar           |
| `check.svg`                   | Confirmar                 |
| `pen-to-square.svg`           | Editar                    |
| `trash-can.svg`               | Eliminar                  |
| `copy.svg` / `paste.svg`      | Portapapeles              |
| `scissors.svg`                | Cortar                    |
| `download.svg` / `upload.svg` | Transferencia             |
| `share-nodes.svg`             | Compartir (InterWinX-com) |
| `link.svg`                    | Enlace simbólico, URL     |
| `arrows-rotate.svg`           | Refrescar                 |
| `rotate.svg`                  | Deshacer                  |
| `print.svg`                   | Imprimir                  |
| `magnifying-glass-plus.svg`   | Zoom +                    |
| `magnifying-glass-minus.svg`  | Zoom −                    |

### 4.5 navigation/

| Archivo upstream    | Uso WinX                       |
| ------------------- | ------------------------------ |
| `arrow-left.svg`    | Atrás                          |
| `arrow-right.svg`   | Adelante                       |
| `arrow-up.svg`      | Subir nivel                    |
| `arrow-down.svg`    | Bajar                          |
| `chevron-left.svg`  | Colapso lateral                |
| `chevron-right.svg` | Expansión lateral / breadcrumb |
| `chevron-up.svg`    | Colapso vertical               |
| `chevron-down.svg`  | Expansión vertical / combo box |
| `angle-left.svg`    | Navegación fina                |
| `angle-right.svg`   | Navegación fina                |

### 4.6 media/

| Archivo upstream         | Uso WinX                        |
| ------------------------ | ------------------------------- |
| `play.svg` / `pause.svg` | Reproducción                    |
| `stop.svg`               | Detener                         |
| `forward-step.svg`       | Siguiente                       |
| `backward-step.svg`      | Anterior                        |
| `volume-high.svg`        | Volumen alto                    |
| `volume-low.svg`         | Volumen bajo                    |
| `volume-xmark.svg`       | Mute                            |
| `microphone.svg`         | Captura activa (JarWinX Speech) |
| `microphone-slash.svg`   | Captura desactivada             |
| `headphones.svg`         | Salida auricular                |
| `camera.svg`             | Webcam                          |
| `image.svg`              | Galería                         |
| `music.svg`              | Reproductor                     |
| `video.svg`              | Reproductor vídeo               |

### 4.7 network/

| Archivo upstream       | Uso WinX                         |
| ---------------------- | -------------------------------- |
| `wifi.svg`             | Conexión inalámbrica             |
| `network-wired.svg`    | Ethernet                         |
| `signal.svg`           | Fuerza de señal                  |
| `tower-cell.svg`       | Datos móviles (futuro)           |
| `globe.svg`            | Internet                         |
| `cloud.svg`            | Servicio remoto (JarWinX Server) |
| `cloud-arrow-up.svg`   | Subida                           |
| `cloud-arrow-down.svg` | Descarga                         |
| `server.svg`           | Store / Update server            |
| `plug.svg`             | Carga / conector                 |

### 4.8 status/

| Archivo upstream             | Uso WinX                          |
| ---------------------------- | --------------------------------- |
| `circle-info.svg`            | Info dialog                       |
| `circle-question.svg`        | Ayuda                             |
| `circle-check.svg`           | Éxito                             |
| `circle-xmark.svg`           | Error                             |
| `circle-exclamation.svg`     | Atención                          |
| `triangle-exclamation.svg`   | Aviso destructivo                 |
| `spinner.svg`                | Indicador de carga (animado §5.4) |
| `hourglass.svg`              | Espera larga                      |
| `battery-full.svg`           | 100 %                             |
| `battery-three-quarters.svg` | 75 %                              |
| `battery-half.svg`           | 50 %                              |
| `battery-quarter.svg`        | 25 %                              |
| `battery-empty.svg`          | <10 %                             |

### 4.9 apps/ (lanzadores y representación de servicios)

| Archivo upstream       | Uso WinX                       |
| ---------------------- | ------------------------------ |
| `terminal.svg`         | winx-terminal                  |
| `code.svg`             | VSCodium (addon)               |
| `calculator.svg`       | `calc`                         |
| `calendar-days.svg`    | Calendario                     |
| `clock.svg`            | Reloj, hora del sistema        |
| `envelope.svg`         | Cliente correo (addon)         |
| `message.svg`          | Mensajería / InterWinX-com     |
| `gamepad.svg`          | Juegos                         |
| `book.svg`             | Documentación local            |
| `bookmark.svg`         | Marcador                       |
| `robot.svg`            | JarWinX Shell (IA del sistema) |
| `brain.svg`            | Modelos IA en WinX Settings    |
| `microchip.svg`        | Hardware / GPU                 |
| `comment.svg`          | Chat                           |
| `map-location-dot.svg` | Mapas (addon)                  |

### 4.10 regular/ (variante outlined mínima)

Para modo **alto contraste / accesibilidad** y para temas que necesiten outline en vez de solid, importamos solo el set imprescindible (no todo el catálogo regular):

| Archivo            | Uso WinX              |
| ------------------ | --------------------- |
| `folder.svg`       | Carpeta outlined      |
| `file.svg`         | Documento outlined    |
| `circle-check.svg` | Éxito outlined        |
| `circle-xmark.svg` | Error outlined        |
| `bell.svg`         | Notificación outlined |
| `eye.svg`          | Mostrar outlined      |

Total set base: **~132 archivos** (cifra reflejada también en [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md)). Pequeño, auditable, suficiente para v1.0. Adiciones tras v1.0 se gestionan por PR.

---

## 5. Personalización (lo que un tema **puede** modificar)

Los SVG llegan como **glyphs monocromos** (color sólido `currentColor`). El motor `winx-uxtheme` aplica capas declarativas definidas en el tema (ver [WinX_themes.md](specs/winx-themes.md) §3). Lo que se puede tocar **sin reabrir el SVG**:

### 5.1 Sustitución de color

- **Color sólido**: token `--icon-fill` (por defecto `--color-fg-on-surface`).
- **Gradiente lineal**: `--icon-gradient` con dos paradas (`from`, `to`, `angle`).
- **Tinte por categoría**: tokens `--icon-fill-files`, `--icon-fill-system`, etc. permiten que la categoría `files/` herede un color distinto del resto. Útil para esquemas tipo "carpetas amarillas".
- **Estado**: `--icon-fill-hover`, `--icon-fill-active`, `--icon-fill-disabled` (último con opacidad 0.4 por defecto).

### 5.2 Bordes (stroke virtual)

Los SVG de FA son `fill`-only. WinX simula borde de dos formas:

| Técnica                                       | Cuándo usarla                          | Coste GPU |
| --------------------------------------------- | -------------------------------------- | --------- |
| `feMorphology` + `feComposite` (outer stroke) | Borde fino (1–2 px) homogéneo          | Bajo      |
| Doble render (icono offset + icono original)  | Bordes gruesos o multicolor            | Medio     |
| Máscara SVG con duplicado escalado            | Borde "neón" alrededor (efecto matrix) | Medio     |

Tokens: `--icon-border-color`, `--icon-border-width` (en `px`, máx. recomendado 3), `--icon-border-style` (`solid` | `glow`).

### 5.3 Sombras

- `--icon-shadow`: drop-shadow CSS (`x y blur color`).
- `--icon-shadow-inner`: inner-shadow simulada con `feOffset + feComposite in`.
- `--icon-glow`: halo radial (alias de `drop-shadow 0 0 N color`); usado intensivamente en el tema `JarWinX Matrix`.

### 5.4 Animaciones

Subset de animaciones declarativas reconocidas por `winx-uxtheme`:

| Token                 | Efecto                                                |
| --------------------- | ----------------------------------------------------- |
| `--icon-anim-spin`    | rotación 360° lineal (úsalo en `spinner.svg`)         |
| `--icon-anim-pulse`   | opacidad 1↔0.5 cosenoidal                             |
| `--icon-anim-bounce`  | salto vertical 4 px easing back-out                   |
| `--icon-anim-glow`    | halo respirando, sincronizable a wake-word de JarWinX |
| `--icon-anim-flicker` | parpadeo aleatorio bajo (efecto CRT, tema Matrix)     |

Cada tema puede definir tres clases por icono: `default`, `hover`, `active`. La animación se asocia por estado.

### 5.5 Forma del contenedor

El icono se renderiza dentro de un **contenedor lógico** que el tema también controla:

- `--icon-container-shape`: `square` | `rounded` | `circle` | `squircle` | `hexagon`.
- `--icon-container-bg`: color de fondo del contenedor (útil para icon badges).
- `--icon-container-padding`: padding interno (0–25 % del tamaño).
- `--icon-container-elevation`: 0–5 (sombra Material-like de contenedor, independiente de `--icon-shadow` del glyph).

### 5.6 Tamaños canónicos

Cinco tamaños lógicos. El SVG es vector, pero el rasterizado se cachea (§6.3) en estos pasos:

| Token      | px @ 1.0 dpi | Uso                                   |
| ---------- | ------------ | ------------------------------------- |
| `icon-xs`  | 12           | inline en texto, status               |
| `icon-sm`  | 16           | toolbars, menú contextual             |
| `icon-md`  | 20           | botones                               |
| `icon-lg`  | 24           | taskbar, file manager filas           |
| `icon-xl`  | 32           | file manager iconos, ventanas dialogo |
| `icon-2xl` | 48           | grid escritorio                       |
| `icon-3xl` | 64           | grid grande / launcher                |

Escalado fraccional HiDPI (1.25, 1.5, 1.75, 2.0, 2.5, 3.0) genera variantes de caché automáticamente.

### 5.7 Lo que un tema **NO** puede hacer

- Editar el `path` del SVG (rompe atribución y consistencia visual).
- Añadir texto dentro del icono (usa label adyacente).
- Cargar SVGs externos al directorio `icons/` o al del propio tema. El compositor rechaza URLs `file://` arbitrarias por sandboxing.
- Usar iconos brand (§3.4).

---

## 6. Pipeline de build

### 6.1 Sync desde upstream

```powershell
# Host de desarrollo Windows 11 (pwsh 7+)
pwsh ./icons/sync.ps1 -Pin 7.2.0 -Manifest ./icons/SOURCES.md
```

```bash
# Equivalente in-target (Linux runtime, CI)
./icons/sync.sh --pin 7.2.0 --manifest ./icons/SOURCES.md
```

Ambos scripts:

1. Leen `icons/SOURCES.md` (lista de `<categoria>/<archivo>` → URL upstream).
2. Descargan cada SVG desde `https://raw.githubusercontent.com/FortAwesome/Font-Awesome/<pin>/svgs-full/<style>/<archivo>`.
3. Verifican el comentario de atribución embebido (regex `Font Awesome Free <pin>`). Aborta si falta.
4. Normalizan: preservan el viewBox original (`0 0 640 640` en solid 7.x), eliminan metadatos no requeridos (`<title>`, `<desc>` opcionales) **conservando** el comentario de copyright.
5. Escriben en `icons/<style>/<categoria>/<archivo>.svg`.
6. Actualizan `icons/pin.txt`.

### 6.2 Validación CI

Job `icons-validate` (corre en cada PR que toque `icons/**`):

- SHA256 de cada SVG contra `icons/checksums.txt`.
- Presencia del comentario de atribución (no se permite stripping).
- Sin iconos `brands/*`.
- Sin paths fuera de las categorías declaradas en este documento.
- `optimize` con `svgo` **prohibido** romper el comentario.

### 6.3 Generación de sprite y caché rasterizada

Build artifact por arquitectura (idéntico en x86-64 y aarch64; los SVG son vectores arch-independientes):

```
out/assets/icons/
├── winx-icons.sprite.svg           # sprite único <symbol id="files/folder-blank"…>
├── winx-icons.atlas.json           # offset table para uso GPU
└── cache/
    ├── files/folder-blank@16.png
    ├── files/folder-blank@24.png
    └── …                           # rasterizado por tamaños canónicos §5.6
```

El sprite se firma con minisign (clave `winx-assets`) y se incluye en la ISO en `/usr/share/winx/icons/`.

### 6.4 Reproducible builds

- Orden alfabético determinista al concatenar el sprite.
- `SOURCE_DATE_EPOCH` aplicado al rasterizar PNGs (libpng timestamp = 0).
- Hash idéntico en 2 runners distintos: requisito de [ADR-0045](decisions/ADR-0045-reproducible-builds-and-signing.md).

---

## 7. API de consumo

### 7.1 Desde WinX Settings (TypeScript/React+MUI sobre winx-jr)

```cpp
#include <winx/iconset.h>

auto icon = winx::IconSet::current().load("system/gear",
                                          winx::IconSize::Md,
                                          winx::IconState::Default);
button->setIcon(icon);
```

`IconSet::current()` resuelve el sprite del tema activo y aplica tokens (§5).

### 7.2 Desde apps `.wxapp` (WinX-JR / TypeScript)

```ts
import { Icon } from "@winx/desktop";

<Icon name="files/folder-blank" size="lg" tint="var(--color-accent)" />
```

### 7.3 Desde Wayland nativo (compositor + winx-uxtheme)

`winx-uxtheme` expone los iconos como **named handles** (`winx-icon://files/folder-blank`) sobre el protocolo Wayland `wlr-icon-v1` (extensión propia documentada en [tier2-desktop.md](specs/tier2-desktop.md)). Las apps GTK/Qt clásicas siguen viendo nombres XDG estándar (`folder`, `text-x-generic`) gracias a un mapping en `winx-uxtheme/xdg-bridge`.

### 7.4 Mapping XDG ↔ WinX

Tabla en `subsystems/winx-uxtheme/xdg-mapping.toml`. Garantiza que apps GTK/Qt/Wine renderizan el icono WinX correcto sin recompilarse.

---

## 8. Cómo añadir un icono nuevo

1. Verifica en <https://fontawesome.com/search?ip=free&s=solid> que el icono existe en el set **Free Solid**.
2. Edita `icons/SOURCES.md` añadiendo la línea `<categoria>/<archivo>` y elige la categoría existente más cercana (no crees categorías nuevas sin discusión).
3. Añade la fila correspondiente a la tabla §4 de este documento.
4. Ejecuta `pwsh ./icons/sync.ps1 -Only <categoria>/<archivo>`.
5. Si el icono lo va a usar el chrome del sistema (no solo un addon), añade un alias semántico en `subsystems/winx-uxtheme/aliases.toml` (p. ej. `app.calendar = "apps/calendar-days"`).
6. PR con título `feat(tier2/icons): add <archivo>` y `Tested-on: x86_64, aarch64` (los assets son arch-independientes, pero el CI corre la validación en ambas matrices).

---

## 9. Anti-patrones

| Anti-patrón                                             | Por qué                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| Importar `brands/`                                      | Trademarks de terceros — no podemos usarlos en chrome WinX    |
| Renombrar archivos al importarlos                       | Rompe trazabilidad y dificulta bumps de versión               |
| Quitar el comentario de copyright del SVG               | Viola CC BY 4.0; CI bloquea el merge                          |
| Embeber `<image>` PNG dentro del SVG                    | Rompe escalado vectorial y aumenta peso                       |
| Cargar SVG desde URL externa en runtime                 | Privacidad; viola sandbox del compositor                      |
| Definir un icono nuevo a mano en lugar de usar FA       | Inconsistencia visual; sólo permitido para logos propios WinX |
| Usar `currentColor` y a la vez hardcodear `fill="#xxx"` | Impide override por tema                                      |
| Animaciones SVG inline (`<animate>`)                    | Usa los tokens CSS de §5.4; consistencia y accesibilidad      |

---

## 10. Referencias cruzadas

- Personalización completa de temas: [WinX_themes.md](specs/winx-themes.md)
- Motor que aplica los tokens: [03_Desktop_y_Servicios.md §2](03_Desktop_y_Servicios.md) (`winx-uxtheme`)
- Política de fork upstream: [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md)
- Reproducibilidad y firma: [ADR-0045](decisions/ADR-0045-reproducible-builds-and-signing.md)
- Privacidad (sin CDN, sin Font Awesome Kit): [ADR-0003](decisions/ADR-0003-privacy-by-design.md)
- Atribución y notices: [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md)

---

**Última actualización**: 25 de mayo de 2026
**Versión de catálogo**: 1.0 (Font Awesome 7.2.0 pinned)
