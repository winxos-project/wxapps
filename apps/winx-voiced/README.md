# winx-voiced — JarWinX voice dispatch (Tier 3, Rust)

Capa de **routing por cercanía + política de audio** del ADR-0085. Consume la
superficie de `jarwinx-mesh` (`mesh.route_nearest`, `mesh.list_satellites`,
`mesh.touch`) y decide en qué satélite(s) ESP32-S3-JarWinX se reproduce una
respuesta de voz. El **TTS** lo hace este crate (`tts.rs`, motor winx-tts, W1);
el STT sigue en el voice bridge. Es la pieza nueva que introduce el ADR.

> **Rust nativo** por la convención de lenguajes por tier (NOTAS-INGENIERIA.md §8.1: Tier 3
> = Rust o TypeScript/winx-jr). Hermano de `jarwinx-mesh`. Privacidad por diseño
> (ADR-0003): solo LAN, sin telemetría. Sin dependencias salvo serde/anyhow (ponytail).

## Estructura

| Archivo | Responsabilidad |
| ------- | --------------- |
| `src/policy.rs` | `AudioRouting` (`single`/`broadcast`/`follow`), parseo de `voice.toml`, `plan_dispatch` (puro) + tests |
| `src/mesh_client.rs` | `MeshApi` (seam) + `MeshClient` JSON-RPC sobre `/run/winx/mesh.sock` |
| `src/dispatcher.rs` | `decide()` (mesh + política, mapea `device_id` ↔ peer id), `dispatch_audio()` + tests |
| `src/tts.rs` | Paso TTS: `TtsEngine` (seam) + `WinxTtsCli` (subproceso `tts`, W1) + `TtsConfig` (`[tts]`) + tests |
| `src/main.rs` | CLI: `decide`, `satellites`, `speak` (texto → WAV vía winx-tts → ruta) |
| `config/voice.toml` | Ejemplo de configuración de la política |

## Política de audio (`config/voice.toml`)

```toml
[audio]
routing = "single"   # single | broadcast | follow
include_pc = false   # anunciar también en los altavoces del PC (winx-speech)
```

- **single** (defecto): reproduce solo en el dispositivo más cercano / originante.
- **broadcast**: todos los satélites con capacidad `spk` (+ PC si `include_pc`).
- **follow**: más cercano por recencia (futuro: hand-off en vivo).

El plan separa `return_to` (audio **in-band**, en la respuesta HTTP de la propia
petición del satélite) de `push_to` (otros dispositivos, push fuera de banda). El
push depende del endpoint de altavoz del firmware (ADR-0085 #6); mientras no
exista, `dispatch_audio` degrada y devuelve los `device_id` no entregados.

## Cómo decide la cercanía

`decide()` hace **touch del originante ANTES de rutar**, de modo que el satélite
con el que el usuario acaba de hablar gana la capa `recency` cuando no hay RSSI
("responde al dispositivo que preguntó"), pero el RSSI lo sobrescribe. La cadena
rssi→recencia→latencia vive en `jarwinx-mesh` (`mesh.route_nearest`).

## Síntesis de voz (`speak`)

`winx-voiced speak --text "<respuesta>"` sintetiza con **winx-tts** (W1) a bytes
WAV (PCM16 mono, cabecera de 44 B — lo que el ESP32 reproduce saltando la
cabecera), decide la ruta y escribe el WAV (`--out`, in-band para `return_to`).
Configurar el motor por `[tts]` en `voice.toml` o por entorno
(`WINX_TTS_BIN`, `WINX_TTS_VOICE_DIR`, `WINX_TTS_SAMPLE_RATE`). El
`sample_rate` debe igualar el I2S del firmware del satélite.

```bash
WINX_TTS_VOICE_DIR=/usr/share/winx/voices/es_ES WINX_TTS_SAMPLE_RATE=22050 \
  winx-voiced speak --text "Hola, soy JarWinX." --origin esp-a --out /tmp/reply.wav
```

## Integración con el voice bridge

Hasta que el daemon Rust standalone subsuma el STT/TTS, el bridge
(`ESP32S3-JarWinX/scripts/jarwinx_aki_bridge.py`) obtiene el plan invocando el
binario como **subproceso** (frontera de lenguaje limpia, sin FFI). El ESP32 debe
enviar su identidad en `X-Device-Id` (ADR-0085 #6):

```python
import json, subprocess
def voice_plan(origin):  # origin = request.headers.get("X-Device-Id")
    cmd = ["winx-voiced", "decide", "--intent", "speak"]
    if origin: cmd += ["--origin", origin]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=3)
    return json.loads(out.stdout) if out.returncode == 0 else None
# return_to -> respuesta HTTP actual; push_to -> push fuera de banda (pendiente #6)
```

## Build y test

```
cargo build --release        # -> target/release/winx-voiced
cargo test                   # tests de policy + dispatcher
```

> Nota: la lógica de `plan_dispatch`/`decide` se validó por un port de referencia
> (14/14); `cargo test` real debe correrse en WSL (sin toolchain Rust
> en el entorno Cowork). Ver §11 de NOTAS-INGENIERIA.md.

## Pendiente (ADR-0085)

- Daemon standalone que subsuma el bridge (este crate sería su core).
- Transporte de push al altavoz del satélite (junto con firmware #6).
- Setting `audio.routing` desde Settings / `winx-mesh-dashboard` (#5).
