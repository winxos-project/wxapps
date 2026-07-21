# 13b — Iconografía de WinX OS (apps, ficheros y temas)

> **Documento maestro** (2026-06-29).
> Para la versión congelada de Font Awesome y sus reglas de licencia, ver
> [`FONTAWESOME-Icons.md`](FONTAWESOME-Icons.md) (🔒 v1-FROZEN).

Toda la iconografía y su toolchain viven bajo **`icons/`**. Hay iconografía
**propia** (Font Awesome + formas WinX, licencia limpia) y un **tema de terceros
opcional** para el shell.

---

## 1. Panorama de capas

| Capa                               | Qué cubre                             | Fuente                         | Licencia        | Toolchain                                   |
| ---------------------------------- | ------------------------------------- | ------------------------------ | --------------- | ------------------------------------------- |
| **Glifos de origen**               | materia prima de todo lo demás        | Font Awesome Free 7.2.0        | CC BY 4.0       | `icons/sync.ps1` + `SOURCES.md` + `pin.txt` |
| **Iconos de app**                  | lanzador/dock de cada `.wxapp`        | FA + azulejo squircle          | CC BY 4.0 + MIT | `icons/app-icons/`                          |
| **Iconos de ficheros**             | carpetas (places) + tipos (mimetypes) | FA + forma carpeta/hoja        | CC BY 4.0 + MIT | `icons/fs-icons/`                           |
| **Por tema**                       | overrides de app+fs por tema          | perfiles desde tokens del tema | CC BY 4.0 + MIT | `--theme` + `icons/lib/icon-theme.mjs`      |
| **Tema de sistema (3º, opcional)** | shell completo estilo Windows/macOS   | We10X / Reversal               | **GPL-3.0**     | `icons/system-theme/`                       |
| **Registro semántico UI**          | glifos en componentes React           | `@mui/icons-material`          | Apache-2.0      | `@winxos/ui` `Icons.*`                      |

> Las apps y los ficheros son **propios** (CC BY 4.0 + MIT) → identidad WinX y
> licencia limpia. El tema de terceros (GPL-3.0) es una alternativa para vestir el
> shell, no la vía por defecto.

## 2. Estructura consolidada en `icons/`

```
icons/
├── solid/  regular/             # glifos Font Awesome de origen (CC BY 4.0)
├── pin.txt  SOURCES.md  LICENSE.md
├── sync.ps1  sync.sh            # descarga/actualiza glifos FA desde upstream
├── themes.json                  # bridge tema → perfil de icono (engine/forma/transform)
├── lib/icon-theme.mjs           # perfiles desde tokens + helpers (formas/color/glow)
├── app-icons/                   # ICONOS DE APP: apps.json, palettes.json, gen.mjs, preview-*
├── fs-icons/                    # ICONOS DE FICHEROS: folders.json, mimes.json, gen.mjs, places/, mimetypes/
└── system-theme/                # tema 3º opcional (We10X/Reversal): fetch.*, mapping, cache/
```

Salida por tema (overrides): `themes/<scope>/<id>/icons/{apps,places,mimetypes}/…`.

## 3. Glifos de origen (Font Awesome)

- **Versión**: pin `7.2.0` (🔒 congelada, ver [`FONTAWESOME-Icons.md`](FONTAWESOME-Icons.md)).
- **Estilos vendorizados**: `solid/` (relleno, uso principal) y `regular/` (outline;
  familia de archivos/carpetas + comunes: calendar, clock, star, heart, bell,
  comment, envelope, user, bookmark, etc.).
- **Sincronizar**: `icons/SOURCES.md` lista `<style>/<categoria>/<archivo>`;
  `icons/sync.ps1` (host, `& ./icons/sync.ps1`) / `icons/sync.sh` (CI) los descarga,
  verifica la atribución embebida y los coloca. Una línea nueva en `SOURCES.md` + sync.
- **Atribución (CC BY 4.0)**: el comentario `<!--! Font Awesome Free … -->` se
  **conserva** dentro de cada SVG generado. No eliminar en optimizaciones.

