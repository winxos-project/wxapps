# ADR-0033: Glass Design System unificado — estética macos-web para el shell WinX

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop), infra (@winxos/theme, @winxos/shell)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-03

## Contexto

El shell WinX Tier 2 tenía inconsistencias visuales acumuladas:

- `winx-panel`: fondo sólido `rgba(26,31,43,0.85)` sin `backdrop-filter`.
- `winx-launcher`: overlay oscuro plano, barra de búsqueda genérica MUI.
- `@winxos/shell/TitleBar`: fondo `background.paper` plano, controles Windows
  convencionales (gris en hover → rojo en Close).
- `winx-applets/AppletShell`: tema propio (`createTheme` local), fuera de
  `@winxos/shell`, divergente en colores y blur.
- `winx-welcome/Wizard`: `Paper` plano sin blur ni sombra.

Se tomó como referencia de diseño el proyecto **macos-web** (PuruVJ/macos-web)
para adoptar su lenguaje de glassmorfismo, dock con magnitud y launcher
estilo Launchpad, adaptándolo a la identidad WinX (controles en la derecha,
paleta azul `#0A84FF`, i18n ES/EN).

## Decisión

Se define un **Glass Design System** unificado con los siguientes pilares:

### 1. Tokens de diseño (`@winxos/theme/src/tokens.ts`)

Nuevo objeto `glass` exportado como token canónico:

| Token | Valor | Uso |
|---|---|---|
| `glass.panel` | `hsla(222,29%,8%,0.72)` | Dock, top bar, applets |
| `glass.chrome` | `hsla(222,29%,10%,0.88)` | TitleBar, commandBar, statusBar |
| `glass.window` | `hsla(222,29%,7%,0.96)` | Área de contenido de ventana |
| `glass.border` | `rgba(255,255,255,0.08)` | Separadores entre superficies |
| `glass.inset` | `rgba(255,255,255,0.05)` | Borde interno de cápsulas |
| `glass.blur` | `blur(20px)` | Blur estándar de chrome |
| `glass.blurStrong` | `blur(28px)` | Blur fuerte de applets/popups |
| `glass.shadowWindow` | `0 24px 80px rgba(0,0,0,0.8), …` | Sombra de ventana CSD |
| `glass.controlClose` | `#FF5F57` | Color hover botón cerrar |
| `glass.controlMinimize` | `#FFBE2E` | Color hover botón minimizar |
| `glass.controlMaximize` | `#28C840` | Color hover botón maximizar |

### 2. Componentes de chrome (`@winxos/shell`)

**`TitleBar`** — rediseño completo:
- 38 px de altura, `glass.chrome` + `glass.blur`.
- Controles (derecha): círculos de 14 px; en hover: colores traffic-light
  (`#FF5F57` / `#FFBE2E` / `#28C840`); glífos SVG visibles solo en hover.
- Atributo `data-winx-drag-region` para el host Wayland.

**`AppShell`** — chrome glass:
- TitleBar + commandBar (`glass.chrome` + blur) + área contenido (`glass.window` sólido) + statusBar.

**`AppletShell`** (nuevo en `@winxos/shell`):
- Cápsula flotante `glass.panel` + `glass.blurStrong`, `border-radius: 16px`.
- Cabecera opcional + botón cierre.
- Exportado como canónico — `winx-applets` lo consume vía `WinxApp`.

**`useMenuBar`** (nuevo hook en `@winxos/shell`):
- API forward-compatible para que las apps declaren menús en el top-bar global.
- Stub actual: notifica `__winxBridge.notify("menuBar.setMenus", …)`.
- Se conectará al bridge IPC en Fase 13.

### 3. Panel — layout de dos superficies

`winx-panel` pasa de taskbar único a layout overlay:

| Superficie | Anchor | Altura | Tipo |
|---|---|---|---|
| `WinxTopBar` | TOP | 28 px | Fixed, full-width, glass |
| `WinxDock` | BOTTOM center | dinámico | Flotante, cápsula glass |

Host Rust `winx-panel-host` lanza con `--overlay`:
- `Anchor::ALL` (fill output), `exclusive_zone(0)`, background `0x00000000`.

