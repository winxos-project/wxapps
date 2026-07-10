# winx-terminal — Guía de uso

> **Tier**: 2 (desktop esencial)
> **Binario / app**: `winx-terminal` (`.wxapp` React 18 + MUI v6 + xterm.js v5 sobre `winx-jr`)
> **ADR**: [ADR-0059](../../decisions/ADR-0059-winx-terminal-react-mui.md) (retira el fork de `foot`)
> **Última actualización**: 2026-06-24 (rc12)

---

## 1. ¿Qué es winx-terminal?

`winx-terminal` es el **emulador de terminal oficial de WinX OS**. Desde [ADR-0059](../../decisions/ADR-0059-winx-terminal-react-mui.md)
es una app `.wxapp` construida con **React 18 + MUI v6 + xterm.js v5** sobre `winx-jr`, integrada en el
Glass Design System ([ADR-0033](../../decisions/ADR-0033-glass-design-system.md)) como el resto del
escritorio. **Sustituye al antiguo `jarwinx-console`** (fork de `foot`, C), que queda retirado: xterm.js
ofrece emulación `xterm-256color` completa con rendimiento suficiente y unifica theming, configuración
y empaquetado con el resto de apps WinX.

> Nota de marca: el nombre canónico es `winx-terminal`. No es «Windows Terminal» ni un fork de él; el
> componente VT es xterm.js (MIT). Ver [ADR-0007 §A](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md)
> (enmienda de naming del terminal).

## 2. Características

- Emulación `xterm-256color`, true color, hipervínculos, ligaduras.
- Pestañas y paneles divididos; perfiles; búsqueda en el buffer.
- Interactividad PTY completa vía AKI: entrada (`process.write`) y reajuste de tamaño (`process.resize`)
  ([ADR-0060](../../decisions/ADR-0060-aki-process-write-resize.md)).
- Tema Glass (translúcido, blur), tipografías Nerd Font, integración con el panel y el dock.
- Shell por defecto: `winx-cmd` / shell POSIX según configuración del usuario.

## 3. Arquitectura

```
winx-terminal (.wxapp)
  ├── UI: React + MUI + xterm.js (render del terminal)
  ├── winx-jr: runtime Bun que ejecuta la app
  └── AKI / winx-akid: process.spawn/write/resize/kill (PTY del shell)
```

El terminal no habla directamente con el kernel: toda la gestión de procesos/PTY pasa por el broker
**`winx-akid`** (catálogo MCP v1.2, 43 tools) con permisos declarados en su `wxapp.toml`.

## 4. Uso

- Abrir: desde el dock, el lanzador (`winx-launcher`) o `Hola JarWinX, abre el terminal`.
- Atajos: nueva pestaña, dividir panel, copiar/pegar (integrado con el portapapeles del sistema,
  [ADR-0062](../../decisions/ADR-0062-system-clipboard-data-control.md)).

## 5. Configuración

- Preferencias por usuario en `~/.config/winx/winx-terminal/` (perfiles, fuente, tema, shell).

## 6. Privacidad

- Telemetría **cero**; sin red saliente. Permisos AKI: `process.spawn/write/resize/kill` (trust L1/L2).

## 7. Referencias

- [ADR-0059](../../decisions/ADR-0059-winx-terminal-react-mui.md) · [ADR-0060](../../decisions/ADR-0060-aki-process-write-resize.md) · [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md) · [tier2-desktop.md](../../specs/tier2-desktop.md).