Glifos añadidos para estas capas: app (`font`, `code-branch`, `chart-line`,
`wine-glass`, `cubes`, `cloud-sun`); fs (`file-csv`, `box-archive`, `compact-disc`,
`certificate`, `desktop`, `star`, `cube`) + el set `regular`.

## 4. Iconos de aplicación (`icons/app-icons/`)

**Anatomía** (canvas 512): **squircle** (superelipse n=5, a=232) + degradado diagonal
de **paleta** + **grounding** radial inferior + **sheen** superior + **glifo FA**
blanco (~49%) con sombra suave (`feDropShadow`).

**3 modos** (mismo color/glifo, cambia la separación de superficie):

| Modo     | Tratamiento                            | Uso                         |
| -------- | -------------------------------------- | --------------------------- |
| standard | azulejo limpio                         | lanzador, About, dock       |
| light    | borde oscuro sutil (`#000` α0.12)      | tema/dock claro             |
| dark     | rim-light con `glow` de paleta (α0.38) | tema oscuro / high-contrast |

**Paletas** (`palettes.json`, 10, degradado + `glow`) asignadas por familia en
`apps.json`:

| Paleta | Significado                        | Apps                                          |
| ------ | ---------------------------------- | --------------------------------------------- |
| slate  | sistema/consola                    | terminal, regedit, calc                       |
| indigo | core/dev                           | code, api, mesh-dashboard, ui-gallery         |
| violet | IA/creativo                        | mcp, paint, crea, ai-dashboard, jarwinx-aiml  |
| blue   | disco/almacenamiento               | containers, disk-manager, cloud, mail         |
| cyan   | red/sync/transfer                  | usb-writer, shares, sync, cloud-sync, weather |
| teal   | datos/docs/métricas                | package-gui, backup, docview, metrics         |
| green  | seguridad/secretos                 | vault, crypt, vpn                             |
| amber  | herramientas creativas/aprendizaje | color-picker, font-manager, classroom, recall |
| orange | git/energía                        | git, startup-manager, tts                     |
| rose   | medios/alertas/tiempo              | security-audit, media, calendar, wine-manager |

**Cobertura y resolución de directorio**: `gen.mjs` localiza cada app por su `id` en
`apps/wxapps/<id>` y luego `apps/<id>` (una app puede moverse de carpeta sin tocar
`apps.json`; `"dir"` fuerza otra ruta). Cubre las 35 con `wxapp.toml` + 4 dirs sin
toml (winx-code, winx-ui-gallery, jarwinx-aiml, winx-tts). Al terminar avisa de apps
con `wxapp.toml` sin icono asignado.

**Salida** por app: `<app>/icons/{standard,light,dark}/{icon.svg,512/256/48/32/16.png}`

+ `icon.svg` + `256.png` (back-compat con `wxapp.toml icon="icons/256.png"`) +
  `ATTRIBUTION.txt`. Favicon en `public/icon.svg` si la app es Vite.

```pwsh
node icons/app-icons/gen.mjs                 # las 39, 3 modos (tema modern)
node icons/app-icons/gen.mjs --only winx-vault
```

## 5. Iconos de ficheros y carpetas (`icons/fs-icons/`)

Mismas paletas y modos que las apps; **formas** distintas:

- **Carpeta** (`places/`) — pestaña trasera (`palette.to`) + bolsillo frontal
  (degradado) + sheen + **emblema FA** blanco opcional (genérica = sin emblema).
- **Archivo** (`mimetypes/`) — hoja con esquina doblada + degradado + sheen, y **uno**:
  - **etiqueta de texto** (`TXT PDF CSV DOC MD HTML JSON PPT CFG`) para tipos
    "documento" — evita el glifo-documento redundante. Tamaño de letra **uniforme**
    (cabe en 4 letras), centrada. Rasterizada con `<text>` (Arial/Segoe/DejaVu).
  - **glifo de tipo FA** blanco para tipos con icono distintivo (código, imagen,
    vídeo, audio, archivo, base de datos, ejecutable, disco, fuente, certificado).

