# applet — Plantilla de plugin para WinX Settings

Un **applet** es un módulo cargable por el `winxos-settings` (centro de control unificado del sistema). Aparece como una entrada en el panel lateral izquierdo y proporciona su propia UI dentro del frame de Settings.

## Estructura

Idéntica a `desktop-app` excepto:

- `manifest.winx.toml` declara `[applet]` en vez de `[app]`.
- `src/main.tsx` exporta un `SettingsModule` en vez de crear su propia ventana.
- Se empaqueta como `.wxpkg` con tipo `applet` y se instala en `~/.local/share/winx/settings-modules/`.

## Diferencias clave con `desktop-app`

| Aspecto | desktop-app | applet |
| --- | --- | --- |
| Crea ventana propia | Sí (`createWindow`) | No (renderiza dentro de Settings) |
| Tipo manifest | `[app]` | `[applet]` |
| Entrypoint | `main.tsx` con `createRoot(window.container)` | `main.tsx` exporta `SettingsModule` |
| Categorización | `category="..."` en `[store]` | `section="apariencia"\|"sistema"\|...` en `[applet]` |
| Install path | `~/.local/share/winx/apps/` | `~/.local/share/winx/settings-modules/` |

## Esqueleto de `manifest.winx.toml`

```toml
[applet]
id            = "com.tuempresa.mi-applet"
name          = "Mi Applet"
version       = "0.1.0"
description   = "Descripción del applet"
icon          = "assets/icon.png"
author        = "Tu Nombre"
license       = "MIT"
section       = "sistema"           # apariencia | sistema | red | privacidad | usuarios
order         = 100                 # orden dentro de la sección

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = ["registry.get_value", "registry.set_value"]
```

## Esqueleto de `src/main.tsx`

```tsx
import { SettingsModule } from "@winx/desktop/settings";
import App from "./App";

export default {
  id: "com.tuempresa.mi-applet",
  render: () => <App />,
  // Opcional: callbacks de ciclo de vida
  onActivate: () => {},
  onDeactivate: () => {},
} satisfies SettingsModule;
```

## Documentación canónica

[docs/03_Desktop_y_Servicios.md §4](../../../docs/03_Desktop_y_Servicios.md) (WinX Settings y SDK de applets).

---

> **TODO**: esta plantilla es un esqueleto documentado. Los archivos completos (`package.json`, `src/`, `tests/`) se generarán cuando el `SettingsModule` API se estabilice en `@winx/desktop` v0.2.
