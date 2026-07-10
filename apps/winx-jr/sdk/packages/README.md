# SDK packages

Paquetes TypeScript reutilizables que las apps Tier 2 importan vía
`bun install` (workspace) o publicación interna en el repo de paquetes
WinX.

| Paquete         | Descripción                                            |
| --------------- | ------------------------------------------------------ |
| `@winx/desktop` | Puente JSON-RPC al host `winx-jr` (window, fs, tray…)  |
| `@winx/theme`   | Tema MUI compartido + tokens (ADR-0024)                |
| `@winx/shell`   | Shell de app: WinxApp/AppShell/TitleBar, i18n, paleta de comandos (ADR-0032) |

## Workspace (futuro)

Cuando todas las apps consuman estos paquetes, se moverá a un monorepo
bun workspaces:

```json
{ "workspaces": ["apps/*", "apps/winx-jr/sdk/packages/*"] }
```