**Catálogo de carpetas** (`folders.json`, 20): `folder`, `folder-open`, `user-home`,
`user-desktop`, `folder-documents`, `folder-download`, `folder-pictures`,
`folder-music`, `folder-videos`, `folder-public`, `folder-templates`,
`folder-development`, `folder-applications`, `folder-system`, `folder-cloud`,
`folder-network`, `folder-favorites`, `folder-recent`, `folder-games`, `user-trash`.

**Catálogo de tipos** (`mimes.json`, 20): `text markdown source-code web data pdf
image video audio archive spreadsheet document presentation database executable
disk-image font certificate config default`. Cada uno con su lista de **extensiones**
(`ext`) — la lista genérica que el shell/Files usa para resolver `archivo.ext → tipo`.

```pwsh
node icons/fs-icons/gen.mjs                  # 20 carpetas + 20 tipos, 3 modos
node icons/fs-icons/gen.mjs --only folder-music
```

## 6. Iconografía por tema

**Hallazgo clave**: los temas en `themes/` **ya declaran el estilo del icono** en sus
tokens — el tema es la fuente de verdad:

- `tokens/shape.toml` → `[icon-container].shape`, `padding-pct`, escala `[radius]`.
- `tokens/color.toml` → `icon-fill`, `icon-fill-files/-system/-apps`, `icon-border-*`,
  `icon-shadow`, `icon-glow`, `color-accent`, `color-surface`, `color-bg`.

### 6.1 Perfil por tema

| Tema                 | Forma          | Motor         | Color                                              | Efectos                   |
| -------------------- | -------------- | ------------- | -------------------------------------------------- | ------------------------- |
| **modern** (default) | squircle       | tile          | paletas (sin transform)                            | sheen + sombra (macOS)    |
| **classic**          | square         | tile          | acentos vivos; **carpetas amarillas** `#F1B33C`    | plano, sin glow (Windows) |
| **dark**             | rounded        | tile          | paletas **oscurecidas** (~×0.7)                    | gradiente profundo        |
| **matrix**           | square afilado | **mono+glow** | `icon-fill #39FF14` sobre superficie negra         | glow verde, borde         |
| **neon**             | hexagon        | **mono+glow** | `icon-fill #00E5FF` + glow `#FF2EC4` sobre violeta | glow magenta, bisel       |

Dos motores: **tile** (classic/dark/modern = contenedor + paleta transformada +
sheen) y **mono+glow** (matrix/neon = superficie oscura del tema + contorno y
glifo/etiqueta en el acento con glow; sin paleta por app). Las **apps** cambian de
forma de contenedor; **carpetas/mimetypes** conservan su forma y cambian color o
pasan a mono+glow (classic = carpetas amarillas).

### 6.2 Cómo se consume

`--theme <id>` en **ambos** generadores (default = `modern`). El módulo
`icons/lib/icon-theme.mjs` (`loadProfile`) lee `icons/themes.json` (bridge:
engine/forma/transform) **+** los tokens reales del tema (parser TOML mínimo).

```pwsh
node icons/app-icons/gen.mjs --theme matrix
node icons/fs-icons/gen.mjs  --theme neon
```

### 6.3 Salida (overrides por tema)

`modern` es el default en sus ubicaciones canónicas; cada tema no-default genera sus
**overrides** dentro de su paquete:

```
themes/<scope>/<id>/icons/
├── apps/<appid>/{standard,light,dark}/{icon.svg,256.png,…}
├── places/<name>/…
└── mimetypes/<name>/…
```

Generados: classic, dark, matrix, neon (apps 39 + carpetas 20 + tipos 20 cada uno).
Preview de las dos capas × 5 temas: [`../icons/preview-themes-all.png`](../icons/preview-themes-all.png).

## 7. Resolutor del shell (implementado)

Resuelve, para una app/carpeta/archivo, la ruta del icono según el **tema** activo y
el **modo**, con fallback al default. Dos piezas:

