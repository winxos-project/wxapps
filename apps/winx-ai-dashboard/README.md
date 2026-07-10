# WinX AI Dashboard (`winx-ai-dashboard`)

> **Estado**: ✅ implementado · **Tier**: 2
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr) sobre `@winxos/ui` + `@winxos/applet-kit`
> **Propuesta**: catálogo §6 (innovación) · **ADR**: [ADR-0015](../../../docs/decisions/ADR-0015-npu-gpu-inference-backends.md) + [ADR-0040](../../../docs/decisions/ADR-0040-ai-model-autoselection-by-hardware.md)

Panel del catálogo de modelos de **`winx-models`** (llama.cpp local, shim de API
Ollama en `:11434`). Lista los modelos del catálogo — nombre, nº de parámetros,
tamaño, licencia y estado (en disco vs. descargable) — y permite **descargar** los
que aún no están horneados (`winx-models pull`). Por defecto muestra el catálogo
curado de WinX: `qwen2.5:0.5b` (modelo por defecto, horneado en la ISO),
`qwen2.5:1.5b` y `smollm2:360m` (Apache-2.0, descargables). Sin backend, cae a un
**modo demo** que refleja ese mismo catálogo.

## Integración (bridge `ai.*`)
Consume el sidecar `ai.*` (`@winxos/sidecar`, ver [`src/sidecar.ts`](src/sidecar.ts)):

| tool          | resultado                                             |
| ------------- | ----------------------------------------------------- |
| `ai.list`     | `Model[]` — catálogo winx-models (id, params, tamaño, licencia, `loaded`, `downloadable`) |
| `ai.pull`     | `{ started, id }` — inicia la descarga de un modelo   |
| `ai.hardware` | `{ gpu, vram, npu }` — perfil de HW de inferencia      |

> No usa Ollama directamente ni expone métricas de tokens/s/NPU en la UI actual:
> es un lector del catálogo `winx-models` vía el bridge `ai.*`.

## Hecho

- [x] Listado de modelos del catálogo winx-models (`ai.list`) con estado en disco/descargable.
- [x] Acción **Descargar** para modelos no horneados (`ai.pull`).
- [x] Resumen de estado (`summarize`): nº de modelos, cargados y backend conectado vs. modo demo.
- [x] Modo demo (fallback sin bridge) reflejando el catálogo curado.

## Estructura real

`wxapp.toml` · `manifest.toml` · `package.json` · `vite.config.ts` · `index.html` ·
`src/main.tsx` (entry, `WinxApp`) · `src/App.tsx` (`ToolListApp`) ·
`src/ai.ts` (`summarize`) · `src/sidecar.ts` (cliente `ai.*` + catálogo demo) ·
`tests/` (`ai.test.ts`, `app.test.ts`) · `icons/`.

## Referencias
[ADR-0015](../../../docs/decisions/ADR-0015-npu-gpu-inference-backends.md) · [ADR-0040](../../../docs/decisions/ADR-0040-ai-model-autoselection-by-hardware.md) · [NATIVIZACION.md](../../../docs/NATIVIZACION.md)
