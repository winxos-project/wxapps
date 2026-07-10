# 04 — Iconografía: `<FaIcon />` y `winx-icon://`

> WinX usa **Font Awesome 7 Free** (CC BY 4.0) como única fuente de iconos del sistema. Esta página explica cómo usarlos en `.wxapp`. La documentación canónica está en [docs/FONTAWESOME-Icons.md](../../docs/FONTAWESOME-Icons.md).

---

## Reglas no negociables

1. **Solo Font Awesome 7 Free**. Prohibido `@mui/icons-material`, `lucide-react`, `react-icons`, `@tabler/icons`, SVGs inline custom para iconos comunes.
2. **Solo via `@winx/icons`**. No importes directamente SVGs de `/icons/solid/...`.
3. **Brands prohibidos**: `brands/*` no está en el catálogo. Si necesitas un logo de tercero, lo distribuyes dentro del propio `.wxpkg` con licencia propia.
4. **Nombre canónico**: el del archivo upstream FA, sin extensión (`folder-blank`, `floppy-disk`, `gear`, `triangle-exclamation`).

---

## Uso básico

```tsx
import { FaIcon } from "@winx/icons";

<FaIcon name="folder" />                          // 16px solid default
<FaIcon name="folder-blank" variant="regular" />  // outlined
<FaIcon name="floppy-disk" size={24} />           // tamaño custom
<FaIcon name="gear" color="primary.main" />       // color del tema (token)
<FaIcon name="triangle-exclamation" color="warning.main" />
```

Props completas:

```ts
type FaIconProps = {
  name: FaIconName;                                  // autocompletado: ~2000 nombres
  variant?: "solid" | "regular";                     // default: "solid"
  size?: number | "sm" | "md" | "lg" | "xl";         // default: 16
  color?: string;                                    // theme token o color CSS
  spin?: boolean;                                    // animación rotación
  rotation?: 0 | 90 | 180 | 270;
  className?: string;
  sx?: SxProps;                                      // MUI sx
  "aria-label"?: string;                             // accesibilidad
};
```

---

## En botones MUI

```tsx
import { Button, IconButton } from "@mui/material";
import { FaIcon } from "@winx/icons";

<Button
  variant="contained"
  startIcon={<FaIcon name="floppy-disk" />}
>
  Guardar
</Button>

<IconButton aria-label="Cerrar">
  <FaIcon name="xmark" />
</IconButton>
```

---

## Icono de la app (`.wxapp`)

El icono de la app **no es** Font Awesome: es un PNG/ICO propio en `assets/icon.png` declarado en `manifest.winx.toml`:

```toml
[app]
icon = "assets/icon.png"   # mínimo 256×256, recomendado 512×512
```

Para mostrar el icono dentro de la propia app:

```tsx
import { useWinXTheme } from "@winx/ui";

const { appIcon } = useWinXTheme();   // resuelve a la ruta del icon del manifest
<img src={appIcon} alt="App icon" width={32} height={32} />
```

---

## Categorías más usadas (cheat-sheet)

| Concepto | Nombre FA |
| --- | --- |
| Archivos | `folder`, `folder-open`, `folder-blank`, `file`, `file-lines`, `file-code` |
| Sistema | `gear`, `power-off`, `user`, `users`, `lock`, `lock-open`, `key`, `bell` |
| Acciones | `plus`, `minus`, `trash-can`, `copy`, `floppy-disk`, `pen-to-square`, `rotate-left` |
| Navegación | `house`, `magnifying-glass`, `bars`, `chevron-left`, `chevron-right`, `arrow-left`, `arrow-right` |
| Ventanas | `xmark`, `window-minimize`, `window-maximize`, `window-restore`, `ellipsis`, `ellipsis-vertical` |
| Media | `play`, `pause`, `stop`, `volume-high`, `volume-low`, `volume-xmark`, `microphone`, `microphone-slash` |
| Red | `wifi`, `ethernet`, `cloud`, `server`, `globe`, `link`, `link-slash` |
| Estado | `circle-check`, `circle-xmark`, `circle-exclamation`, `triangle-exclamation`, `circle-info` |
| Batería | `battery-full`, `battery-three-quarters`, `battery-half`, `battery-quarter`, `battery-empty` |
| Apps | `terminal`, `code`, `calculator`, `robot`, `image`, `music`, `video` |
| Tipografía | `bold`, `italic`, `underline`, `align-left`, `align-center`, `align-right` |
| Edición | `scissors`, `paste`, `clipboard`, `magnifying-glass-plus`, `magnifying-glass-minus` |

Catálogo completo: [packages/@winx/icons/src/catalog.ts](../packages/@winx/icons/src/catalog.ts).

---

## `winx-icon://` (referencia para temas y assets)

Para uso fuera de React (config TOML, registry, applets nativos), WinX usa el esquema URI:

```
winx-icon://files/folder-blank
winx-icon://system/gear
winx-icon://status/circle-check
```

El compositor y `winx-uxtheme` resuelven estos URIs al SVG correspondiente respetando el tema activo. Las apps `.wxapp` **no** necesitan usar esto directamente — `<FaIcon name="..." />` ya lo gestiona.

---

## Atribución (CC BY 4.0)

El propio runtime WinX añade la atribución global en `WinX Settings → Acerca de`. **No** necesitas duplicarla en tu `.wxapp`. Si distribuyes tu app fuera del Store oficial, incluye en tu `README`:

> Icons from Font Awesome Free 7.x — CC BY 4.0 — https://fontawesome.com/license/free
