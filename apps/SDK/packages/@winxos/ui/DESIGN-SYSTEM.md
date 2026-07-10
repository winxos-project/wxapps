# WinX Glass Design System — guía de desarrollo

Normas para que **todas las apps `.wxapp` se vean homogéneas**: misma tipografía,
mismos tamaños, mismas cajas, mismos colores y **dark/light según el SO siempre**.
Implementadas en [`@winxos/ui`](README.md). Si sigues estas reglas, la coherencia
y el modo claro/oscuro salen gratis.

---

## 1. Principios

1. **El aspecto sale del tema, no de la app.** Nunca hardcodees colores
   (`#fff`, `hsla(...)`), tamaños (`fontSize: 11`) ni radios sueltos. Usa
   componentes, variantes de `Typography` y tokens.
2. **Dark/light = SO, siempre.** No fuerces un modo. `WinxApp` sigue
   `prefers-color-scheme` en standalone y el esquema del compositor dentro de
   WinX OS. El acento lo marca el SO si está disponible.
3. **Una caja, un patrón.** Agrupa contenido en `Panel`; encabeza con
   `AppHeader`/`SectionTitle`; vacíos con `EmptyState`. No reinventes.
4. **Un icono por concepto.** Usa `Icons.<nombre>`. Mismo significado → mismo
   icono en todas las apps.
5. **El motor no se toca.** Esto es solo la capa visual; la lógica/núcleo de cada
   app es independiente.

---

## 2. Color

Paletas en [`src/tokens.ts`](src/tokens.ts) (`palette.light` / `palette.dark`).
El **acento** (`primary`/`secondary`) se sobreescribe con el del SO cuando existe.

| Rol | Light | Dark | Uso |
|-----|-------|------|-----|
| `primary` | `#5b54e6` | `#8b85ff` | acción principal, selección, marca |
| `secondary` | `#0fb5a8` | `#3ad6c8` | acento secundario, "nuevo" |
| `background.default` | `#f5f6fa` | `#0f1117` | fondo de la ventana |
| `background.paper` | `#ffffff` | `#171a22` | superficies / cajas |
| `text.primary` / `secondary` | `#1a1d27` / `#5a6072` | `#e7e9f0` / `#9aa0b4` | texto |

Accede a ellos por el tema, no por el token directo:
`sx={{ color: 'text.secondary', bgcolor: 'background.paper' }}` o la variable CSS
`var(--mui-palette-primary-main)`.

---

## 3. Tipografía (tamaños de letra fijos)

Una sola familia: **Inter / Segoe UI**. Base **14px**. Usa SIEMPRE una variante de
`Typography`; no pongas `fontSize` a mano.

| Variante | Tamaño | Peso | Uso |
|----------|--------|------|-----|
| `h1` | 28 | 700 | título de pantalla (raro en apps de ventana) |
| `h2` | 24 | 700 | título grande |
| `h3` | 20 | 700 | sección principal |
| `h4` | 18 | 600 | subsección |
| `h5` | 16 | 600 | título de `SectionTitle` |
| `h6` | 15 | 700 | título de `AppHeader` |
| `subtitle1` | 15 | 600 | título de tarjeta |
| `subtitle2` | 13 | 600 | etiqueta destacada |
| `body1` | 14 | 400 | texto por defecto |
| `body2` | 13 | 400 | texto secundario / descripciones |
| `button` | 14 | 600 | botones (sin MAYÚSCULAS) |
| `caption` | 12 | 400 | metadatos, pies |
| `overline` | 11 | 700 | etiquetas de grupo (MAYÚSCULAS) |

Monoespaciada (`tokens.typography.fontFamilyMono`) solo para código/terminal.

---

## 4. Espaciado, cajas y radios

- **Espaciado**: unidad base **8px** (MUI `spacing`). Usa múltiplos: `sx={{ p: 2, gap: 1.5 }}`.
  Padding de página: `p: { xs: 2, md: 3 }`.
- **Radios**: `sm 6` (botones/inputs) · `md 10` (cajas/cards, por defecto) · `lg 16`
  (diálogos/superficies grandes) · `pill 999` (chips).
- **Cajas**: usa `Panel` (radio `md`, borde `divider`, fondo `paper`). `interactive`
  para hover; `glass` para chrome translúcido.
- **Bordes/sombra**: borde `1px solid var(--mui-palette-divider)`; resalte de
  selección con `tokens.focusRing`. Evita sombras pesadas (estilo plano + Glass).

---

## 5. Dark / light según el SO

```tsx
<WinxApp>            {/* defaultMode="system" por defecto */}
  <App />
</WinxApp>
```

- **Standalone**: MUI usa `cssVariables` + `colorSchemes.{light,dark}` y sigue
  `prefers-color-scheme`. El usuario puede anular con `ModeToggle`.
- **WinX OS**: `WinxApp` lee `window.__WINXOS_THEME__`, fuerza el esquema del
  compositor, aplica su acento y activa `data-winx-glass="on"` (translucidez).

No escribas lógica de tema en la app: ya está resuelta. Para un color que dependa
del modo, usa tokens del tema (`text.secondary`, `divider`, …), nunca un hex fijo.

---

## 6. Glass (translucidez)

El tratamiento Glass solo se activa dentro de WinX OS. Marca como translúcidos los
elementos de *chrome* con la clase `winx-glass` o `<Panel glass>`. El contenido que
debe ser legible (editores, tablas densas) se queda **opaco**.

---

## 7. Checklist por app

- [ ] Entry envuelto en `<WinxApp>`.
- [ ] `AppHeader` arriba (marca + título + acciones + ModeToggle).
- [ ] Contenido en `Panel`; secciones con `SectionTitle`; vacíos con `EmptyState`.
- [ ] Iconos vía `Icons.*` (añade los que falten a `src/icons.ts`).
- [ ] Cero colores/tamaños/radios hardcodeados (todo por tema/tokens).
- [ ] Probado en claro y oscuro (alterna el modo del SO o usa `ModeToggle`).
- [ ] `tsc --noEmit` y `biome check` limpios.

---

## 8. Migrar una app existente

1. Añade `@winxos/ui` a `dependencies` y elimina el `theme.ts`/CSS propio.
2. Reemplaza `<ThemeProvider theme={...}><CssBaseline/>…` por `<WinxApp>…</WinxApp>`.
3. Sustituye barras superiores ad-hoc por `AppHeader`, cajas por `Panel`, etc.
4. Cambia imports de `@mui/icons-material/*` por `Icons.*` (añade los que falten).
5. Borra colores/tamaños inline; pásalos a variantes/tokens.
6. Verifica en claro y oscuro.

> Apps de referencia para migrar primero: `winx-mcp` (ya casi alineada) y los
> ~30 scaffolds de `apps/wxapps/*` (hoy con placeholder oscuro hardcodeado).
> `winx-crea` conserva su look VSCodium propio (editor): solo adopta acento/Glass
> vía sus variables `--vsc-*`; no necesita migrar a `@winxos/ui`.
