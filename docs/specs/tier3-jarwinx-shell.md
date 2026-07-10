# Spec — Tier 3: JarWinX Shell (asistente IA)

> **Estado**: borrador v0.1 · **revisión de coherencia 2026-06-24 (rc12)** — ver banner ⬇
> **Tier**: 3
> **Owner**: maintainers JarWinX
> **Cobertura**: `jarwinx-shell` (asistente IA local con runtime **`winx-models`** —llama.cpp local + shim API Ollama :11434— + cliente MCP de `aki`).
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §3, [../decisions/ADR-0007-rebranding-winxos-jarwinx.md](../decisions/ADR-0007-rebranding-winxos-jarwinx.md).

---

> **⚠️ Estado real (2026-06-24, rc12) — divergencias con esta spec v0.1:**
> - El cliente agéntico real del producto es **`intelligence.wxapp`** (Phi4EsProvider, ReActLoop, 442 tests) conectado a `jarwinx-shell` por **ADR-0057**; ver [intelligence.wxapp spec](tier3-intelligence.md). No está cubierto por esta spec.
> - **Capa AIML local** (`jarwinx-aiml`) es la **1ª capa conversacional pre-LLM** (ReActLoop `tryAiml`): AIML local → AIML shell → LLM. No descrita aquí.
> - **Runtime real = `winx-models`** (no un fork de Ollama). Es un servidor estático llama.cpp (`winx-llama-server`, loopback `:11435`) + un shim Python que expone **API compatible Ollama en `http://127.0.0.1:11434`**. `jarwinx-shell` habla contra esa API. **No existe un paquete `jarwinx-ollama.wxpkg`** en el repo; la §4.1 (fork de Ollama) queda como diseño histórico superado por `winx-models`. CLI: `winx-models pull/list/default`. El catálogo **Qwen2.5 0.5B / 1.5B (Apache-2.0)** viene **baked-in en la ISO** (sin descarga).

## 1. Identidad

- Nombre canónico: `jarwinx-shell` (kebab) · `JarWinX Shell` (Pascal/UI) · `jarwinx_shell` (código).
- Lenguaje: TypeScript (UI React + MUI sobre `winx-jr` + WebView WPE) y Rust (host nativo opcional). Ver [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md).
- Base: propio.
- Licencia: MIT.
- Posición: daemon Tier 3 + UI overlay. **Opcional** — no bloquea boot.

## 2. Responsabilidades

- Asistente IA conversacional **100% local** (sin cloud).
- Wake-word "JarWinX" (ver ADR-0012) opcional, configurable, default OFF.
- Backend de inferencia: **`winx-models`** (servidor estático `llama.cpp` + shim con API compatible Ollama en `http://127.0.0.1:11434`), gestionado por JarWinX Shell.
- Cliente MCP del broker `aki` (Tier 0): consume tools kernel auditadas.
- Cliente del bus **InterWinX** (doc 08) para hablar con otras apps.
- **Sin** envío de prompts/respuestas a red.

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| `/run/jarwinx/shell.sock` (UNIX socket, JSON-RPC) | estable v1 |
| D-Bus `org.jarwinx.Shell` (UI control: show/hide overlay) | estable v1 |
| Cliente MCP contra `aki` (`/run/winx/aki.sock`) | depende AKI v1 |
| CLI `jarwinx-shell ask "<prompt>"` | estable v1 |
| Plugins de skills: `.so` en `/usr/winx/lib/jarwinx-shell/skills/` | spec v1 |

## 4. Dependencias

- Runtime:
  - `aki` (módulo kernel Tier 0).
  - `winx-models` (runtime de inferencia LLM Tier 3, ver §4.1) — servidor llama.cpp local + shim con API compatible Ollama. Dependencia **dura**: `jarwinx-shell` necesita un endpoint OpenAI/Ollama-compatible accesible en `http://127.0.0.1:11434`.
  - Modelos GGUF del catálogo `winx-models` (ver §4.2). En la ISO vienen **horneados** (Qwen2.5 0.5B/1.5B, sin descarga); modelos adicionales se obtienen con `winx-models pull`.
  - `winx-jr` (Tier 1/2) + WebView WPE/WebKit.
  - `winx-speech` opcional (wake-word + dictado).
- Build: `winx-devkit-userspace` + `bun` (winx-jr) + Rust + cargo crate `mcp-client`.
- Conflicts: ninguno.

### 4.1 `winx-models` — runtime de inferencia

