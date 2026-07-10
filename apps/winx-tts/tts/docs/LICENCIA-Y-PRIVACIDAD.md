# winx-tts — Frontera de licencia (MPL/MIT) y privacidad (ROADMAP W6)

## Frontera de licencia (ADR-0004)

El motor `winx-tts` **reimplementa el camino de inferencia de Coqui TTS**
(`jnavarroc/TTS`), que es **MPL-2.0**. Por tanto **todo el workspace `tts/` es
MPL-2.0** (ver `Cargo.toml`, cabeceras `SPDX-License-Identifier: MPL-2.0`), y NO
forma parte del core MIT de WinX OS.

Aislamiento (igual que Piper, que es GPL):

- El motor se distribuye como **`libwinx_tts.so`** (crate `tts-capi`, cdylib con
  ABI C en `crates/tts-capi/include/winx_tts.h`).
- `winx-speechd` (binario **MIT**) la carga en **runtime vía `dlopen`** — nunca
  enlaza la `.so` en tiempo de compilación. Así el binario MIT no se "contamina"
  y la frontera MPL queda en un artefacto separado y opcional.
- Las **voces** se empaquetan aparte como `winxos-voice-<lang>.wxpkg` (Tier 4,
  addon del Store), no en la ISO base (W4).

MPL-2.0 es copyleft **por fichero**: permite enlazar/combinar con código de otra
licencia siempre que los ficheros MPL modificados se mantengan bajo MPL y su
fuente esté disponible. El esquema de `.so` + dlopen cumple esto con holgura y
replica el patrón ya usado con Piper en `winx-speech`.

## Privacidad por diseño (ADR-0003) — 100% local, cero red

`winx-tts` **no realiza ninguna E/S de red ni emite telemetría**. La inferencia
(texto → fonemas/IDs → VITS → waveform) ocurre íntegramente en CPU/GPU local.

Auditoría del árbol de dependencias (122 crates, `cargo tree --workspace`):

- **0 crates** de red o transporte (sin `reqwest`/`hyper`/`tokio`/`ureq`/`curl`/
  `rustls`/`native-tls`/`websocket`/`tonic`/`mio`/`socket2`/`trust-dns`…).
- **0 crates** de telemetría/analytics (sin `opentelemetry`/`sentry`/…).
- `getrandom`/`rand` aparecen **solo** para el muestreo gaussiano del prior
  (`noise_scale`), no para red.

Reproducir la auditoría:

```bash
cd apps/winx-tts/tts
cargo tree --workspace --prefix none | sort -u \
  | grep -iE 'reqwest|hyper|tokio|ureq|curl|rustls|native-tls|websocket|tonic|telemetr|analytic'
# (sin salida = sin pila de red ni telemetría)
```

La fonemización opcional (`EspeakPhonemizer`, W7) invoca el binario local
`espeak-ng` como subproceso; tampoco usa red. La reproducción (W3) canaliza a un
reproductor local (PipeWire/ALSA). Ninguna ruta envía audio ni texto fuera del
equipo.
