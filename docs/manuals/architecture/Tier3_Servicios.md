# Tier 3 — Servicios

> **Referencia completa**: [docs/03_Desktop_y_Servicios.md](../../03_Desktop_y_Servicios.md) (sección Tier 3)
> **ADRs**: [ADR-0035](../../decisions/ADR-0035-bun-as-winx-jr-runtime.md) · [ADR-0034](../../decisions/ADR-0034-jarwinx-meet.md) · [ADR-0007](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md) · [ADR-0038](../../decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md) · [ADR-0036](../../decisions/ADR-0036-jarwinx-flow-nocode-engine.md) · [ADR-0037](../../decisions/ADR-0037-jarwinx-server-remote-browser-access.md)
> **Código fuente**: `apps/services/`

Los servicios Tier 3 son **daemons opcionales**. Ninguno bloquea el arranque ni el escritorio. Se activan desde WinX Settings → Servicios o mediante `winxos-pkg install`.

---

## 1. JarWinX Shell — Asistente IA

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-shell` |
| Base | fork **opencode** (MIT) |
| Backend LLM | winx-models (runtime local llama.cpp + shim API compat Ollama en `127.0.0.1:11434`) · ver §10 |
| Modelos default | Qwen2.5 0.5B (light) · Qwen2.5 1.5B (large/drafting) · SmolLM2-360M — baked-in en la ISO |
| UI | terminal-mode + panel en winx-terminal |
| Conexión | `/run/winx/aki.sock` (MCP) |
| Voz | opcional, requiere `winx-speech` |

JarWinX Shell es un **agente ReAct** que ejecuta acciones reales en el sistema operativo vía el AKI, no solo un chatbot. El LLM razona, invoca tools, observa resultados y continúa.

```bash
jarwinx ask "cuánta RAM libre tengo"
jarwinx do "instala Firefox y configúralo"
jarwinx code --file App.tsx "añade dark mode"
jarwinx chat
```

> Manual de uso: [../apps/jarwinx-shell.md](../apps/jarwinx-shell.md)

---

## 2. WinX Speech — Voz local

| Aspecto | Valor |
| --- | --- |
| Binario | `winx-speech` |
| STT | whisper.cpp (MIT) — modelos tiny/base/small/medium |
| TTS | Piper (MIT) — voces neuronales `es_ES-davefx-*`, `en_US-*` |
| Wake word | "Hola JarWinX" (es) / "Hey JarWinX" (en) — v1.2, ADR-0012 |
| Socket | `/run/winx/jarwinx.sock` |
| AKI tools expuestas | `speech.tts`, `speech.stt`, `speech.list_voices` |

**Estado v1.0**: STT y TTS on-demand funcionales. Wake word en v1.2.

---

## 3. WinX-JR — JavaScript/TypeScript Runtime

| Aspecto | Valor |
| --- | --- |
| Binario | `winx-jr` |
| Base | fork **Bun** (MIT) · ADR-0006 |
| Motor JS | JavaScriptCore (WebKit, LGPL 2.1 — enlazado dinámicamente) |
| Targets | `winx-x86_64`, `winx-aarch64`, `browser` (JarWinX Server) |
| Formato output | `.wxapp` single-file (nativo) o bundle estático (web) |

```bash
winx-jr build --target winx-x86_64
winx-jr build --target winx-aarch64
winx-jr build --target browser
winx-jr run ./mi-app.wxapp
winx-jr dev   # hot-reload
```

> Guía de desarrollo: [../developer/wxapp_Developer_Guide.md](../developer/wxapp_Developer_Guide.md)

---

## 4. JarWinX Server — Acceso remoto por navegador

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-serverd` |
| Stack | Axum 0.8 + tokio-rustls (Rust) · ADR-0018 |
| Puerto | 8899 (TLS obligatorio) |
| Autenticación | PAM local + JWT Ed25519 |
| Apps servidas | `.wxapp` compiladas con `--target browser` |
| AKI bridge | WebSocket `/api/aki` con whitelist adicional |

Deshabilitado por defecto. Diseñado para localhost/LAN únicamente.

> Manual de uso y configuración: [../apps/jarwinx-server.md](../apps/jarwinx-server.md)

---

## 5. JarWinX Meet — Videoconferencia IA local

| Aspecto | Valor |
| --- | --- |
| Binario | `jarwinx-meetd` (daemon) + UI `.wxapp` |
| Función | Videoconferencia local + transcripción IA + RAG de documentos |
| Integración | AKI tools (`speech.stt` + `ai.chat` + `fs.search`) · ADR-0010 |

