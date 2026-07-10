# Changelog — WinX SDK

Todas las versiones notables del SDK. Sigue [Semantic Versioning](https://semver.org/).

## [0.1.0-scaffold] — 2026-05-26

### Añadido
- Scaffolding inicial de `SDK/` como punto de entrada centralizado.
- Documentación operativa en `SDK/docs/` (8 guías cortas) con referencias a docs canónicos.
- Plantillas: `desktop-app`, `applet`, `mcp-tool`, `ai-assistant-app`.
- Ejemplos: `hello-world`, `notes`, `ai-summarizer`.
- Stubs TypeScript de paquetes `@winx/desktop`, `@winx/aki`, `@winx/registry`, `@winx/ui`, `@winx/icons`, `@winx/speech`, `@winx/web-bridge`.
- Meta-paquete `winx-af` que re-exporta los `@winx/*`.
- Tipo `MCPToolsCatalog` con las 42 tools del catálogo (40 v1.0 + `clipboard.*`, ADR-0054) — fuente de verdad para autocompletado y agentes IA.
- `AGENTS.md` con reglas estrictas para agentes IA generando `.wxapp`.

### Notas
- Esta versión es **scaffolding**: los paquetes son esqueletos con tipos públicos completos pero implementaciones stub. La ejecución real requiere `winx-jr` instalado y broker AKI activo.
- Cuando exista el directorio `apps/` del monorepo de aplicaciones (post v0.3), `SDK/` se moverá a `apps/sdk/` vía `git mv` preservando historia.
