# ADR-0026: Compositor Tier 2 — wlroots greenfield (winxos-compositor)

- **Estado**: aceptado
- **Tier afectado**: 2
- **Autores**: @core-team
- **Fecha**: 2026-05-21

## Contexto

Fase 7 introduce el Tier 2 (Desktop). El primer componente crítico es el
compositor: superficie sobre la que se construye Explorer, Settings, Terminal,
applets y la capa Win32 (user32 → IPC compositor, ver
[ipc.h](../../subsystems/user32/winx-nt/ipc.h)).

Restricciones duras:

- **Wayland-only** (sin X11/XWayland en boot path; XWayland llegará como
  servicio opcional Tier 3 para apps legacy).
- **Multi-arch**: x86-64 y aarch64 desde día uno.
- **Cero telemetría** (ADR-0003); cualquier upstream con phone-home o
  crash-reporting remoto se descarta.
- **IPC propio**: la frontera con WinX-NT (csrss/user32) usa puertos
  compositor-session específicos de WinX. Un fork ajeno tendría que ser
  reescrito en esa frontera de todos modos.
- **GPU moderna**: el desktop debe explotar render Vulkan/EGL nativo,
  animaciones GPU, scaling fraccional, HDR, compositor-side blur/shadows
  y damage tracking eficiente. Esa es la "línea gráfica WinX".

## Decisión

WinX construye su compositor propio, **`winxos-compositor`**, **greenfield
sobre wlroots 0.18+**. No se forkea Hyprland, KWin ni Wayfire.

> **Nota de implementación (2026-06-24).** El compositor está escrito en **C** (no C++) y enlaza
> contra **wlroots 0.20.x + SceneFX 0.5** (el glass layer); existe un fallback `winxos-compositor-soft`
> sobre pixman y, por debajo, Weston como red de seguridad de bringup
> ([ADR-0073](ADR-0073-software-render-gpu-fallback.md)). `repos/wlroots` (0.21.0-dev) es el prefix
> de build en evolución, no la serie con la que enlaza el binario actual.

`wlroots` se consume **como librería upstream sin parches**, sincronizada
según [ADR-0005](ADR-0005-upstream-sync-policy.md). Todo el código WinX vive
en `subsystems/winxos-compositor/` bajo MIT.

Pipeline gráfico:

- Renderer **Vulkan** (`wlr_vk_renderer`) por defecto; fallback GLES2.
- Backend DRM/KMS (TTY directo, sin X11).
- Animaciones, blur, shadows y transiciones implementados como módulos
  WinX en `src/effects/` (no como plugins de un fork ajeno).
- Integración GPU para apps Win32: DXVK + VKD3D-Proton (ya clonados,
  Fase 7) sobre el mismo loader Vulkan.

## Alternativas consideradas

### Alternativa A — Fork de Hyprland
- Pros: animaciones GPU listas, estética moderna, comunidad activa.
- Contras: C++ con plugins propios, cultura upstream agresiva, easter-eggs
  y branding pegado a todo el código, paradigma tiling no encaja con UX
  WinX (stacking + taskbar).
- Descartada porque: la deuda de rebrand + purga + refactor de UX excede
  el coste de construir greenfield sobre wlroots, que es la misma base
  que usa Hyprland.

### Alternativa B — Fork de KWin-Wayland
- Pros: UX desktop tradicional, gestión de ventanas madura, i18n sólido.
- Contras: arrastra el ecosistema Plasma (KIO, KConfig, KCoreAddons…),
  toolchain Qt6 pesado en boot path Tier 2, mucha lógica X11 residual.
- Descartada porque: el desktop WinX no usa Plasma; pagar Plasma+KF6
  para tener compositor es invertido.

### Alternativa C — Fork de Wayfire
- Pros: compositor C++ limpio con stacking, tamaño medio, plugins ordenados.
- Contras: comunidad pequeña, soporte ARM irregular, IPC heredado que
  habría que reescribir igualmente para WinX-NT.
- Descartada porque: el delta entre forkear Wayfire y partir de wlroots
  directo es menor de lo que aporta mantener su plugin API.

### Alternativa D — Mir (Canonical)
- Pros: stack maduro, API estable.
- Contras: gobernanza Canonical, CLA, telemetría apport-friendly.
- Descartada porque: CLA + cultura privacy no encajan con ADR-0004/ADR-0003.

## Consecuencias

### Positivas

- Control total sobre IPC, semántica de ventanas y línea gráfica WinX.
- Sincronización limpia con wlroots upstream (solo consumo, sin parches).
- Sin telemetría heredada, sin easter-eggs, sin branding ajeno.
- Misma base Vulkan que DXVK/VKD3D-Proton para apps Win32 nativas.
- Roadmap GPU (HDR, fraccional, blur, shadows) propio, no condicionado
  por decisiones de un fork upstream.

### Negativas / riesgos

- Más código a escribir y mantener que un fork. Mitigación: scope mínimo
  v1.0 (stacking + taskbar + animaciones básicas + Vulkan); features
  avanzadas (HDR, compositor-side blur) llegan en v1.1+.
- Riesgo de divergencia con wlroots si éste rompe API. Mitigación:
  política de sync ADR-0005, CI semanal contra `wlroots/main`.
- Equipo debe dominar wlroots + Vulkan. Mitigación: módulos pequeños,
  tests headless con `wlr_headless_backend`.

### Acciones derivadas

- [x] Clonar wlroots, DXVK, VKD3D-Proton en `repos/` (Fase 7 fetch).
- [ ] Scaffolding `subsystems/winxos-compositor/` (meson + skeleton).
- [ ] Contrato IPC `compositor-session` con csrss/user32.
- [ ] Test harness headless multi-arch (x86_64 + aarch64).
- [ ] ADR-0027 — pipeline de animaciones / motion-system WinX.

## Verificación

- Build pasa para `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu`.
- Test headless arranca compositor + cliente Wayland trivial sin GPU real.
- Auditoría tcpdump: cero egress.
- `wlroots` se compila desde `repos/wlroots/` pinned commit (no system-wide).

## Referencias

- Docs: [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md),
  [10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md)
- ADRs: [ADR-0001](ADR-0001-four-tier-separation.md),
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md),
  [ADR-0005](ADR-0005-upstream-sync-policy.md),
  [ADR-0020](ADR-0020-win32-dlls-fork-strategy.md)
- Upstream: <https://gitlab.freedesktop.org/wlroots/wlroots>
