# @winxos/ui — WinX Glass Design System

Tokens, tema MUI v6, componentes e iconografía **compartidos por todas las apps
`.wxapp`** de WinX OS. Un solo origen del aspecto: tipografía, cajas, colores,
radios y **dark/light según el sistema operativo, siempre**.

> Materializa el Glass Design System ([ADR-0033](../../../../docs/decisions/ADR-0033-glass-design-system.md))
> sobre la pila oficial React 18 + MUI v6 (ADR-0028). Sustituye los temas
> divergentes que tenían `winx-mcp`, `winx-terminal` y los scaffolds de `wxapps/`.

## Instalación

```jsonc
// package.json de la app
"dependencies": {
  "@winxos/ui": "workspace:*",
  "@mui/material": "^6.0.0",
  "@mui/icons-material": "^6.0.0",
  "@emotion/react": "^11.13.0",
  "@emotion/styled": "^11.13.0"
}
```

## Uso mínimo

```tsx
import { createRoot } from "react-dom/client";
import { WinxApp } from "@winxos/ui";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <WinxApp>
    <App />
  </WinxApp>,
);
```

`<WinxApp>` aporta `ThemeProvider` + `CssBaseline` + estilos Glass y resuelve el
modo claro/oscuro:

- **Standalone** → sigue `prefers-color-scheme` del SO (`defaultMode="system"`).
- **Dentro de WinX OS** → adopta el esquema y el acento que inyecta el runtime
  (`window.__WINXOS_THEME__`) y activa la translucidez Glass.

## Qué exporta

| Categoría | Exports |
|-----------|---------|
| Provider  | `WinxApp` |
| Tema      | `createWinxTheme`, `winxTheme`, `readOsTheme`, `WinxGlobalStyles` |
| Tokens    | `palette`, `typography`, `radii`, `spacingUnit`, `glass`, `motion`, `tooltip`, `focusRing` |
| Iconos    | `Icons` (registro semántico), `WinxLogo` |
| Componentes | `Panel`, `AppHeader`, `ModeToggle`, `StatusChip`, `SectionTitle`, `EmptyState` |
| Primitivas MUI | `Box`, `Stack`, `Grid`, `Button`, `Typography`, `Card`, `Chip`, … |
| Utilidades MUI | `useColorScheme`, `useTheme`, `alpha`, `styled` |

## Componentes

- **`Panel`** — la caja base (Paper con radio/padding/borde consistentes). Props
  `glass`, `interactive`, `padding`.
- **`AppHeader`** — barra superior estándar: marca + título + acciones + ModeToggle.
- **`StatusChip`** — chip semántico (`active`, `new`, `deprecated`, `error`…).
- **`SectionTitle`** / **`EmptyState`** — encabezados de sección y estados vacíos.
- **`ModeToggle`** — alterna claro/oscuro.

> **Tooltips**: estilados globalmente desde el tema (radio, tipografía, sombra y
> flecha coherentes; `arrow` por defecto). Aparecen con una **breve pausa de
> cortesía** y, dentro de una barra, instantáneos a partir del segundo. Cualquier
> `<Tooltip>` queda alineado sin configurar nada; ajusta los tiempos en `tooltip` (tokens).

## Iconografía

Usa el registro semántico para que el mismo concepto tenga el mismo icono en todas
las apps:

```tsx
import { Icons } from "@winxos/ui";
<IconButton><Icons.settings /></IconButton>
```

Si falta un concepto, **añádelo en [`src/icons.ts`](src/icons.ts)** (no en la app).

## Iconos de app (launcher / favicon)

Distintos de los glifos de UI: son el icono de cada app (azulejo con el acento
WinX + un glifo). Se generan con un script a partir de un glifo de 24×24:

```sh
node sdk/packages/@winxos/ui/scripts/gen-icons.mjs   # o: bun run gen:icons
```

- Salida: `icon.svg` **maestro 512×512** (vectorial) por app, en su `icons/` (y
  `public/icon.svg` como favicon en las apps Vite). La marca WinX está en
  [`assets/icon.svg`](assets/icon.svg).
- PNG (16/32/48/256/512): el script los genera **si `sharp` está instalado**
  (`bun add -d sharp`). Sin rasterizador, el SVG ya sirve como icono.
- Añadir una app = una línea en `APPS` dentro del script (glifo + acento opcional).

## Plantilla

Scaffold listo para copiar en [`template/`](template/). Ver la guía completa de
estilo en [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).
