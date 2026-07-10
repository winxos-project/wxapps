# ROADMAP — winx-tts (motor TTS neural nativo de WinX OS)

> Motor TTS **propio en Rust** (soberanía de voz, sin el binario Piper opaco), integrado
> en **winx-speech** (Tier 3) y servido como tool AKI `speech.tts`. Reimplementa el camino
> de **inferencia** de Coqui TTS ([`jnavarroc/TTS`](https://github.com/jnavarroc/TTS),
> MPL-2.0) sobre [`candle`](https://github.com/huggingface/candle) (Rust puro, sin
> libtorch/ONNX). **100% local, cero red.**
>
> Dos bloques: **E — Motor** (transformación Coqui→Rust; detalle por fases en
> [`tts/ROADMAP.md`](tts/ROADMAP.md)) y **W — Integración WinX OS** (nativización, en línea
> con winx-crea/winx-mcp). Contexto de la app: [WinXOS-Apps-Analysis §winx-tts](../../docs/WinXOS-Apps-Analysis.md).

---

## Estado actual (snapshot)

Workspace Rust en [`tts/`](tts/) con 4 crates (`tts-core` · `tts-text` · `tts-models` · `tts-cli`):

- ✅ **Esqueleto**: workspace + perfiles; **CLI completa** (orquestación texto→ids→`infer`→`.wav`),
  carga de `config.json` + `model.safetensors` (mmap), frontend de texto
  (cleaners/symbols/tokenizer/vocab), wiring de submódulos VITS (`VitsModel::load`).
- ✅ **Inferencia VITS (E4) — VERIFICADA (2026-06-26)**: todo el camino de inferencia compila
  contra **candle 0.8.4** en un host Linux (Rust 1.96): `ops.rs`, `layers`, `text_encoder`,
  `duration_predictor` (determinista), `flow`, `decoder` HiFi-GAN y `Vits::infer`. `cargo check`
  + `cargo test` (23 tests) + `cargo clippy` (0 warnings) verdes en el workspace. SDP
  (`use_sdp=true`) sigue acotado (TODO 4.3b); el predictor determinista funciona.
- ✅ **CLI end-to-end (E5)**: el binario `tts` compila y corre (`--help`, `--dry-run` texto→IDs).
- ✅ **Integración WinX OS (bloque W) — 2026-06-26**: W1/W2 (motor en winx-speech + tool `speech.tts`),
  W3 (audio/pitch), W4 (voces `.wxpkg`), W6 (licencia/privacidad), W7 (fonemizador eSpeak-ng) hechos;
  W5/W8 con su infraestructura lista (CI multi-arch, servicio Tier 3, validación) a falta de hardware.
- ⬜ **Bloquea el resto**: conseguir/convertir un **checkpoint de voz real** (E3 sobre un `.pth` de Coqui)
  para validar paridad (E6) y generar audio — sin él no se puede medir calidad ni retirar Piper.
- ✅ **Build verificado** en host Linux (Rust 1.96 / candle 0.8.4): el workspace compila, los
  tests pasan y `clippy` está limpio. El host Windows original seguía bloqueado por la política
  ASR; la verificación se hizo en un entorno Linux sin esa restricción.

---

## Bloque E — Motor (Coqui → Rust)

Plan completo por fases en **[`tts/ROADMAP.md`](tts/ROADMAP.md)** (mapeo de fuentes en
[`tts/docs/coqui-mapping.md`](tts/docs/coqui-mapping.md)). Resumen y estado:

| Fase | Componente | Estado |
| --- | --- | --- |
| E0 | Setup / workspace / toolchain | ✅ esqueleto |
| E1 | `tts-core` (config · audio `.wav` · device · error) | ✅ compila + tests |
| E2 | `tts-text` (cleaners · symbols · tokenizer; fonemizador → E2b) | ✅ compila + 6 tests |
| E3 | Conversión de pesos `.pth → .safetensors` (+ manifiesto) | ✅ `convert_weights.py` |
| **E4** | **VITS inferencia** (text enc · dur · flow · HiFi-GAN · `infer`) | ✅ **compila** (candle 0.8.4); check+test+clippy verdes; SDP acotado |
| E5 | CLI end-to-end (`tts`) | ✅ **compila y corre** (`--help`, `--dry-run`); falta modelo real para audio |
| E6 | Validación / paridad con Coqui (volcados + tolerancia) | ⬜ |
| E7 | Rendimiento (RTF < 1 en CPU; GPU `cuda`/`metal` de candle) | ⬜ |
| E8 | Extensiones (espeak-ng, Tacotron2/Glow-TTS, voice cloning, training) | ⬜ |

---

## Bloque W — Integración WinX OS (nativización)

Convierte el motor `tts` en la **pila de voz del SO**. En línea con la nativización de
winx-crea / winx-mcp.

| W | Componente | Estado |
| --- | --- | --- |
| W1 | Sustituir Piper en `winx-speech` (cdylib + `WinxTtsEngine` dlopen) | 🟡 hecho; retirar Piper depende de E6 |
| W2 | Tool AKI `speech.tts` servida por el motor (text/voice/rate/pitch) | ✅ |
| W3 | Salida de audio PipeWire/ALSA + tono/velocidad + WAV en memoria | ✅ |
| W4 | Voces como `winxos-voice-<lang>.wxpkg` firmadas (script + manifest) | ✅ (falta catálogo/Store) |
| W5 | Multi-arch x86-64 + aarch64 (`.cargo/config` + CI) | 🟡 infra lista; build ARM real en CI/hardware |
| W6 | Frontera licencia MPL/MIT + privacidad (doc + auditoría deps) | ✅ |
| W7 | Fonemización es_ES/en_US (`EspeakPhonemizer` + DI) | 🟡 motor listo; falta cablearlo al tokenizer phoneme-based |
| W8 | Servicio Tier 3 (systemd) + validación (MOS/RTF, CI) | 🟡 infra lista; MOS/latencia en hardware |

### W1 — Sustituir Piper en `winx-speech` (Tier 3) 🟡
- ✅ **Hecho (2026-06-26)**: nuevo crate **`tts-capi`** (cdylib `libwinx_tts.so`, ABI C estable
  v1 en `crates/tts-capi/include/winx_tts.h`) + **`WinxTtsEngine`** en `winx-speech`
  (`daemon/src/winx_tts_engine.cpp`) que carga la `.so` con **dlopen** (misma frontera de licencia
  que Piper, ADR-0004/W6) y reproduce por PipeWire. Cableado en `main.cpp`: winx-tts **preferente**,
  **Piper/espeak-ng como fallback** (estrategia incremental hasta paridad E6).
- ⬜ **Pendiente**: paridad numérica (E6) con un checkpoint real para retirar Piper; build del
  daemon C++ completo en WSL (necesita PipeWire/clang-18). Verificado aquí: `libwinx_tts.so` compila
  + ABI ejercitada C→Rust por dlopen; `main.cpp` pasa `-fsyntax-only`.

### W2 — Tool AKI `speech.tts` servida por el motor ✅
- ✅ **Hecho (2026-06-26)**: la tool AKI `speech.tts` (proxy JSON-RPC transparente,
  `kernel/aki/src/tools/speech.rs`) reenvía `params` verbatim a `winx-speechd`, que ahora los enruta
  a `WinxTtsEngine` (winx-tts) con fallback a Piper. **Sin cambios en `kernel/aki/`** (Gate 8.3): el
  proxy ya reenvía cualquier parámetro. Params soportados extremo-a-extremo: **`text`, `voice`,
  `rate` (length_scale), `pitch`** (por resampling). Doc de la tool: `apps/winx-speech/tools/README.md`.
- Disponible para **JarWinX/ALIA** (respuestas habladas) y narración en **JarWinX Meet** (ADR-0034).
  Modelo deny-all del AKI (autorización por agente).

### W3 — Salida de audio por PipeWire ✅
- ✅ **Hecho (2026-06-26)**: `tts-core::audio` reproduce PCM por el sistema (`pw-cat`/`pw-play`/
  `aplay`/`paplay`, subproceso, sin deps nuevas; `play`/`play_with` con binario inyectable) además
  de `.wav`; `wav_bytes` (WAV en memoria para canalizar/streaming). Control de **tono** (`pitch_shift`
  por resampling) y **velocidad** (`length_scale`) cableados en la CLI (`--pitch`, `--play`) y en el
  ABI/`WinxTtsEngine` (W1). Tests verdes; clippy limpio. ponytail: phase-vocoder para mejor pitch (E8).

### W4 — Voces como `.wxpkg` ✅
- ✅ **Hecho (2026-06-26)**: `tts/tools/package_voice.sh` arma `winxos-voice-<lang>.wxpkg`
  (tar.zst reproducible: `--sort=name`, mtime/owner 0, SOURCE_DATE_EPOCH) con `manifest.toml`
  (formato `addons/*/manifest.toml`, `depends=["winx-speech"]`, `[voice]`) + `model/`
  (config+safetensors+vocab); **firma minisign** (ADR-0045, `--key`; avisa si falta). Verificado:
  `bash -n` + dry-run construyendo un `.wxpkg` desde una voz stub.
- ⬜ **Pendiente**: catálogo en `jarwinx.com/models` (ADR-0007), descarga bajo demanda desde el
  Store, y fine-tuning (E8).

### W5 — Multi-arch x86-64 + aarch64 🟡
- ✅ **Hecho (2026-06-26)**: `.cargo/config.toml` (linker cross aarch64) + CI
  `/.github/workflows/winx-tts-ci.yml` (matriz x86_64/aarch64: fmt+clippy -D warnings+build+test,
  cross con `gcc-aarch64-linux-gnu`). candle CPU es Rust puro (sin libtorch/ONNX) → cross-compila sin
  libs C++. El build x86_64 no se ve afectado por el config (verificado).
- ⬜ **Pendiente**: ejecutar el build/test aarch64 real (en CI/hardware; el sandbox no pudo bajar el
  std de aarch64) y features GPU por arch (cuda/metal).

### W6 — Licencia y privacidad ✅
- ✅ **Hecho (2026-06-26)**: doc `tts/docs/LICENCIA-Y-PRIVACIDAD.md` — frontera MPL/MIT (motor MPL
  como `.so` cargada por dlopen, aislada del binario MIT, ADR-0004) + privacidad (ADR-0003).
  **Auditoría del árbol de deps (122 crates): 0 de red, 0 de telemetría** (`getrandom`/`rand` solo
  para el RNG). Comando de auditoría reproducible incluido en el doc.

### W7 — Fonemización es_ES / en_US (paridad de voz) 🟡
- ✅ **Hecho (2026-06-26)**: `EspeakPhonemizer` real en `tts-text` (subproceso `espeak-ng -q --ipa=3
  -v <voz>`, mapeo es_ES→es / en_US→en-us…), con `CommandRunner` **inyectable** (DI) → testeable sin
  el binario (5 tests). `IdentityPhonemizer` para character-based (MVP).
- ⬜ **Pendiente**: cablear el fonemizador en el pipeline de tokenización para modelos phoneme-based
  (hoy character-based) y validar IDs vs Coqui (E2/E6); empaquetar `espeak-ng-data` con la voz.

### W8 — Servicio + validación 🟡
- ✅ **Hecho (2026-06-26)**: unit `apps/winx-speech/winx-speech.service` — Tier 3, **no bloquea boot**
  (ADR-0001; `WantedBy=default.target`, sin `Before=` de targets de arranque), hardening sin red
  (`IPAddressDeny=any`, `RestrictAddressFamilies=AF_UNIX`, `WINX_TELEMETRY=OFF`). Plan de validación
  `tts/docs/VALIDACION.md` (MOS + WER + RTF<1 + checklist de promoción) y bench `tts/tools/bench_rtf.sh`
  (RTF del CLI). CI multi-arch (W5).
- ⬜ **Pendiente**: ejecutar MOS/latencia con voz real (hardware) y promover winx-tts retirando Piper
  (depende de E6).

---

## Lo que falta (pendiente)

Casi todo lo verificable por software está hecho (E1–E5 + W1–W8 con su infraestructura).
Lo que queda **depende de insumos externos** (un modelo de voz real, hardware ARM, oyentes
para MOS) o son extensiones post-MVP. Agrupado por bloqueante:

### 🔑 Bloqueante principal: un checkpoint de voz real
Sin un `.pth`/`.safetensors` de un modelo VITS entrenado, no se puede generar audio ni medir
calidad. Esto encadena:

- **E3 (verificación de pesos)**: ejecutar `tools/convert_weights.py` sobre un checkpoint real y
  comprobar shapes contra `tensors.json` (hoy el script existe y compila, sin run real).
- **E6 (paridad numérica)**: volcar tensores intermedios de Coqui y comparar etapa a etapa
  (encoder, duraciones, `z`, waveform) dentro de tolerancia. **Es lo que habilita retirar Piper.**
- **SDP `use_sdp=true`** (TODO 4.3b): hoy devuelve error; portar el stochastic duration predictor
  (solo necesario si el modelo objetivo lo usa; el determinista ya funciona).
- **W8 — MOS/WER**: medir calidad percibida con oyentes (plan en `tts/docs/VALIDACION.md`).

### 🖥️ Bloqueante: hardware / CI
- **E7 (rendimiento)**: perfilar y medir **RTF < 1** en CPU; features GPU `cuda`/`metal` de candle.
- **W5 — build aarch64 real**: el CI y el `.cargo/config` están listos; falta ejecutarlo en un
  runner/hardware ARM (el sandbox de desarrollo no pudo bajar el std de aarch64).

### 🔌 Cableado / integración fina (software, sin bloqueante externo)
- **Compatibilidad ESP32-S3-JarWinX** (comprobada 2026-06-26, ver
  `tts/docs/COMPATIBILIDAD-ESP32S3-JarWinX.md`): el motor ya produce el WAV exacto que
  el satélite reproduce (PCM16 mono, cabecera 44 B) y la CLI tiene `--sample-rate` para el
  I2S de rate fijo. Falta **cablear el TTS del bridge/`winx-voiced` a winx-tts** (hoy apunta
  a Piper) y **fijar el rate de reproducción del firmware** para pasarlo en `--sample-rate`.
  ✅ **Cableado + firmware hechos (2026-06-26)**: `winx-voiced speak` sintetiza con winx-tts
  (`apps/winx-voiced/src/tts.rs`, 20 tests) a 22050; las **5 versiones** del sketch ESP32
  (`ESP32S3_JarWinX_Voice[_v2..v5]`) alineadas a `SAMPLE_RATE_SPK=22050` (v5 además autodetecta de
  la cabecera WAV). Coherencia con ADR-0088 comprobada (ver compat doc): la ruta del satélite encaja;
  la salida de **PC** de winx-speech va por PipeWire directo, pero ya tiene **preparado el hook**
  de política (`daemon/src/audio_policy.{h,cpp}`: consulta `audio.get_render_volume` de Audiosrv y
  aplica volumen/mute; degrada a ganancia unidad mientras Audiosrv es stub). Cuando aterrice el
  puente de Audiosrv, respeta el volumen/mute maestro sin tocar winx-speech. Opcional: método AKI
  que **retorne** el WAV (`speech.tts` solo reproduce en el PC).
- **W1 — retirar Piper**: cambiar el fallback por defecto una vez E6 dé paridad.
- **W7 — fonemización phoneme-based**: cablear `EspeakPhonemizer` en el pipeline de tokenización
  para modelos *phoneme*-based (hoy el motor character-based del MVP no lo usa) y empaquetar
  `espeak-ng-data` con la voz.
- **W4 — distribución**: catálogo de voces en `jarwinx.com/models` (ADR-0007) y descarga bajo
  demanda desde el WinX Store; firmar los `.wxpkg` con la clave real (minisign, ADR-0045).
- **Build del daemon C++ completo**: compilar `winx-speechd` con `WinxTtsEngine` en WSL (necesita
  PipeWire + clang-18); aquí solo se validó `-fsyntax-only` + el binding ABI C↔Rust por dlopen.

### 🧩 Extensiones post-MVP (E8)
- Multilingüe (`language_ids`), otras arquitecturas (Tacotron2+HiFi-GAN, Glow-TTS), voice cloning
  (XTTS/YourTTS), streaming de audio de baja latencia, pipeline de entrenamiento/fine-tuning, y
  bindings adicionales (FFI/WASM/HTTP).

---

## Orden recomendado

```
E3 (pesos) → E4 (inferencia VITS, el grueso) → E6 (paridad numérica)
   → W1 + W2 (winx-speech + tool speech.tts)        ← primer valor para el SO
   → W3 (PipeWire) → W4 + W5 (voces .wxpkg / multi-arch)
   → E7 + W7 (rendimiento / fonemización ES) → E8 + W8 (extensiones / validación)
```

## Riesgos

- **E4 es el grueso**: portar la matemática de VITS a candle y casar la convención de tensores
  PyTorch ↔ `VarBuilder` (depende de E3, el manifiesto de pesos).
- **Paridad de voz en español** depende de la fonemización (W7/E8).
- **Licencia**: MPL-2.0 (Coqui) → addon, nunca core MIT (ADR-0004).
- **Verificación**: ✅ desbloqueada — el workspace compila y los tests pasan en un host Linux
  (Rust 1.96 / candle 0.8.4). El host Windows original seguía bloqueado por la política ASR.
- **Audio real**: el mayor riesgo abierto es disponer de un **checkpoint de voz** para validar E6 y
  promover el motor (ver «Lo que falta»).

## Referencias

- Motor: [`tts/ROADMAP.md`](tts/ROADMAP.md) · [`tts/docs/architecture.md`](tts/docs/architecture.md) ·
  [`tts/docs/coqui-mapping.md`](tts/docs/coqui-mapping.md).
- ADRs: 0007 (JarWinX/voz), 0010 (AKI), 0088 (audio/PipeWire), 0034 (Meet), 0002 (multi-arch),
  0003 (privacidad), 0004 (licencias), 0045 (firma).
- App: [WinXOS-Apps-Analysis §winx-tts](../../docs/WinXOS-Apps-Analysis.md).