**Dock** — efecto magnitud macos-web:
- 6 ítems pinned + separador + ventanas activas no pinned.
- Base 52 px, max 88 px, radio de influencia 110 px.
- Spring CSS: `cubic-bezier(0.34, 1.56, 0.64, 1)` 140 ms.

### 4. Launcher — Launchpad style

`winx-launcher` pasa de grid plano a:
- Overlay full-screen `backdrop-filter: blur(32px)`.
- Barra Spotlight (`SearchIcon`, `border-radius: 14px`, `glass.chrome`).
- Category pills (`border-radius: 20px`, seleccionado `rgba(10,132,255,0.55)`).
- Iconos 72 px `border-radius: 18px`, hover scale 1.05×.

### 5. Compatibilidad de apps existentes

Apps que ya usan `AppShell` heredan el nuevo look sin cambios:
`winxos-settings`, `jarwinx-files`, `winx-firewall-gui`, `winx-taskmgr`.

Apps actualizadas manualmente:
- `winx-welcome/Wizard`: Paper con `glass.chrome + blur + border-radius:16px`.
- `winx-applets`: migrado a `WinxApp + AppletShell` canónico.

## Alternativas consideradas

### Alternativa A — Adoptar Tauri/Shadcn UI
- Pros: componentes glass nativos disponibles.
- Contras: requiere reescribir todo el Tier 2 (React+MUI ya aceptado en ADR-0028).
- Descartada.

### Alternativa B — CSS global custom properties sin tokens centralizados
- Pros: simple.
- Contras: divergencia garantizada en el tiempo; imposible auditar en CI.
- Descartada.

## Consecuencias

### Positivas
- Una sola fuente de verdad (`glass.*`) importable en cualquier app Tier 2.
- TitleBar, commandBar, statusBar, dock, top-bar y applets visualmente coherentes.
- `useMenuBar` establece el contrato de API sin romper nada cuando el bridge esté listo.

### Negativas / riesgos
- `backdrop-filter` requiere GPU (compositor 3D). En LLVMPIPE/software, el blur
  degrada a fondo opaco — aceptable (fallback graceful).
- `glass.window` muy oscuro puede reducir contraste en modo light.
  → El modo light sigue usando `palette.light.*` de `@winxos/theme`; el glass
  sólo se aplica en modo dark (default del panel y las apps).

### Acciones derivadas

- [x] `@winxos/theme/tokens.ts` — objeto `glass` + `radius.xl`.
- [x] `@winxos/shell/TitleBar.tsx` — rediseño traffic-light.
- [x] `@winxos/shell/AppShell.tsx` — chrome glass.
- [x] `@winxos/shell/AppletShell.tsx` — nuevo componente.
- [x] `@winxos/shell/useMenuBar.ts` — stub API.
- [x] `@winxos/shell/index.tsx` — exportaciones actualizadas.
- [x] `winx-panel` — WinxTopBar + WinxDock + overlay host.
- [x] `winx-launcher` — Launchpad + CategoryPills + LaunchpadGrid.
- [x] `winx-applets` — migrado a @winxos/shell.
- [x] `winx-welcome` — Paper glass.
- [ ] Modo light del glass (Phase 13) — tokens `glass.light.*`.
- [ ] `useMenuBar` conectado al bridge IPC (Phase 13).

## Verificación

- `bun run typecheck` de todos los paquetes afectados: limpio ✅
- `bun test` total: 108/108 ✅
- Auditoría visual: screenshots `out/uxqa/` tras `make uxqa-capture`.
- CI: `lint.yml` comprueba imports de `glass` (no se admite `createTheme` local en apps Tier 2).

## Referencias

- ADR-0028 — Toolkit Tier 2: React+MUI.
- ADR-0029 — winx-panel React+MUI sobre WPE + layer-shell.
- ADR-0030 — jarwinx-files React+MUI.
- PuruVJ/macos-web — referencia de diseño (Svelte, MIT).
- [ROADMAP.md](../ROADMAP.md) (experiencia post-v1.0) — shell macos-web aesthetic.
