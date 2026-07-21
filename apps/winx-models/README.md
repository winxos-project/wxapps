# winx-models — runtime LLM local de WinX OS (Tier 3)

Sirve inferencia LLM **100 % local** en `http://127.0.0.1:11434` con la **API de
Ollama** que consumen los clientes de WinX (jarwinx-shell, intelligence). Sin
egress, sin nube (ADR-0003). Es **opt-in**: si no está, el shell degrada a AIML.

## Arquitectura (opción B: ligera y mantenible)

En vez de forkear el server C++ de llama.cpp, ejecutamos **`llama-server` vanilla**
en loopback y le ponemos delante un **shim WinX** que traduce Ollama ⇄ OpenAI:

```
cliente WinX ──/api/chat, /api/tags──► :11434  winx-models-serve (shim, Python)
                                                │  ⇄ traduce a OpenAI
                                                ▼
                                        :11435  winx-llama-server (llama.cpp vanilla)
```

- **`winx-llama-server`** = `llama.cpp/llama-server` compilado para CPU, sin webui
  ni curl (`build-server.sh`). Sigue el upstream → cero deuda de fork.
- **`winx-models-serve`** = shim Python (stdlib) que expone `GET /api/tags`,
  `POST /api/chat` (stream NDJSON + no-stream) y proxya a `/v1/chat/completions`.
  Es la "personalización WinX": API Ollama, loopback, branding.

## Componentes

| Fichero                | Rol                                                            |
| ---------------------- | ------------------------------------------------------------- |
| `catalog.json`         | Catálogo curado de modelos (fuente de verdad; solo Apache/MIT) |
| `winx-models`          | CLI: `list` / `pull <id>` (sha256) / `path` / `default`       |
| `winx-models-serve`    | Runtime: lanza llama-server + shim Ollama-API en :11434       |
| `winx-models.service`  | systemd opt-in (loopback, hardening ADR-0003)                 |
| `build-server.sh`      | Compila `winx-llama-server` desde `repos/llama.cpp`           |

## Modelos (catálogo, punto de partida)

Curados por licencia **permisiva** (política OSI, ADR-0004; se excluye Llama):

| id             | Tamaño  | Licencia   | Español | RAM  | Estado        |
| -------------- | ------- | ---------- | ------- | ---- | ------------- |
| `qwen2.5:0.5b` | 469 MB  | Apache-2.0 | decente | 2 GB | **horneado** (default) |
| `qwen2.5:1.5b` | 1066 MB | Apache-2.0 | bueno   | 3 GB | descargable   |
| `smollm2:360m` | 369 MB  | Apache-2.0 | flojo   | 1 GB | descargable   |

El **0.5B se hornea en la ISO** (default, corre en el suelo de 2 GB). Los demás se
traen con `winx-models pull <id>` (verifica sha256). El **IA dashboard** muestra el
catálogo + estado en disco y permite descargar.

## Privacidad

- Todo en `127.0.0.1` (nunca `0.0.0.0`). El servicio fuerza `IPAddressDeny=any` +
  `localhost`.
- La **descarga** de modelos (`pull`) es lo único que necesita egress a
  huggingface.co → requiere una **excepción explícita** del firewall deny-all en
  ese momento; no se abre por defecto.

## Uso

```bash
winx-models list                 # catálogo + qué hay en disco
winx-models pull qwen2.5:1.5b    # descarga verificada (necesita egress)
systemctl --user enable --now winx-models   # arranca el runtime en :11434
```