- **`icons/index.json`** — manifiesto generado por
  [`icons/lib/build-index.mjs`](../icons/lib/build-index.mjs): lista temas, la base
  de cada icono por defecto, **qué temas tienen override** de cada icono, el mapa
  `extensión → tipo` (135 ext) y el mapeo de modos. Regenerar tras cambios:
  `node icons/lib/build-index.mjs`.
- **`icons/lib/resolve-icon.mjs`** — `createIconResolver(index)`, **puro**
  (browser-safe). Devuelve `{ dir, png, svg, themed }` o `null`.

```js
import index from "../index.json" assert { type: "json" };
import { createIconResolver } from "./resolve-icon.mjs";
const icons = createIconResolver(index);
icons.app("winx-vault", { theme: "matrix", mode: "dark" }).png
//   → themes/addons/jarwinx-matrix/icons/apps/winx-vault/dark/256.png
icons.app("winx-vault").png                 // default → apps/wxapps/winx-vault/icons/standard/256.png
icons.mime("foto.JPG").png                  // → icons/fs-icons/mimetypes/image/standard/256.png
icons.mime("backup.tar.gz").png             // ext gz → archive
icons.place("user-trash", { theme: "neon" }).svg
icons.extToCategory(".pdf")                 // → "pdf"
```

Lógica implementada:

1. **Por tema** — si el tema activo (≠ default) tiene override del icono
   (`index.*.themes`), usa `themes/<scope>/<id>/icons/<kind>/<name>/<mode>/`; si no,
   cae al **default** (`<app>/icons/…` o `icons/fs-icons/…`).
2. **Por modo** — `light→light`, `dark|high-contrast→dark`, otro/desconocido→`standard`.
3. **Por extensión** — `nombre.ext` (case-insensitive, extensión final de
   `.tar.gz`) → `index.ext` → categoría; sin match → `mimetypes/default`.
4. Rutas relativas a la raíz del repo (con `/`); el shell les antepone su prefijo de
   assets. La salida cumple la convención `icons/<mode>/256.png`.

`tools/lint/validate_wxapp.py` valida que el `[app].icon` declarado en `wxapp.toml`
exista (error si falta; las apps "completas" sin icono → warn).

### 7.1 Integración en el shell (PENDIENTE)

La lógica está completa; falta **cablearla en el shell/Files real**. Contrato para
quien lo haga:

1. **Cargar el manifiesto**: `import index from "icons/index.json"` (o `fetch`) →
   `const icons = createIconResolver(index)`. Crear el resolutor **una vez** y
   reutilizarlo (es puro, sin estado).
2. **Prefijo de assets**: las rutas devueltas son **relativas a la raíz del repo**
   (`apps/…`, `icons/…`, `themes/…`). El shell debe anteponer su base de assets
   (p. ej. mapear esas carpetas a una URL servida, o copiarlas al bundle e indexar
   por la misma ruta). Definir `assetUrl(p) = PREFIX + p`.
3. **Llamadas**: dock/lanzador → `icons.app(appId, {theme, mode})`; Files → por
   carpeta `icons.place(name, {theme, mode})`, por archivo
   `icons.mime(filename, {theme, mode})`. `theme` = tema activo del store;
   `mode` = `light`/`dark`/`high-contrast` del tema. Preferir `.png` (o `.svg` para
   escalado libre).
4. **Reactividad**: al cambiar el tema o el modo, recomputar las rutas (no cachear
   la URL resuelta más allá del ciclo de render).
5. **Regenerar** `icons/index.json` (`node icons/lib/build-index.mjs`) en el build
   tras generar iconos o tocar `themes.json`; idealmente como paso de CI.

> No requiere cambios en la capa de iconografía; es trabajo de runtime del shell.

## 8. Tema de iconos de terceros (alternativa, `icons/system-theme/`)

