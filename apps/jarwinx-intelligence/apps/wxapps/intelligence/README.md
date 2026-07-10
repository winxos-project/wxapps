# Intelligence (.wxapp)

App WinX OS JR que implementa un agente IA autónomo con capacidad de
auto-extensión mediante generación dinámica de servidores MCP. Compatible con
ejecución nativa (WinX OS JR) y servida vía JarWinX Server desde cualquier
navegador moderno.

Documentación de arquitectura completa: ver [AGENTS.md](../../../AGENTS.md) y
[README raíz](../../../README.md).

## Ficheros clave

| Fichero                              | Propósito                                               |
| ------------------------------------ | ------------------------------------------------------- |
| [wxapp.toml](wxapp.toml)             | Manifest de la app: permisos, metadatos, modo web       |
| [manifest.toml](manifest.toml)       | Manifest del paquete `.wxpkg`                           |
| [package.json](package.json)         | Dependencias npm y scripts                              |
| [tsconfig.json](tsconfig.json)       | TypeScript strict ES2022                                |
| [biome.json](biome.json)             | Extiende `@winx/biome-config`                         |
| [vite.config.ts](vite.config.ts)     | Bundler para target web                                 |
| [index.html](index.html)             | Entry HTML del build web (con CSP y skip-link)          |
| [src/main.tsx](src/main.tsx)         | Entry nativo WinX OS JR (crea ventana + monta React)    |
| [src/main.web.tsx](src/main.web.tsx) | Entry web con `SessionGuard` y login                    |
| [src/App.tsx](src/App.tsx)           | Layout principal: `ChatView` + `ToolPanel` + `AgentLog` |
| [src/theme.ts](src/theme.ts)         | Tema MUI v6 sincronizado con tokens WinX                |
| [src/agent/](src/agent)              | Motor ReAct, LLM clients, MCP generator/registry, RAG   |
| [src/components/](src/components)    | Componentes React (chat, tools, login, log)             |
| [src/__tests__/](src/__tests__)      | Tests con `bun:test` (a11y, ReAct, MCP, RAG, feedback)  |
| [icons/](icons)                      | Iconos 16/32/48/256 px (PNG)                            |

## Build

```powershell
# Web (cualquier OS, con Node 18+ y npm)
npm install                           # desde la raíz
cd apps/wxapps/intelligence
npx vite build                        # genera dist/

# Nativo .wxapp (sólo WinX OS con WinX OS JR + bun)
bun install
bun run build:native                  # x86_64
bun run build:native:arm64            # aarch64
bun run build:all                     # nativo x2 + web

# Paquete .wxpkg (sólo WinX OS con winx-devkit-apps)
bun run package                       # winx-pkg build .
bun run package:verify                # winx-pkg verify *.wxpkg
```

## Desarrollo

```powershell
# Dev server web con HMR + mocks (sin red, sin WinX OS JR)
WINX_DEV_MOCK=1 npx vite              # http://localhost:5173

# Hot-reload nativo (sólo WinX OS JR)
WinX OS JR dev src/main.tsx
```

Variables de entorno: `WINX_DEV_MOCK`, `JARWINX_SERVER_URL`, `JARWINX_MODELS_URL`,
`JARWINX_MODEL_ID`. Ver el README raíz para detalles.

## Tests

```bash
bun test                              # 4 suites: a11y, react-loop, mcp, phase4
bun test --coverage
```

## Despliegue en JarWinX Server

```bash
# 1. Build web
bun run build:web

# 2. Copiar al directorio servido por JarWinX-serverd
sudo cp -r dist/ /var/lib/winx/jarwinx-server/apps/org.winx.intelligence/

# 3. Registrar en /etc/winx/jarwinx-server.toml:
#    [[apps.exposed]]
#    id      = "org.winx.intelligence"
#    name    = "Intelligence"
#    enabled = true

# 4. Recargar
jarwinx-server reload
```

Ver [AGENTS.md §8](../../../AGENTS.md#8-integración-con-jarwinx-server) para
detalles del flujo completo y restricciones del AKI Bridge.

## Permisos AKI declarados

Definidos en [wxapp.toml](wxapp.toml) bajo `[app.permissions]`:

- `fs.read`, `fs.write`, `fs.list` (sólo dentro de
  `~/Documents/intelligence/`)
- `notifications.send`
- `clipboard.read`, `clipboard.write`

**Sin red**, **sin micrófono/cámara**, **sin InterWinX** — principio de mínimo
privilegio (AGENTS.md §12.3).

---

*Licencia: MIT — © 2026 WinX Project Contributors*
