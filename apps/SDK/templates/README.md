# SDK/templates/ — Plantillas oficiales

Plantillas listas para `cp -r` o consumir vía `bun create winx-app <nombre> --template <plantilla>`.

| Plantilla | Para qué | Tier requerido |
| --- | --- | --- |
| [desktop-app](desktop-app/) | App de escritorio React+MUI estándar | 2 |
| [applet](applet/) | Módulo plugin para WinX Settings | 2 |
| [mcp-tool](mcp-tool/) | App headless que expone tools MCP al sistema | 1 |
| [ai-assistant-app](ai-assistant-app/) | App con `ai.chat` streaming + voz | 3 |

## Uso

```bash
# Opción A — copia directa
cp -r SDK/templates/desktop-app /tmp/mi-app
cd /tmp/mi-app && bun install && bun run dev

# Opción B — vía scaffolder (cuando esté disponible)
bun create winx-app mi-app --template desktop-app
```

Después de copiar:

1. Edita `package.json`: `"name": "@winxapps/<tu-app>"`.
2. Edita `manifest.winx.toml`: `id`, `name`, `description`, `author`.
3. Reemplaza `assets/icon.png` con el tuyo (mínimo 256×256).
4. `bun install && bun run dev`.

## Reglas para añadir nuevas plantillas

1. Toda plantilla **DEBE** compilar limpio con `bun run typecheck` y `bun test` recién copiada.
2. Toda plantilla **DEBE** incluir `manifest.winx.toml` con ambos targets (`winx-x86_64` y `winx-aarch64`).
3. Toda plantilla **DEBE** declarar entitlements mínimos (principio de mínimo privilegio).
4. Toda plantilla **DEBE** tener un `README.md` propio explicando para qué sirve.
5. Cero dependencias prohibidas (ver [../AGENTS.md §4](../AGENTS.md)).
