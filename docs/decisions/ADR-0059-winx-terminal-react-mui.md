# ADR-0059: `winx-terminal` — Terminal oficial en React + MUI + xterm.js (retira el fork de `foot`)

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: 2 (Desktop)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-11
- **Supersede / Consolida**: la excepción "terminal = fork de `foot` (C)" de [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md)
- **Documentos relacionados**: [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0033](ADR-0033-glass-design-system.md), [ADR-0035](ADR-0035-bun-as-winx-jr-runtime.md), [ADR-0060](ADR-0060-aki-process-write-resize.md)

---

## Contexto

[ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md) fijó React 18 + MUI v6 como toolkit oficial de Tier 2, con una única excepción: el terminal sería un fork de `foot` (C, Wayland-native, `jarwinx-console/`), por rendimiento y madurez del emulador VT.

Desde entonces el ecosistema interno cambió: xterm.js v5 con renderer Canvas ofrece emulación xterm-256color completa con rendimiento suficiente, `@winxos/ui` (Glass Design System, ADR-0033) cubre la integración visual, y mantener un fork C separado duplicaba theming, configuración y empaquetado frente al resto del escritorio.

`apps/SDK/wxapps/winx-terminal/` implementa un terminal completo en React+MUI: multi-shell (bash, PowerShell, git bash), pestañas, split-pane, búsqueda en scrollback, perfiles, persistencia de sesiones y panel JarWinX, funcionando como `.wxapp` nativa y como app web vía JarWinX Server.

## Decisión

1. **`winx-terminal` (React 18 + MUI v6 + xterm.js v5 sobre `winx-jr`) es el terminal oficial de WinX OS.**
2. La excepción de terminal de ADR-0028 queda **retirada**: Tier 2 es 100% React+MUI sin excepciones.
3. `jarwinx-console/` (fork de `foot`) queda **descartado** y se retira del roadmap; su entrada en `apps/README.md` se elimina.
4. La interactividad PTY se realiza vía tools AKI `process.spawn/write/resize/kill/list` — la ampliación del catálogo se aprueba en [ADR-0060](ADR-0060-aki-process-write-resize.md).
5. El terminal pertenece a la ISO base (perfil desktop) como applet esencial de desarrollador.

## Consecuencias

**Positivas**: un único stack UI en Tier 2; theming Glass y perfiles unificados; modo dual nativo/web sin esfuerzo extra; menos superficie C que auditar.

**Negativas / a gestionar**: rendimiento inferior a un emulador nativo en cargas extremas (mitigado con renderer Canvas y `addon-fit`); dependencia del WebView para una herramienta básica del sistema — si el compositor/WebView cae, no hay terminal GUI de rescate (mitigación: `winx-rescue` conserva TTY + shell estándar, ver ADR-0021).

## Verificación

- `bun test` verde en `apps/SDK/wxapps/winx-terminal/` (suites SearchBar, SplitPane, useProfiles, useShellDetection).
- Apertura de bash + pwsh + git bash simultáneos con resize correcto en VBox (test manual rc5+).
- Tema claro/oscuro sincronizado con el SO.

## Referencias

- [ADR-0028: Tier 2 UI toolkit](ADR-0028-tier2-ui-toolkit-react-mui.md)
- [ADR-0060: tools AKI `process.write`/`process.resize`](ADR-0060-aki-process-write-resize.md)
- [xterm.js](https://github.com/xtermjs/xterm.js) (MIT)
