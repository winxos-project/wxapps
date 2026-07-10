# winx-voice-bridge

Daemon Rust (Tier 3) que conecta el dispositivo físico de voz ESP32-S3
con JarWinX — el agente IA del escritorio WinXOS.

```
ESP32-S3 (WiFi)
    │  HTTP :8765  POST /voice  (PCM raw s16-le)
    ▼
winx-voice-bridge  ◄── este daemon
    ├── STT   whisper-cli subprocess → texto
    ├── LLM   /run/winx/jarwinx.sock (JSON-RPC 2.0)
    │             jarwinx.chat {text} → {reply}
    └── TTS   piper subprocess → WAV bytes
    │
    └─► ESP32-S3 recibe WAV, reproduce por altavoz I2S (MAX98357A)
```

Todo el procesamiento es **local**. `WINX_TELEMETRY=OFF` por diseño.

---

## Diferencia con winx-speechd

| | winx-speechd (C++) | winx-voice-bridge (Rust) |
|---|---|---|
| Audio fuente | PipeWire (micrófono local) | PCM raw desde ESP32-S3 (WiFi) |
| Audio destino | PipeWire (altavoces locales) | WAV bytes devueltos al ESP32-S3 |
| Socket | `/run/winx/speech.sock` | HTTP `:8765` |
| Propósito | Apps del escritorio WinXOS | Dispositivo de voz remoto |

Ambos conviven. Este daemon gestiona audio **remoto**; winx-speechd gestiona audio **local**.

---

## Prerrequisitos

### En el host WinXOS

```bash
# whisper.cpp — STT
git clone https://github.com/ggerganov/whisper.cpp
cd whisper.cpp && make -j$(nproc)
./models/download-ggml-model.sh base
sudo cp main /usr/local/bin/whisper-cli
mkdir -p /opt/winxos/models/whisper
cp models/ggml-base.bin /opt/winxos/models/whisper/

# Piper TTS — descargar desde github.com/rhasspy/piper/releases
sudo cp piper /usr/local/bin/piper
mkdir -p /opt/winxos/models/piper
# copiar es_ES-davefx-medium.onnx y .json a /opt/winxos/models/piper/

# jarwinx-shell debe estar corriendo (crea /run/winx/jarwinx.sock)
systemctl status jarwinx-shell
```

### Rust (build)

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustup update stable
```

---

## Build

```bash
cd apps/winx-voice-bridge

# Debug
cargo build

# Release (LTO + strip)
cargo build --release

# Tests unitarios (incluyen STT, TTS, JarWinX client y stubs de kernel)
cargo test
```

El binario de release queda en `target/release/winx-voice-bridge`.

---

## Ejecución manual

```bash
# Con valores por defecto
./winx-voice-bridge

# Con rutas personalizadas
JARWINX_SOCKET=/run/winx/jarwinx.sock \
VOICE_BRIDGE_PORT=8765               \
WHISPER_PATH=/usr/local/bin/whisper-cli \
WHISPER_MODEL=/opt/winxos/models/whisper/ggml-base.bin \
PIPER_PATH=/usr/local/bin/piper      \
PIPER_MODEL=/opt/winxos/models/piper/es_ES-davefx-medium.onnx \
STT_LANG=es                          \
RUST_LOG=winx_voice_bridge=info      \
./winx-voice-bridge
```

### Variables de entorno

| Variable | Por defecto | Descripción |
|---|---|---|
| `JARWINX_SOCKET` | `/run/winx/jarwinx.sock` | Socket Unix de jarwinx-shell |
| `SPEECH_SOCKET` | `/run/winx/speech.sock` | Socket de winx-speechd (referencia) |
| `VOICE_BRIDGE_PORT` | `8765` | Puerto HTTP donde escucha |
| `WHISPER_PATH` | `whisper-cli` | Ruta al binario whisper-cli |
| `WHISPER_MODEL` | `/opt/winxos/models/whisper/ggml-base.bin` | Modelo GGML |
| `PIPER_PATH` | `piper` | Ruta al binario piper |
| `PIPER_MODEL` | `/opt/winxos/models/piper/es_ES-davefx-medium.onnx` | Modelo ONNX |
| `STT_LANG` | `es` | Idioma para whisper-cli |
| `RUST_LOG` | `winx_voice_bridge=info,warn` | Nivel de log |
| `WINX_TELEMETRY` | `OFF` | Siempre OFF — no hay código de telemetría |

---

## Despliegue con systemd

```bash
# Instalar binario
sudo cp target/release/winx-voice-bridge /usr/local/bin/

# Instalar unit
sudo cp winx-voice-bridge.service /etc/systemd/system/

# Activar e iniciar
sudo systemctl daemon-reload
sudo systemctl enable --now winx-voice-bridge

