# winx-speech — STT + TTS local (Tier 3)

> Daemon de voz offline para WinX OS. Proporciona reconocimiento de voz (STT)
> via **whisper.cpp** y síntesis de voz (TTS) via el motor nativo **winx-tts**
> (VITS/candle, Rust), con **Piper** y **espeak-ng** como fallbacks en cascada.
> Sin enviar audio a ningún servidor externo (ADR-0003).
>
> **Voz out-of-box (2026-07):** el chain de TTS es `winx-tts → piper → espeak-ng`.
> **espeak-ng NO requiere modelo descargado**, así que `speech.tts` responde desde
> el primer arranque (voz robótica) aunque no haya modelos neuronales instalados.
> STT (whisper) sí requiere su modelo `.bin`. Antes el handler `speech.tts` no
> tenía el fallback espeak cableado y quedaba mudo sin modelos.

## Arquitectura

```
PipeWire capture ──► whisper_engine ──► STT transcript
                                              │
                                              ▼
                                     /run/winx/speech.sock
                                              │
                                              ▼
                 winx_tts_engine ◄── TTS request
             (fallbacks: Piper → espeak-ng)
                              │
                              ▼
                     PipeWire playback
```

## Componentes

| Directorio             | Descripción                                           |
| ---------------------- | ----------------------------------------------------- |
| `daemon/`              | `winx-speechd` — proceso daemon principal (C++20)     |
| `engines/whisper.cpp/` | Submódulo ggml-org/whisper.cpp (STT engine)           |
| `engines/piper/`       | Submódulo rhasspy/piper (TTS fallback)                |
| `winx-tts` (lib)       | Motor TTS nativo `libwinx_tts.so` (VITS/candle, MPL-2.0); dlopen — preferente |
| `models/`              | `download_models.sh` (descarga verificada por sha256) — dir canónico `/var/lib/winx/speech/models`; no en repo |
| `sapi-compat/`         | Capa compatibilidad SAPI (pendiente v1.x)             |
| `tools/`               | MCP tools: `speech.stt`, `speech.tts`                 |

## Build

```bash
# Requiere: clang 18, pipewire-dev, cmake 3.25+
make -j$(nproc)
# El binario queda en build/winx-speechd
```

## Variables de entorno

| Variable               | Default (systemd unit)                         | Descripción                       |
| ---------------------- | ---------------------------------------------- | --------------------------------- |
| `SPEECH_SOCKET`        | `/run/winx/speech.sock`                        | Socket IPC                        |
| `SPEECH_STT_MODEL`     | `/var/lib/winx/speech/models/ggml-base.en.bin` | Modelo whisper (ruta ABSOLUTA)    |
| `SPEECH_TTS_MODEL_DIR` | `/usr/share/winx/voices/es_ES`                 | Modelo nativo winx-tts (dir)      |
| `SPEECH_ESPEAK_VOICE`  | `es`                                           | Voz espeak (código de idioma) del fallback |
| `SPEECH_SAMPLE_RATE`   | `16000`                                        | Hz captura PipeWire               |

> Nota: `SPEECH_STT_MODEL` es **ruta absoluta** (antes era relativa `models/…`,
> con `CWD=/` nunca encontraba el modelo). Los modelos se descargan al dir
> canónico con `winx-speech-models` (verificación sha256) o se hornean en la ISO
> desde la caché de host `build/x86_64/speech-models/`.

## Licencias

- `winx-speechd` daemon: **MIT** (código WinX original)
- `engines/whisper.cpp`: MIT (ggml-org)
- `engines/piper`: GPL 3.0 — linked **dinámicamente** como `.so` separado
  (ver [06_Fuentes_OSS.md](../../docs/06_Fuentes_OSS.md) §LGPL-link)
- Modelos `.gguf`: ver licencias individuales en `models/manifest.toml`

## ADR relacionados

- LGPL dynamic linking policy: [PROJECT-GUIDELINES.md §6.4](../../.github/PROJECT-GUIDELINES.md)
