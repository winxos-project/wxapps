# ADR-0032: JarWinX IA Orb como elemento permanente del escritorio

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-03

## Contexto

El agente JarWinX (Intelligence) corre como daemon Tier 3 y publica su estado
operativo en el bus InterWinX (`org.winx.intelligence:state.changed`). Hasta
ahora su representación visual residía en `intelligence/apps/jarwinx/avatar/`
como una ventana flotante independiente (`Window.create({ decorations: false,
alwaysOnTop: true })`).

Este diseño presenta varios problemas:
- La ventana del avatar compite con el compositor de ventanas y aparece en el
  Alt+Tab, lo que produce ruido visual y de gestión.
- Requiere un proceso WPE separado con su propia memoria de heap JS.
- No está acoplada al ciclo de vida del panel: puede morir de forma silenciosa.
- Su posición en pantalla no está coordinada con el dock ni con el top-bar.

## Decisión

La visualización del estado del agente Intelligence se mueve al **surface del
panel** (`apps/winx-panel`), que ya corre en modo overlay full-screen
(`--overlay`, ADR-0029). El componente `JarWinXOrb` se monta directamente en
`Panel.tsx` como elemento `position: fixed` sin ventana ni decoración.

### Diseño visual

- **Canvas 2D** de 140 px de diámetro con 100 partículas.
- **Núcleo luminoso central**: gradiente radial cuyo color cambia por estado.
- **Partículas**: distribución gaussiana orbital + movimiento browniano errante
  (amplitud +40 % vs. el avatar original) + burst al transicionar de estado.
- **Paleta por estado**:
  | Estado        | Color dominante |
  |---------------|-----------------|
  | `idle`        | blanco/plata     |
  | `perceiving`  | cian/turquesa    |
  | `thinking`    | rojo             |
  | `working`     | ámbar/naranja    |
  | `communicating` | verde          |
  | `correcting`  | azul             |
  | `asking`      | violeta + ring   |
  | `paused`      | gris atenuado    |

### Interacción

- **Drag** libre por el escritorio (posición persistida en `~/.config/winx/orb.toml` — Fase 13).
- **Clic derecho**: menú contextual (glass) con: Abrir JarWinX | Pausar IA | Ocultar orbe.
- **`Super+A`**: alterna visibilidad.
- **Idle**: opacidad 0.5 — no intrusiva.
- **`asking`**: anillo de borde violeta — solicita atención del usuario.
- **Timeout 9 s**: si no llegan eventos, vuelve a `idle`.

### Suscripción al estado

`useOrbState` prioriza en orden:
1. `__winxBridge.subscribe("org.winx.intelligence:state.changed")` (IPC bridge nativo).
2. `InterWinX.subscribe(...)` (bus Bun si el bridge no está disponible).
3. Mock cíclico cuando `WINX_DEV_MOCK=1`.

## Alternativas consideradas

### Alternativa A — Mantener ventana flotante separada
- Pros: aislamiento de proceso.
- Contras: aparece en taskbar/Alt+Tab; doble proceso WPE; puede morir silenciosamente.
- Descartada.

### Alternativa B — Layer-shell surface separado
- Pros: proceso independiente del panel.
- Contras: requiere una surface adicional y un host Rust extra; añade complejidad
  de coordinación de posición con el dock.
- Descartada: el surface overlay del panel ya cubre todo el screen; montar
  el orb dentro es equivalente sin el coste extra.

### Alternativa C — Applet tray (solo icono de estado)
- Pros: mínima huella visual.
- Contras: no transmite la sensación de agente activo; el usuario no percibe
  cuándo la IA está procesando vs. respondiendo vs. pidiendo confirmación.
- Descartada.

## Consecuencias

### Positivas
- Elemento siempre visible y siempre vivo dentro del proceso del panel.
- Sin ventana adicional — cero impacto en el taskbar y en la gestión de ventanas.
- Ciclo de vida ligado al panel: si el panel muere, también muere el orb.
- Un único proceso WPE para todo el chrome del escritorio.

### Negativas / riesgos
- Si el canvas tiene un bug de animación, afecta al panel entero (misma WebView).
  → Mitigado con `try/catch` en el loop RAF y fallback a canvas vacío.
- La posición del orb no es persistente hasta Fase 13.

### Acciones derivadas

- [x] `apps/winx-panel/src/components/orb/particles.ts` — motor de física.
- [x] `apps/winx-panel/src/components/orb/JarWinXOrb.tsx` — componente.
- [x] `apps/winx-panel/src/hooks/useOrbState.ts` — suscripción.
- [x] `apps/winx-panel/src/Panel.tsx` — montaje + shortcut `Super+A`.
- [ ] Persistencia de posición en `~/.config/winx/orb.toml` — Fase 13.
- [ ] Animación de latido (`asking`) con CSS keyframes en canvas — Fase 13.
- [ ] Deprecar `intelligence/apps/jarwinx/avatar/` una vez estabilizado el orb — Fase 13.

## Verificación

- `bun test tests/` del panel: 52/52 ✅
- `bun run typecheck` del panel: limpio ✅
- QA visual: orb visible en `out/uxqa/orb-*.png` tras `make uxqa-capture`.

## Referencias

- ADR-0029 — winx-panel React+MUI sobre WPE + layer-shell.
- ADR-0040 — AI hardware autoselection.
- `intelligence/apps/jarwinx/avatar/` — implementación original de referencia.
- [ROADMAP.md](../ROADMAP.md) (experiencia post-v1.0) — JarWinX Shell dockable.
