# winx-tts ↔ ESP32-S3-JarWinX — Comprobación de compatibilidad (2026-06-26)

Comprobación de que el motor `winx-tts` encaja en la lógica del satélite de voz
**ESP32-S3-JarWinX** (ADR-0085; `ESP32S3-JarWinX/docs/ARQUITECTURA_RUST_BRIDGE.md`).

## Flujo del satélite (verificado en el repo)

```
ESP32-S3 (INMP441 mic, PCM16 mono @16 kHz)
  → HTTP POST /voice  (X-Sample-Rate:16000 X-Channels:1 X-Bits:16)
  → bridge: STT (whisper) → JarWinX (AKI) → TTS → bytes WAV
  → HTTP 200 audio/wav  (body = WAV completo)
ESP32-S3 (MAX98357A I2S): **salta los 44 bytes de cabecera** y reproduce el PCM.
```

El enrutado de flota (cercanía + política `single`/`broadcast`) vive en
`apps/winx-voiced` + `jarwinx-mesh` y es **agnóstico al motor**: `dispatch_audio`
opera sobre `wav: &[u8]`. La síntesis TTS sigue hoy en el bridge (Piper).

## Veredicto

`winx-tts` **es compatible a nivel de formato y es drop-in para el patrón
subprocess del bridge**, una vez igualado el sample-rate. Detalle:

| Requisito del ESP32 | winx-tts | Estado |
| --- | --- | --- |
| Salida = **bytes WAV** (no reproducción local) | CLI `--out y.wav` (como `piper --output_file`) y/o C ABI `winx_tts_synthesize` + `tts_core::audio::wav_bytes` | ✅ |
| WAV con **cabecera canónica de 44 bytes** + PCM16 mono (el firmware salta 44 y reproduce) | `hound` escribe exactamente cabecera de 44 B para PCM16 mono (verificado: `len == 44 + n*2`) | ✅ |
| **Rate de reproducción fijo** del I2S (el firmware ignora el rate de la cabecera) | `--sample-rate <hz>` remuestrea la salida al rate del dispositivo (resample lineal) | ✅ (nuevo, 2026-06-26) |
| Soberanía: sustituir Piper (W1) | motor propio VITS/candle, MPL como `.so`/CLI | ✅ motor; ⬜ cablearlo en el bridge |
| 100% local, sin red (ADR-0003) | auditoría: 0 deps de red/telemetría | ✅ |

## Gaps para cerrar la integración (no bloqueantes del motor)

1. ✅ **Hecho (2026-06-26): TTS de `winx-voiced` cableado a winx-tts.** Nuevo
   `apps/winx-voiced/src/tts.rs` (`TtsEngine` + `WinxTtsCli`) + subcomando
   `winx-voiced speak`: sintetiza la respuesta a **bytes WAV** con winx-tts y la
   entrega al plan de ruta. 20 tests verdes (incl. integración con subproceso real).
   Config por `[tts]` en `voice.toml` / env `WINX_TTS_*`. Invocación equivalente:

   ```
   tts --model-dir /usr/share/winx/voices/<voz> \
       --text "<respuesta>" --out /tmp/y.wav \
       --sample-rate <RATE_I2S_DEL_FIRMWARE>
   ```
   y devolver los bytes de `y.wav` — idéntico al patrón actual de Piper.
   (Alternativa de baja latencia: enlazar `libwinx_tts.so` vía la C ABI y usar
   `wav_bytes`, evitando el fichero temporal.)

2. ✅ **Hecho (2026-06-26): rate de reproducción fijado a 22050 en el firmware.**
   Las **5 versiones** del sketch (`ESP32S3_JarWinX_Voice[_v2..v5]`) usan
   `SAMPLE_RATE_SPK = 22050` (= rate del modelo winx-tts/Piper → sin resample).
   `WINX_TTS_SAMPLE_RATE=22050` en `winx-voiced`. Además **v5 lee el rate real de
   la cabecera WAV** (`spkSetRate`, offset 24) y reconfigura el I2S, con fallback a
   22050 — la opción más robusta. Captura sigue a 16000 (whisper, `X-Sample-Rate`).

3. **`speech.tts` (AKI) reproduce en el PC y devuelve `{}`** — correcto para la
   salida del PC (política `include_pc`/`broadcast`), pero NO es la vía para
   devolver audio al satélite. La vía del satélite es el bridge/`winx-voiced`
   obteniendo **bytes WAV** del motor (punto 1). Si se quiere servir el WAV por
   AKI, añadir un método que **retorne** el WAV (p.ej. `speech.synthesize` →
   base64), hoy inexistente.

## Coherencia con el subsistema de audio (ADR-0088)

ADR-0088 define el audio del PC en tres capas: **`winx-audio`** (Tier 1, política:
volumen/mute/endpoint por defecto) + **`Audiosrv`** (puente PipeWire, *única* pieza
con dependencia de audio, expone IPC) + clientes Win32 sobre ese IPC. ADR-0085
(enrutado del mesh) **consume** este subsistema.

Comprobación del estado real (2026-06-26):

- ✅ **Ruta del satélite (la que nos ocupa) encaja del todo.** El audio sale como
  **bytes WAV** hacia el ESP32 y se reproduce en *su* I2S a 22050; no pasa por
  PipeWire del PC, así que ADR-0088 no aplica a esa ruta. Todo alineado a 22050.
- ⚠️ **Ruta del PC (`include_pc`/`broadcast`) aún no pasa por Audiosrv.**
  `winx-speech` (Piper y el nuevo `WinxTtsEngine`) abre **streams PipeWire
  directos**, sin la política de `winx-audio`. Hoy es **aceptable** porque
  `Audiosrv` es un *stub* ("PipeWire bridge not yet wired") — no hay IPC al que
  enrutar y Piper siempre hizo PipeWire directo (no es regresión). El estado
  coherente de ADR-0088 (cuando aterrice el puente) es que esa reproducción de PC
  respete volumen/mute/endpoint maestro.
  - ✅ **Hook preparado (2026-06-26)**: `apps/winx-speech/daemon/src/audio_policy.{h,cpp}`
    consulta a Audiosrv (`/run/winx/audio.sock`, `audio.get_render_volume` → `{volume,muted}`,
    contrato provisional alineado con `winx-audio::effective_volume`) y `PiperEngine`/
    `WinxTtsEngine` **aplican la ganancia / saltan si mute** antes de reproducir. Mientras
    Audiosrv sea *stub* o no responda, degrada a **ganancia unidad** (sin regresión). Cuando
    Audiosrv implemente el método, la salida de PC respeta el volumen/mute maestro **sin tocar
    winx-speech**. Verificado: parse+ganancia+mute (test C++) y `-fsyntax-only`.
- ✅ Sin conflicto de contratos: `speech.tts` (winx-speech) y `audio.*` (Audiosrv)
  son superficies distintas; PipeWire del PC remuestrea el stream 22050 de forma
  transparente (su quantum/rate es independiente del I2S del ESP32).

## Resumen

El motor ya produce el formato exacto que el ESP32 reproduce y la CLI cubre el
patrón subprocess del bridge (incluido el `--sample-rate` para el I2S fijo). Falta
**conectar** el TTS del bridge/`winx-voiced` a winx-tts y fijar el rate del
firmware; ambos son cambios de cableado, no del motor.
