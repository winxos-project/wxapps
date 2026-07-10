# @winx/desktop

> SDK puente para apps Tier 2 (React + MUI sobre `winx-jr` + WPE WebKit).
> Expone las APIs del compositor, del subsistema NT y de servicios Tier 1
> como módulos TypeScript ergonómicos.

Ver [ADR-0032](../../../../../docs/decisions/ADR-0032-tier2-ui-toolkit-react-mui.md).

## Módulos

| Módulo                    | Función                                                 |
| ------------------------- | ------------------------------------------------------- |
| `@winx/desktop/window`    | crear/cerrar/foco de ventanas xdg-shell                 |
| `@winx/desktop/layer-shell` | superficies wlr-layer-shell (panel, launcher, applets)|
| `@winx/desktop/tray`      | StatusNotifierItem (org.kde.SNI)                         |
| `@winx/desktop/clipboard` | wl_data_device / portal                                  |
| `@winx/desktop/notifications` | org.freedesktop.Notifications                       |
| `@winx/desktop/shortcuts` | atajos globales via portal/compositor                   |
| `@winx/desktop/fs`        | FS POSIX + mapper NT virtual (libwinxnt)                 |
| `@winx/desktop/pkg`       | consultar/instalar `.wxpkg` via `winxos-pkg`              |
| `@winx/desktop/ntreg`     | read-only HKLM/HKCU                                     |
| `@winx/desktop/aki`       | MCP broker (tools/resources/prompts)                    |

## Transporte

El runtime `winx-jr` inyecta `globalThis.__winxBridge` (JSON-RPC sobre
`std::function`) que el SDK envuelve. En navegador puro (tests Vitest /
Storybook) el SDK usa un *mock backend* (`src/_mock.ts`).

## Permisos

Cada llamada se valida contra el `[permissions]` del `manifest.toml` de la
app. Una llamada no permitida lanza `PermissionDeniedError`.

## Build

```bash
bun install
bun run typecheck
bun run lint
bun run build
bun run test
```
