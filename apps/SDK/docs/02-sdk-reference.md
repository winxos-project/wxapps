# 02 — SDK Reference (índice)

> Tabla maestra de las APIs `@winx/*`. La referencia exhaustiva con ejemplos vive en [docs/manuals/developer/wxapp_Developer_Guide.md §5](../../docs/manuals/developer/wxapp_Developer_Guide.md). Los tipos exactos están en cada `packages/@winx/*/src/index.ts`.

---

## Mapa de paquetes

| Paquete | Propósito | Disponibilidad | Stub en SDK | Doc canónico |
| --- | --- | --- | --- | --- |
| `@winx/desktop` | Window, Menu, Tray, Dialog, Clipboard, Shell | nativo | [packages/@winx/desktop](../packages/@winx/desktop/) | Guide §5.1 |
| `@winx/aki` | Cliente MCP (42 tools) + `useAKI()` hook | nativo + web | [packages/@winx/aki](../packages/@winx/aki/) | Guide §5.2 |
| `@winx/registry` | NT Registry tipado (HKCU/HKLM) | nativo + web | [packages/@winx/registry](../packages/@winx/registry/) | Guide §5.3 |
| `@winx/ui` | `WinXThemeProvider`, `TitleBar`, `Acrylic`, `FluentCard`, `NavigationView`… | nativo + web | [packages/@winx/ui](../packages/@winx/ui/) | Guide §5.4 |
| `@winx/icons` | `<FaIcon name="..." />` + catálogo Font Awesome 7 | nativo + web | [packages/@winx/icons](../packages/@winx/icons/) | [04-icons.md](04-icons.md) |
| `@winx/speech` | STT (Whisper) + TTS (Piper) — requiere Tier 3 | nativo + web | [packages/@winx/speech](../packages/@winx/speech/) | Guide §5.5 |
| `@winx/web-bridge` | postMessage + WebSocket para JarWinX Server | nativo (no-op) + web | [packages/@winx/web-bridge](../packages/@winx/web-bridge/) | Guide §5.6 |
| `winx-af` | Meta-paquete: re-exporta todos los anteriores | — | [packages/winx-af](../packages/winx-af/) | Guide §12.3 |

---

## Las 42 tools MCP (v1.0 + clipboard)

Categorías expuestas por el broker AKI. **Fuente de verdad** del shape exacto: [packages/@winx/aki/src/tools.d.ts](../packages/@winx/aki/src/tools.d.ts).

| Scope | Tools | Tier mínimo |
| --- | --- | --- |
| `fs.*` | `read_file`, `write_file`, `list_dir`, `delete`, `copy`, `move`, `stat`, `search`, `watch` | 1 |
| `process.*` | `list`, `kill`, `exec`, `get_info`, `get_current_user` | 1 |
| `registry.*` | `get_value`, `set_value`, `delete_value`, `list_keys`, `list_values` | 1 |
| `notifications.*` | `send`, `dismiss`, `list` | 2 |
| `clipboard.*` | `read`, `write` (obligatorio Tier 2, ver ADR-0054) | 2 |
| `services.*` | `list`, `start`, `stop`, `restart`, `get_status` | 1 |
| `packages.*` | `install`, `remove`, `list_installed`, `search`, `update` | 1 |
| `display.*` | `list_monitors`, `set_resolution`, `set_brightness`, `take_screenshot` | 2 |
| `audio.*` | `list_devices`, `set_volume`, `get_volume`, `play_file` | 1 |
| `power.*` | `suspend`, `hibernate`, `shutdown`, `reboot`, `get_profile` | 1 |
| `ai.*` | `chat`, `list_models`, `load_model`, `unload_model` | 3 |
| `speech.*` | `transcribe`, `synthesize`, `list_voices` | 3 |
| `shell.*` | `run_query`, `get_context` | 3 |
| `net.*` | `http_get`, `http_post` (URL en whitelist firewall) | 1 |

> Si tu app usa `ai.*`, `speech.*` o `shell.*`, declara `tier_required = 3` en `manifest.winx.toml` y comprueba en runtime con `aki.isToolAvailable("ai.chat")` por si el equipo destino no tiene JarWinX Shell instalado.

---

## Convención de hooks React

Todos los paquetes que exponen estado o conexiones largas ofrecen un hook React:

```ts
import { useAKI } from "@winx/aki";
import { useWinXTheme } from "@winx/ui";
import { useSpeech } from "@winx/speech";
import { useRegistry } from "@winx/registry";
```

Los hooks gestionan el ciclo de vida (conectar/desconectar, suscripciones) automáticamente.

---

## Tipado estricto

Todos los paquetes están compilados con `"strict": true`. Esto significa:

- `aki.call("fs.read_file", { path: "..." })` devuelve `Promise<string>` exactamente.
- `aki.call("X.Y_inexistente", ...)` da error de compilación TypeScript.
- Los hooks devuelven uniones discriminadas (`{ status: "loading" | "ready" | "error", ... }`).

Esto permite que un agente IA escriba código correcto sin inventar APIs (ver [AGENTS.md](../AGENTS.md)).