Transcribe la reunión en tiempo real con whisper.cpp, hace RAG en documentos locales y ofrece sugerencias contextuales. Todo 100% local, sin servidores externos.

> Manual de uso: [../apps/jarwinx-meet.md](../apps/jarwinx-meet.md)

---

## 6. JarWinX Mesh — Federación P2P (v1.3)

Federación inter-equipo del AKI. Permite que el JarWinX Shell de un equipo WinX invoque tools del AKI de otro equipo en la misma red local (ADR-0026).

- Descubrimiento: mDNS/DNS-SD (`_jarwinx-mesh._tcp`).
- Transporte: Noise Protocol (NNpsk2) sobre TCP, sin servidor central.
- Permisos: mTLS + audit log en ambos extremos.
- Deshabilitado por defecto. Requiere configuración explícita por peer.

---

## 7. WinX Firewall GUI

Interfaz (React+MUI sobre winx-jr) para gestionar las reglas nftables del firewall deny-all. Integra con AKI tools `net.firewall.*`.

---

## 8. WinX Store (cliente GUI)

Cliente GUI (React+MUI sobre winx-jr) para el WinX Store. Búsqueda, instalación y actualización de `.wxpkg` sin terminal. La CLI `winxos-pkg` es Tier 1; esta GUI es Tier 3.

---

## 9. JarWinX Flow (v1.x)

Motor no-code de automatización de tareas. Orquesta tools MCP en flujos visuales (ADR-0017). Planificado post-v1.0.

---

## 10. winx-models — Runtime LLM local

| Aspecto | Valor |
| --- | --- |
| Binarios | `winx-llama-server` (servidor estático llama.cpp, loopback `:11435`, API OpenAI) + `winx-models-serve` (shim Python) |
| API expuesta | **Compatible con Ollama** en `http://127.0.0.1:11434` (`/api/tags`, `/api/chat` stream y no-stream) — el `OllamaClient` de JarWinX Shell funciona sin cambios |
| Catálogo | `apps/winx-models/catalog.json`: Qwen2.5 0.5B (~469 MB) · Qwen2.5 1.5B (~1066 MB, default drafting) · SmolLM2-360M — todos Apache-2.0 (Llama excluido por no-OSI) |
| CLI | `winx-models list` (+`--json`) · `pull <id>` (descarga + sha256) · `path <id>` · `default` (RAM-consciente, lee `/proc/meminfo`) |
| Servicio | `winx-models.service` (systemd, opt-in): `IPAddressDeny=any` + loopback |
| Build servidor | `apps/winx-models/build-server.sh` (cmake estático → binario ~12 MB self-contained) |
| Bridge AKI | `ai.*` (`list`, `pull`, `hardware`) consumido por el dashboard IA (`apps/winx-ai-dashboard`) |

Los modelos vienen **horneados en la ISO** (baked-in): se copian a `/var/lib/winx/models` al instalar, sin descarga. Cada entrada del catálogo fija `sha256`, `size_mb`, `min_ram_gb` y `baked`.

> Referencia canónica de desarrollo (catálogo, cómo añadir un modelo, bridge `ai.*`): [../developer/wxapp_Developer_Guide.md §9.4](../developer/wxapp_Developer_Guide.md).

---

## 11. Estado v1.0

| Componente | Estado | Qué falta |
| --- | --- | --- |
| `jarwinx-shell` | 🟡 Arquitectura definida | Fork opencode, bindings WinX-NT, ReAct loop |
| `winx-models` | 🟡 Runtime + catálogo definidos | Empaquetar `winx-llama-server` + shim, horneado en ISO, service opt-in |
| `winx-speech` | ❌ No iniciado | Fork whisper.cpp + Piper, socket IPC |
| Wake word "Hola JarWinX" | ❌ No iniciado | v1.2 (ADR-0012) |
| `winx-jr` | 🟡 Arquitectura definida | Fork Bun, targets WinX |
| `jarwinx-serverd` | 🟡 Arquitectura definida | Axum, auth PAM, AKI WebSocket bridge |
| `jarwinx-meetd` | 🟡 ADR-0010 aceptado | Implementación completa |
| `jarwinx-mesh` | 🟡 ADR-0026 aceptado | v1.3 post-release |
| WinX Firewall GUI | ❌ No iniciado | React+MUI sobre winx-jr + integración nftables vía host nativo |
| WinX Store GUI | ❌ No iniciado | cliente React+MUI sobre winx-jr |
| JarWinX Flow | 🟡 ADR-0017 | v1.x post-release |
