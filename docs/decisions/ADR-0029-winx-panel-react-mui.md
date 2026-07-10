# ADR-0029: winx-panel — panel del escritorio en React + MUI

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop)
- **Autores**: @core-team
- **Fecha**: 2026-05-26

## Contexto

La ISO Live Workstation 0.3.0-poc ([ADR-0043](ADR-0043-live-iso-workstation-tier4.md))
usa `weston desktop-shell` como panel: sin tooltips, sin tray SNI, sin
indicadores de estado, iconos heterogéneos. El [ROADMAP-UX](../../archivo/ROADMAP-UX.md) §1
fija como objetivo un panel WinX propio con botón Inicio, lista de ventanas,
tray y reloj coherentes con el tema.

[ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md) acaba de fijar el toolkit
Tier 2 como **React 18 + MUI v6** sobre `winx-jr` + WPE WebKit. Falta
concretar **cómo se construye el panel** sobre ese stack, dado que un panel
no es una ventana normal: es una superficie `wlr-layer-shell` con anclajes,
zona exclusiva y comportamiento tray.

## Decisión

`apps/winx-panel/` es una aplicación React + MUI ejecutada en `winx-jr`
dentro de un host WPE WebKit configurado en modo **layer surface**.

Arquitectura:

```
+---------------------------------------------------------+
|  winxos-compositor (wlroots, ADR-0026)                    |
|   - wlr-layer-shell-v1                                  |
|   - wlr-foreign-toplevel-management-v1                  |
|   - StatusNotifierItem (xdg-portal-winx)                |
+----------------------↑----------------------------------+
                       │ Wayland protocols
+----------------------┴----------------------------------+
|  winx-panel-host (Rust bin)                             |
|   - crea wl_surface via layer_shell (anchor=bottom,     |
|     exclusive_zone=40, layer=top)                       |
|   - embebe WPE WebKit (wpe_view_backend_*)              |
|   - puente IPC ↔ Bun/winx-jr                            |
+----------------------↑----------------------------------+
                       │ JSON-RPC over UNIX socket
+----------------------┴----------------------------------+
|  winx-panel (React + MUI, ejecutado por winx-jr)        |
|   src/                                                  |
|    ├── App.tsx        layout 3 zonas (left/center/right)|
|    ├── StartButton.tsx → emite "launcher.toggle"        |
|    ├── Taskbar.tsx    lista wlr-foreign-toplevel        |
|    ├── Tray.tsx       SNI items                         |
|    ├── Clock.tsx      reloj + fecha                     |
|    └── theme.ts       MUI createTheme (Light/Dark/HC)   |
+---------------------------------------------------------+
```

Componentes clave:

- **`winx-panel-host`** (binario Rust pequeño, `apps/winx-panel/host/`):
  embebe WPE como `layer-shell` surface y expone un canal IPC al proceso
  Bun. No contiene UI; sólo glue Wayland.
- **`winx-panel` (React app)**: corre dentro del WebView, importa
  `@winxos/desktop` para consumir `tray`, `windows`, `pkg`, `aki`.
- **Layout fijo**:
  - Anchor: `bottom | left | right` (panel a lo ancho, abajo).
  - Exclusive zone: 40 px lógicos (escala HiDPI aplicada por compositor).
  - Layer: `top` (sobre apps, debajo de overlays como notificaciones).
- **Tres zonas** (flexbox MUI):
  - **Izquierda**: StartButton + accesos directos fijos
    (Files, Terminal, separador, ancladas).
  - **Centro**: Taskbar con ventanas abiertas
    (vía `wlr-foreign-toplevel-management`).
  - **Derecha**: Tray (SNI) + reloj.
- **Tema**: importa `winx-theme/tokens` (ADR-0027 — WinX Motion) y los
  inyecta en `createTheme` de MUI; reactivo al modo claro/oscuro/HC del
  sistema (`prefers-color-scheme` + override desde Settings).
- **Coexistencia con weston**: bandera `WINX_PANEL=winx|weston` leída por
  `winxos-init`. Default `weston` hasta Phase 8, luego `winx` por defecto.

## Alternativas consideradas

### Alt A — Panel nativo en Rust + GTK4
- Pros: menor RAM, sin WebView, accesibilidad GTK madura.
- Contras: rompe la decisión de un único stack UI (ADR-0028); duplica
  conocimiento (Rust+GTK ≠ TS+React); MUI no tiene equivalente directo en
  GTK.
- Descartada por consistencia.

### Alt B — Parchear weston desktop-shell
- Pros: trabajo mínimo, ya está en la ISO.
- Contras: parches divergentes upstream (mala sync), sin tray SNI ni
  layer-shell custom, animaciones limitadas; no resuelve el problema de
  fondo.
- Descartada: deuda técnica permanente.

### Alt C — Embeber el panel dentro del propio compositor
- Pros: latencia cero, sin IPC.
- Contras: viola separación de procesos (un crash del panel tumba el
  compositor); dificulta hot-reload durante desarrollo; mezcla render
  Vulkan del compositor con render WebKit del panel.
- Descartada por aislamiento.

## Consecuencias

### Positivas

- Mismo stack UI (React + MUI) que el resto de Tier 2.
- Hot-reload del panel durante desarrollo (`bun --hot`) sin reiniciar
  compositor.
- Tray SNI estándar → indicadores escritos en cualquier toolkit que hable
  el protocolo (firewall-gui actual incluido).
- Accesibilidad por defecto (MUI WAI-ARIA + AT-SPI del WebView).

### Negativas / riesgos

- Coste RAM del WebView (~50–80 MB RSS estimado). Mitigación: compartir
  `NetworkProcess` con otras apps; medir y optimizar en Phase 8.
- Latencia de IPC Bun ↔ host Rust ↔ Wayland: aceptable para UI de panel
  (no se anima a 60 fps por interacción de usuario).
- Dependencia dura de WPE WebKit en la ISO (ya prevista en ADR-0028).

### Acciones derivadas

- [ ] Scaffold `apps/winx-panel/host/` (Rust, embebido WPE + layer-shell).
- [ ] Scaffold `apps/winx-panel/` (React + MUI + bun) con
      Start/Taskbar/Tray/Clock stubs.
- [ ] Implementar bridge JSON-RPC `panel.windows.*`, `panel.tray.*` en
      `@winxos/desktop`.
- [ ] Integrar en `weston.ini` flag `WINX_PANEL` (Phase 7.5b).
- [ ] QA visual baseline panel claro/oscuro/HC.

## Verificación

- Boot a ISO con `WINX_PANEL=winx` → panel visible en < 8 s con
  StartButton, reloj y al menos un SNI item.
- `winxos-pkg install foo.wxpkg` con `[ui]` válido → aparece en Taskbar al
  abrir la app sin reiniciar panel.
- Build multi-arch: bundle TS reproducible + binario Rust host para
  `x86_64` y `aarch64`.

## Referencias

- [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md) (toolkit),
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md) (compositor),
  [ADR-0027](ADR-0027-winx-motion-graphics-language.md) (tokens),
  [ADR-0049](ADR-0049-live-iso-gui-weston14.md) (weston actual),
  [ROADMAP-UX](../../archivo/ROADMAP-UX.md) §1 y §2.
