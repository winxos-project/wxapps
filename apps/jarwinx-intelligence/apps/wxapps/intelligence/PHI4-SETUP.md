<!-- SPDX-License-Identifier: MIT -->

# Incluir el modelo Phi-4-mini-es en `intelligence.wxapp`

El código ya está cableado: `Phi4EsProvider` → `JarWinXLlmClient` (cliente HTTP
OpenAI-compatible) y la selección en `LlmClientFactory` / `ProviderRegistry`. Solo
falta **servir tu modelo** y **apuntar la app a él**. No hay que tocar código.

## 1. Dónde va el modelo

El modelo NO se empaqueta dentro de `intelligence.wxapp`: se sirve por un endpoint
local OpenAI-compatible. Coloca los pesos donde tu servidor de inferencia los
espera. Tres opciones equivalentes (elige una):

| Servidor            | Formato del modelo | Ruta típica de los pesos                             | Puerto |
| ------------------- | ------------------ | ---------------------------------------------------- | ------ |
| **Ollama** (simple) | GGUF               | registrado por `Modelfile` (ver abajo)               | 11434  |
| **llama.cpp**       | GGUF               | `D:\models\phi4-mini-es\phi4-mini-es.Q4_K_M.gguf`    | 8080   |
| **vLLM**            | HF / ONNX int4     | `D:\models\phi4-mini-es\` (carpeta del fine-tune R0) | 8000   |

> El artefacto de REQUISITO-0 (`phi4/training/models/phi4-mini-es/`) ya es válido:
> usa el GGUF cuantizado para Ollama/llama.cpp, o la carpeta HF/ONNX para vLLM.

## 2. Registrar el modelo con el nombre `phi4-mini-es`

El provider pide el modelo por el nombre **`phi4-mini-es`**. Asegúrate de
registrarlo con ese nombre exacto.

**Ollama** (recomendado por simplicidad) — crea un `Modelfile`:

```
FROM D:\models\phi4-mini-es\phi4-mini-es.Q4_K_M.gguf
PARAMETER num_ctx 131072
PARAMETER temperature 0.3
```

y regístralo:

```powershell
ollama create phi4-mini-es -f D:\models\phi4-mini-es\Modelfile
ollama serve   # expone /v1/chat/completions y /api/version en :11434
```

**llama.cpp**:

```powershell
llama-server -m D:\models\phi4-mini-es\phi4-mini-es.Q4_K_M.gguf `
  --alias phi4-mini-es -c 131072 --port 8080
```

**vLLM**:

```bash
vllm serve D:/models/phi4-mini-es --served-model-name phi4-mini-es --port 8000
```

## 3. Apuntar la app al endpoint

Define las variables de entorno (o Settings > IA, que las escribe por ti):

```powershell
$env:WINX_LLM_PROVIDER = "phi4"
$env:WINX_PHI4_URL     = "http://localhost:11434"   # 8080 llama.cpp · 8000 vLLM
```

- `WINX_LLM_PROVIDER=phi4` → `LlmClientFactory` instancia `Phi4EsProvider`.
- `WINX_PHI4_URL` → endpoint del servidor (por defecto `http://localhost:11434`).
- Con `WINX_PHI4_URL` definida, `ProviderRegistry` registra `phi4-mini-es` con
  prioridad 100 (preferente para `chat`, `tools` y `reasoning`).

## 4. Verificar

1. `GET http://localhost:11434/api/version` responde 200 (health-check de la app).
2. En la app, escribe un mensaje: si el modelo emite `<|tool_call|>{...}`,
   `Phi4EsProvider` lo reescribe a `Action/Action Input` para el `ReActLoop`.
3. Antes del LLM actúa la **primera capa conversacional AIML** (saludos, ayuda,
   fecha/hora) — no consume el modelo. Las consultas reales sí llegan a Phi-4.

## Resumen de la cadena (sin tocar código)

```
WINX_LLM_PROVIDER=phi4 + WINX_PHI4_URL
        │
        ▼
LlmClientFactory ─► Phi4EsProvider ─► JarWinXLlmClient ─► <tu servidor>/v1/chat/completions
                                                              (Ollama / llama.cpp / vLLM, localhost)
```