> El diseño v0.1 de esta spec preveía **forkear Ollama** (`jarwinx-ollama.wxpkg`, "rename de
> `ollama serve`"). **No se construyó así.** El runtime real es **`winx-models`**: un servidor
> **llama.cpp estático** propio + un **shim** que expone la API compatible con Ollama. Se
> conservan los requisitos de seguridad de §4.1.1 (loopback-only, cero telemetría, registry
> local) porque `winx-models` los cumple por diseño. Referencia de desarrollo canónica:
> [../manuals/developer/wxapp_Developer_Guide.md](../manuals/developer/wxapp_Developer_Guide.md) §9.4.

| Aspecto | Valor |
| --- | --- |
| Nombre canónico | `winx-models` (kebab/CLI) · runtime LLM local |
| Origen | propio: servidor estático **llama.cpp** (MIT) `winx-llama-server` + shim Python `winx-models-serve`. Ver [../06_Fuentes_OSS.md](../06_Fuentes_OSS.md) |
| Tipo | daemon Tier 3 (opt-in, no bloquea boot) |
| Binarios | `winx-llama-server` (loopback `127.0.0.1:11435`, API OpenAI) + `winx-models-serve` (shim, `127.0.0.1:11434`, API Ollama) + CLI `winx-models` |
| Backend | `llama.cpp` (GGUF), build estático (`-DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DLLAMA_CURL=OFF -DLLAMA_BUILD_UI=OFF`), ~12 MB self-contained |
| Endpoint | **loopback TCP** `http://127.0.0.1:11434` — API compatible Ollama (`/api/tags`, `/api/chat` stream y no-stream). El `OllamaClient` de jarwinx habla contra ella sin cambios. |
| API | Ollama-compatible (`:11434`) traducida desde la API OpenAI del servidor llama.cpp (`:11435`) por el shim — contrato v1 frente a `jarwinx-shell`/`intelligence`/dashboard |
| Unit systemd | `winx-models.service` (system, **opt-in**) — `ExecStart=/usr/local/bin/winx-models-serve`, `IPAddressDeny=any` + allow loopback, `ReadWritePaths=/var/lib/winx/models`. |
| Catálogo | `apps/winx-models/catalog.json` (fuente de verdad): id, size_mb, min_ram_gb, sha256 pineado, `baked`. `model_dir=/var/lib/winx/models`. |
| CLI | `winx-models list [--json]` · `pull <id>` (descarga + verificación sha256) · `path <id>` · `default` (**RAM-consciente**: lee `/proc/meminfo`, elige el mayor modelo cuyo `min_ram_gb` quepa). |
| Multi-arch | x86_64 + aarch64. |
| Reproducible | sí (binarios). Los pesos horneados sí se copian a la ISO/disco (§4.2). |

#### 4.1.1 Requisitos de seguridad (heredados del diseño de fork y cumplidos por `winx-models`)

1. **Solo loopback por defecto**. El shim escucha en `127.0.0.1:11434` y el servidor en `127.0.0.1:11435`; `winx-models.service` fija `IPAddressDeny=any` + allow loopback. Sin puerto expuesto a red; `winx-firewall` mantiene deny-all egress (ADR-0003).
2. **Cero telemetría / auto-update**. No hay update-check ni registry remoto anónimo: `winx-models pull` descarga solo desde orígenes declarados y **verifica sha256**. Sin llamadas a `ollama.com`.
3. **Catálogo local**: la fuente de verdad es `catalog.json` en el repo/ISO; los modanelos por defecto vienen **baked-in** (§4.2).
4. **Sin red saliente no solicitada** — auditado en CI (deny-all egress).

#### 4.1.2 Activación

- El servicio `winx-models.service` es **opt-in** (Tier 3 no bloquea boot). WinX Settings → JarWinX / Servicios expone el toggle.
- Por defecto en la ISO `v1.0`: los binarios `winx-models` + `winx-llama-server` y los modelos horneados (§4.2) ya están staged; el servicio se activa cuando el usuario usa el asistente IA.

### 4.2 Modelos LLM (`jarwinx-models-*.wxpkg`)

> **Estado real (rc12+):** el runtime `winx-models` **hornea en la ISO** un catálogo pequeño
> **Apache-2.0 (OSI, sin descarga)**: **Qwen2.5 0.5B** (~469 MB) y **Qwen2.5 1.5B** (~1066 MB,
> default de drafting). La selección es **RAM-consciente** vía `winx-models default`. **Llama
> queda excluido** (licencia no OSI). El "phi4-mini-es" fue un objetivo aspiracional (REQUISITO-0)
> que **nunca se produjo** y **no** es el default real. La tabla siguiente describe el diseño
> `.wxpkg` histórico (pesos grandes descargables), superado para el set baked-in por `winx-models`.

**Catálogo real baked-in (`catalog.json`)** — todos Apache-2.0 (OSI), horneados en la ISO y copiados a disco al instalar (sin descarga inicial):

| id (catálogo) | Modelo | Tamaño | RAM mín. | Uso | Estado v1.0 |
| --- | --- | --- | --- | --- | --- |
| `qwen2.5:1.5b` | Qwen2.5 1.5B Instruct Q4 | ~1066 MB | 4 GB | Chat + drafting (**default**) | ✅ baked |
| `qwen2.5:0.5b` | Qwen2.5 0.5B Instruct Q4 | ~469 MB | 2 GB | Fallback equipos modestos | ✅ baked |
| `smollm2:360m` | SmolLM2 360M | ~270 MB | 1 GB | Ultraligero | ✅ catálogo |

Reglas:

- Los modelos horneados se instalan en `/var/lib/winx/models/` (fijado en `catalog.json` `model_dir`). `winx-models default` elige el modelo por RAM disponible (Qwen2.5 1.5B con 4 GB+, 0.5B con 2 GB). Sin recarga de daemon: el shim resuelve el modelo al arrancar.
- **Llama queda excluido** (licencia no OSI, ADR-0004). El `phi4-mini-es` fue un objetivo aspiracional (REQUISITO-0) que **nunca se produjo** y **no** es el default real.
- Modelos adicionales: `winx-models pull <id>` (descarga + verificación sha256) o una entrada nueva en `catalog.json`. Pesos con licencia restringida seguirían el flujo `.wxpkg` "license-restricted" del Store (categoría aparte, EULA), pero el set baked-in es 100% Apache-2.0.
- A diferencia del diseño histórico, la ISO base `v1.0` **sí** incluye los pesos baked-in (~1.5 GB) para funcionar sin red.

## 5. Configuración

- `~/.config/jarwinx/shell.toml`: modelo `winx-models` default (RAM-consciente), wake-word ON/OFF, atajo de teclado, skills habilitadas.
- `/etc/jarwinx/shell.toml`: defaults sistema.
- `apps/winx-models/catalog.json`: catálogo de modelos de `winx-models` (id, tamaño, RAM mínima, sha256, baked). `winx-models.service`: unit del runtime (loopback-only).
- Defaults: wake-word OFF, modelo default de `winx-models` según RAM (Qwen2.5 1.5B / 0.5B, baked-in), endpoint API Ollama `http://127.0.0.1:11434` (servidor llama.cpp en loopback `:11435`), sin red saliente.

## 6. Privacidad y seguridad

- **Inferencia 100% local** (ADR-0003).
- **Cero red saliente** (auditado en CI con tcpdump).
- Conversaciones almacenadas localmente cifradas (`~/.local/share/jarwinx/conversations.db` con AES-256, llave en keyring).
- Wake-word: audio procesado on-device (VAD + KWS), nunca enviado fuera.
- Permisos MCP: skills declaran qué tools AKI necesitan; usuario aprueba primera vez.
- Sin telemetría.

## 7. Empaquetado y build

- Componentes (empaquetado/staging en la ISO):
  - `jarwinx-shell` — daemon + UI + CLI (core).
  - `winx-models` — runtime de inferencia: `winx-llama-server` + shim `winx-models-serve` + CLI (ver §4.1).
  - Modelos GGUF del catálogo (ver §4.2) — Qwen2.5 0.5B/1.5B **horneados** en la ISO.
  - `jarwinx-shell-skills-<nombre>` — skills modulares (filesystem, settings, clima, etc.).
- Modelos por defecto **incluidos** (baked-in Apache-2.0); modelos extra vía `winx-models pull` o `winxos-store`.
- Reproducible: sí (binarios `jarwinx-shell`, `winx-llama-server`). Los pesos baked-in sí forman parte de la ISO.
- Multi-arch: x86_64 + aarch64 (llama.cpp y los GGUF soportan ambas).

## 8. Tests

- Smoke: arrancar daemon, conectar a AKI, hacer prompt "¿qué hora es?" → respuesta.
- Wake-word: emitir "JarWinX" en mic → overlay abre.
- Privacy: tcpdump cero bytes egress durante sesión completa.
- Permisos MCP: skill no autorizada denegada.

## 9. Métricas

| Métrica | v0.5 | v1.0 |
|---|---|---|
| Latencia first-token (Qwen2.5 1.5B Q4, x86_64 CPU) | <2 s | <800 ms |
| RAM resident shell + winx-models (Qwen2.5 1.5B) | <3 GB | <2.5 GB |
| Wake-word latency | <300 ms | <150 ms |
| False-positive rate wake-word | <1/h | <1/día |

**Nota**: el runtime de inferencia es `winx-models` (servidor estático `llama.cpp` + shim API Ollama `:11434`, ver §4.1). El catálogo baked-in (Qwen2.5 0.5B/1.5B) hace innecesario un modelo 8B para el arranque out-of-box.

## 10. Gaps

- L3.1: Decisión final motor de inferencia (Ollama vs llama.cpp directo) — v0.5.
- L3.2: Catálogo skills core (clima local, búsqueda fs, control settings) — v0.5.
- L3.3: Spec plugin skill API — v0.5.
- L3.4: Modelos recomendados por hardware (matriz RAM/GPU → modelo) — v1.0.
- L3.5: Integración JarWinX Flow (ADR-0027) — v1.x.

## 11. Referencias

- [../decisions/ADR-0007-rebranding-winxos-jarwinx.md](../decisions/ADR-0007-rebranding-winxos-jarwinx.md).
- [../decisions/ADR-0010-aki-mcp-broker-tier0.md](../decisions/ADR-0010-aki-mcp-broker-tier0.md).
- [../08_InterWinX_com.md](../08_InterWinX_com.md).
- [tier0-kernel.md §3 (AKI)](tier0-kernel.md).
- [tier3-winx-speech.md](tier3-winx-speech.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