Para vestir el **shell completo** (archivos, mimetypes, dispositivos, places, status)
con un icon-theme de terceros de [yeyushengfan258](https://github.com/yeyushengfan258):

- **We10X** (recomendado): estética Fluent/Windows 10X, encaja con la identidad WinX.
- **Reversal**: squircle colorido (macOS-ish), alternativa. Misma estructura → mismo
  toolchain (solo cambia repo/pin y ~8 nombres de mapeo).
- Toolchain: `fetch.ps1/.sh` (descarga selectiva pineada → `cache/`, gitignored),
  `mapping.json`, `gen-app-icons.mjs` (legacy/opcional, per-app desde el tema).

```pwsh
& ./icons/system-theme/fetch.ps1            # descarga selectiva
& ./icons/system-theme/fetch.ps1 -Full      # repo completo pineado
```

**⚠ Licencia GPL-3.0** (distinta de la CC BY 4.0 propia): copyleft sobre los assets
(no sobre el código). Si se adopta, requiere atribución en `manifest.toml
[[attributions]]`, `THIRD-PARTY-NOTICES.md` y About, y conviene un ADR. Por eso las
capas propias (apps/fs) son la vía por defecto.

## 9. Licencias (resumen)

| Origen                                         | Licencia                                   | Dónde                         |
| ---------------------------------------------- | ------------------------------------------ | ----------------------------- |
| Glifos Font Awesome y assets propios derivados | **CC BY 4.0** (glifo) + MIT (forma/código) | apps, fs, temas propios       |
| Tema de terceros We10X/Reversal                | **GPL-3.0-or-later**                       | solo si se usa `system-theme` |
| Registro `Icons.*` (MUI)                       | Apache-2.0                                 | componentes React             |

La atribución FA se conserva embebida en cada SVG generado. Mezclar CC BY 4.0 y
(opcional) GPL-3.0 es legal manteniéndolos **separados y atribuidos**.

## 10. Comandos

```pwsh
# Glifos FA
& ./icons/sync.ps1                              # actualiza/descarga glifos (host)
# Iconos de app
node icons/app-icons/gen.mjs                    # default (modern)
node icons/app-icons/gen.mjs --theme matrix     # override de tema
# Iconos de ficheros
node icons/fs-icons/gen.mjs
node icons/fs-icons/gen.mjs --theme neon
# Tema de terceros (opcional)
& ./icons/system-theme/fetch.ps1
```

(`bun run icons:app` · `icons:fs` · `icons:fa:sync` · `icons:sys:fetch` en `package.json`.)

## 11. Pendiente

- [x] **Resolutor del shell/Files** (tema activo → override → default; modo; ext→mime).
      `icons/lib/{build-index,resolve-icon}.mjs` + `icons/index.json`. §7.
- [ ] Integrar el resolutor en el shell/Files real (servir las rutas como assets).
- [x] Check de existencia de icono en `tools/lint/validate_wxapp.py` (declarado → debe existir).
- [ ] Atribución FA agregada por app en `manifest.toml [[attributions]]`.
- [ ] Variantes `folder-open` reales y emblemas de estado (symlink/oculto/bloqueado).
- [ ] (Opcional) animación CRT/flicker + scanlines para matrix (de `tints.toml`).
- [ ] (Opcional) converger `sdk/.../@winxos/ui/scripts/gen-icons.mjs` en `app-icons/gen.mjs`.
- [ ] (Si se adopta system-theme) pase de marca de mapeos + ADR de licencia GPL.

## 12. Referencias

- Toolchains: [`icons/README.md`](../icons/README.md) ·
  [`icons/app-icons/README.md`](../icons/app-icons/README.md) ·
  [`icons/fs-icons/README.md`](../icons/fs-icons/README.md) ·
  [`icons/system-theme/README.md`](../icons/system-theme/README.md)
- Font Awesome (congelado): [`FONTAWESOME-Icons.md`](FONTAWESOME-Icons.md)
- Glifos: [`icons/SOURCES.md`](../icons/SOURCES.md)
- Esquema de temas y tokens: [`themes/README.md`](../themes/README.md)
- Glass Design System: [`sdk/packages/@winxos/ui/README.md`](../sdk/packages/@winxos/ui/README.md)
- Política de marca: [`branding-map.md`](branding-map.md)