# Verificar estado
sudo systemctl status winx-voice-bridge
journalctl -u winx-voice-bridge -f
```

El unit file incluye hardening systemd: `NoNewPrivileges`, `ProtectSystem=strict`,
`PrivateTmp`, `PrivateDevices`. El proceso corre como usuario `winx`.

---

## API HTTP

### `POST /voice` — Pipeline completo (ESP32-S3)

Body: bytes PCM raw (s16-le, mono)

Headers de entrada:
```
X-Sample-Rate: 16000
X-Channels:    1
X-Bits:        16
```

Respuesta: `audio/wav` con headers:
```
X-Transcript: <texto reconocido>
X-Response:   <respuesta de JarWinX>
```

El ESP32-S3 lee los headers y reproduce el WAV saltando los primeros 44 bytes de cabecera RIFF.

---

### `POST /stt` — Solo transcripción

```bash
curl -X POST http://localhost:8765/stt \
  -H "X-Sample-Rate: 16000" \
  --data-binary @grabacion.raw
# → {"text": "hola jarwinx qué hora es"}
```

---

### `POST /chat` — Solo consulta a JarWinX

```bash
curl -X POST http://localhost:8765/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "¿qué hora es?"}'
# → {"response": "Son las 14:32 del lunes 16 de junio."}
```

---

### `POST /tts` — Solo síntesis de voz

```bash
curl -X POST http://localhost:8765/tts \
  -H "Content-Type: application/json" \
  -d '{"text": "Hola, soy JarWinX."}' \
  --output respuesta.wav
```

---

### `GET /health` — Estado del sistema

```bash
curl http://localhost:8765/health
# → {"bridge":"ok","jarwinx":"ok","endpoints":[...],"winx_telemetry":"OFF"}
# jarwinx: "not_running" si /run/winx/jarwinx.sock no existe
```

---

## Protocolo jarwinx.sock (confirmado en jarwinx-shell/dist/main.js)

```jsonc
// Request (NDJSON, una línea)
{"jsonrpc":"2.0","id":1,"method":"jarwinx.chat","params":{"text":"hola"}}

// Notificaciones intermedias (sin "id") — descartadas por el bridge
{"jsonrpc":"2.0","method":"llm.delta","params":{"text":"Ho"}}
{"jsonrpc":"2.0","method":"llm.delta","params":{"text":"la"}}

// Respuesta final (tiene "id":1)
{"jsonrpc":"2.0","id":1,"result":{"reply":"Hola, ¿en qué te ayudo?","sessionId":"abc","source":"llm"}}
```

El campo clave es `result.reply`. El campo `params.text` (no `message`) es el único
argumento que acepta `jarwinx.chat`.

---

## Estructura del código

```
src/
├── main.rs       — entry point, banner de arranque, axum::serve
├── config.rs     — Config::from_env() con todos los defaults
├── stt.rs        — pcm_to_wav() + subprocess whisper-cli + limpieza timestamps
├── tts.rs        — subprocess piper (texto por stdin, WAV por fichero tmp)
├── jarwinx.rs    — JarWinXClient: UnixStream, skip llm.delta, parseo result.reply
└── http.rs       — AppState + router axum: /voice /stt /chat /tts /health
winx-voice-bridge.service — unit systemd con hardening
Cargo.toml
```

---

## Relación con el kernel AKI

Los stubs de kernel `speech.tts` (ToolId 33) y `speech.stt` (ToolId 34) en
`kernel/aki/src/tools/speech.rs` delegan a **winx-speechd** (audio local),
no a este daemon. Este daemon es complementario: sirve audio **remoto** para
dispositivos hardware como el ESP32-S3.

La comunicación con JarWinX usa la ruta directa `jarwinx.sock`, sin pasar
por el proxy AKI (`ipc.connect`) — lo que elimina una capa de indirección
y garantiza compatibilidad con el protocolo de streaming `llm.delta`.

---

## Diagrama de componentes WinXOS

```
┌─────────────────────────────────────────────────────────────┐
│ WinXOS                                                      │
│                                                             │
│  ┌─────────────────┐    ┌──────────────────────────────┐   │
│  │  AKI broker     │    │  jarwinx-shell               │   │
│  │  aki.sock       │◄──►│  jarwinx.sock                │   │
│  │  (ToolId 33/34) │    │  jarwinx.chat {text}         │   │
│  └────────┬────────┘    └──────────────┬───────────────┘   │
│           │                            │                    │
│  ┌────────▼────────┐    ┌─────────────▼───────────────┐   │
│  │ winx-speechd    │    │  winx-voice-bridge  ← ESTE  │   │
│  │ speech.sock     │    │  :8765  /voice              │   │
│  │ PipeWire local  │    │  whisper-cli + piper        │   │
│  └─────────────────┘    └─────────────┬───────────────┘   │
│                                        │ HTTP WiFi          │
└────────────────────────────────────────┼────────────────────┘
                                         │
                                ┌────────▼────────┐
                                │  ESP32-S3       │
                                │  INMP441 (mic)  │
                                │  MAX98357A (spk)│
                                │  Edge Impulse   │
                                │  wake-word      │
                                └─────────────────┘
```
