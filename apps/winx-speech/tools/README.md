# winx-speech MCP tools

AKI (AI Kernel Interface) tools that expose speech capabilities to LLM agents.

## speech.stt

Record audio for a given duration and return the STT transcript.

**Parameters**:
```json
{ "duration_ms": 5000 }
```

**Response**:
```json
{ "text": "abre el explorador", "confidence": 0.93 }
```

## speech.tts

Synthesise text to audio and play it back via PipeWire.

Servida por el **motor nativo winx-tts** (VITS sobre candle, Rust/MPL-2.0,
cargado como `libwinx_tts.so`). Si el motor o su modelo no están disponibles,
el daemon recurre a **Piper** y, en último término, a **espeak-ng** (estrategia
incremental W1 hasta lograr paridad, ROADMAP winx-tts E6).

**Parameters**:
```json
{ "text": "Abriendo el explorador de archivos.",
  "voice": "es_ES-mls-medium",
  "rate": 1.0,
  "pitch": 1.0 }
```

| Campo   | Tipo   | Por defecto | Significado                                         |
| ------- | ------ | ----------- | --------------------------------------------------- |
| `text`  | string | (requerido) | Texto a sintetizar.                                 |
| `voice` | string | activo      | Voz/modelo (selección multi-voz: ROADMAP W4).       |
| `rate`  | number | `1.0`       | Velocidad (`length_scale`; `>1` = más lento).       |
| `pitch` | number | `1.0`       | Multiplicador de tono (`>1` = más agudo).           |

**Response**:
```json
{}
```

## Implementation

Tools are registered with the AKI broker at daemon startup. La tool AKI
`speech.tts` es un proxy JSON-RPC transparente (`kernel/aki/src/tools/speech.rs`)
que reenvía `params` verbatim a `winx-speechd` por `/run/winx/speech.sock`; el
daemon (`daemon/src/main.cpp`) los enruta a `WinxTtsEngine` (motor nativo) con
fallback a Piper/espeak-ng.

Engine nativo: `daemon/src/winx_tts_engine.cpp` (dlopen de `libwinx_tts.so`,
síntesis f32 → PipeWire). ABI C en `winx-tts/tts/crates/tts-capi/include/winx_tts.h`.

See: `kernel/aki/src/tools/speech.rs` for the kernel-side tool declaration.
