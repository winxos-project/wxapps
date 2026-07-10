# WinX Containers (`winx-containers`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: Podman Desktop (Electron) · **Conserva**: runtime **podman**
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md)

GUI nativa de contenedores sobre la API/CLI de podman (patrón P1/P2: sin Electron).
No reimplementa el runtime; lo orquesta.

## Integración AKI (MCP-first)
Provee `container.list` / `container.run` / `container.stop` / `image.list`.
Consume `process.spawn` y `net.connections`.

## Tarea a realizar
- [x] Sidecar Rust sobre la API/CLI de podman (sin daemon root).
- [ ] Tools AKI `container.*` / `image.*`. *(`container.list`/`start`/`stop` implementados; falta `image.*`.)*
- [ ] UI `.wxapp`: contenedores, imágenes, volúmenes, logs, terminal del contenedor. *(Implementada la lista de contenedores + Start/Stop; faltan imágenes, volúmenes, logs y terminal.)*

## Estructura
- `src/App.tsx` — UI `.wxapp` (`ToolListApp`): contenedores con imagen/estado + acciones Start/Stop.
- `src/main.tsx` — entry point.
- `src/containers.ts` — lógica pura (`summarize` de contenedores).
- `src/sidecar.ts` — cliente `container.*` (`list`/`start`/`stop`) con fallback demo.
- `sidecar/` — sidecar Rust (JSON-RPC stdin/stdout) que envuelve `podman`; sirve `container.list` (ps -a)/`container.start`/`container.stop`.
- `tests/app.test.ts`, `tests/containers.test.ts` — tests Vitest.
- `wxapp.toml` · `icons/`.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [NATIVIZACION §3.2](../../../docs/NATIVIZACION.md)
