# ROADMAP — Coqui TTS → Rust (motor de inferencia)

Reimplementación en **Rust** del motor de síntesis de voz de
[Coqui TTS](https://github.com/jnavarroc/TTS) (MPL 2.0) usando
[`candle`](https://github.com/huggingface/candle) como backend de tensores
(100% Rust, sin libtorch/ONNX → ejecutable autónomo).

## Decisiones de arquitectura (fijadas)

| Decisión         | Elección               | Motivo                                                 |
| ---------------- | ---------------------- | ------------------------------------------------------ |
| Backend tensores | **candle** (Rust puro) | Ejecutable standalone, sin dependencias C++            |
| Alcance MVP      | **Solo inferencia**    | Texto → `.wav`; entrenamiento en fases posteriores     |
| Primer modelo    | **VITS**               | End-to-end, no necesita vocoder separado               |
| Pesos            | `.pth` → `safetensors` | Conversión offline en Python; candle carga safetensors |

## Pipeline objetivo (VITS)

```
texto ──▶ cleaners ──▶ fonemizador ──▶ tokenizer ──▶ [ids]
   │                                                    │
   └────────────────────────────────────────────────── ▼
                                              ┌──────────────────┐
                                              │ VITS (inferencia)│
                                              │  text encoder    │
                                              │  duration pred.  │
                                              │  flow (inverso)  │
                                              │  decoder (HiFiGAN)│
                                              └──────────────────┘
                                                       │
                                                  waveform ──▶ .wav
```

---

## Estado de fases

| Fase | Nombre                         | Estado      |
| ---- | ------------------------------ | ----------- |
| 0    | Setup y tooling                | 🟡 En curso |
| 1    | Fundamentos (`tts-core`)       | ✅ config/audio(+reproducción PCM)/device/error + tests |
| 2    | Frontend de texto (`tts-text`) | ✅ cleaners/symbols/tokenizer + fonemizador (cablear E2b) |
| 3    | Conversión de pesos            | ✅ `convert_weights.py` (sintaxis OK; falta run vs checkpoint) |
| 4    | VITS inferencia (`tts-models`) | ✅ **compila** (candle 0.8.4, `cargo check`/`clippy` limpios en host Linux); `use_sdp=true` aún acotado (TODO 4.3b) |
| 5    | CLI end-to-end (`tts-cli`)     | ✅ **compila y corre** (`tts --help`, `--dry-run` texto→IDs OK); falta `.safetensors` real para audio |
| 6    | Validación / paridad con Coqui | ⬜ Pendiente |
| 7    | Rendimiento                    | ⬜ Pendiente |
| 8    | Extensiones                    | ⬜ Pendiente |

Leyenda: ⬜ pendiente · 🟡 en curso · ✅ hecho

---

## Fase 0 — Setup y tooling

**Objetivo:** workspace compilable y entorno reproducible.

- [x] Estructura de workspace (`crates/`, `docs/`, `tools/`, `models/`).

- [x] `Cargo.toml` workspace con dependencias compartidas.

- [x] `.gitignore`, `rust-toolchain.toml`.

- [x] Rust disponible: `C:\Dell\Datos\rust-1.96.0-i686-pc-windows-gnu`
  
      (target **i686 / GNU**; linker `ld.exe` self-contained + `C:\Dell\Datos\MinGW`).

- [x] `cargo build` del workspace OK — verificado en host Linux (Rust 1.96 / candle 0.8.4, 2026-06-26).

- [ ] CI mínima (`fmt` + `clippy` + `build`) — opcional, fase posterior.

**Criterio de aceptación:** `cargo build --workspace` compila el esqueleto.

> ⚠️ **Restricción del entorno (importante):** la máquina **bloquea la ejecución
> de cualquier `.exe` recién compilado** (política/AV por reputación; `rustc.exe`
> está whitelisteado pero un binario nuevo no). Consecuencias:
> 
> - `cargo build` **falla** al ejecutar *build-scripts* (`build.rs`) de las deps.
> - El propio `tts.exe` final **no se puede ejecutar aquí**.
> 
> **No es un problema del código.** Estrategia de trabajo en esta máquina:
> 
> - Verificación = **typecheck sin ejecutar**: `rustc --emit=metadata` (exit 0 = ok)
>   para módulos *std-only*. ✅ comprobado que funciona.
> - El build completo y la ejecución se hacen en una **máquina sin esa política**
>   (o tras whitelistear el binario / target dir), p. ej. target nativo
>   `x86_64-pc-windows-msvc` con Visual Studio Build Tools.

### Recordatorio de entorno (cómo usar Rust en esta máquina)

```powershell
$root='C:\Dell\Datos\rust-1.96.0-i686-pc-windows-gnu'
$env:PATH = "$root\rustc\bin;$root\cargo\bin;C:\Dell\Datos\MinGW\bin;$env:PATH"
# typecheck de un módulo std-only sin ejecutar nada:
rustc --crate-type=lib --emit=metadata ruta\al\modulo.rs -o $env:TEMP\m.rmeta
```

---

## Fase 1 — Fundamentos (`tts-core`)

**Objetivo:** tipos base, configuración y E/S de audio.

Mapea a Coqui: `TTS/config/`, `TTS/utils/audio/`, `TTS/tts/utils/`.

- [ ] `error.rs` — enum de errores con `thiserror`.

- [ ] `config.rs` — deserialización de `config.json` de Coqui (`AudioConfig`,
  
      `VitsConfig`, `CharactersConfig`) con `serde`.

- [ ] `audio/io.rs` — escritura `.wav` con `hound`; normalización/clipping.

- [ ] `audio/stft.rs` — STFT/mel (necesario para validación y futuros vocoders;
  
      no estrictamente para VITS puro).

- [ ] `device.rs` — selección CPU / CUDA / Metal.

- [ ] Tests unitarios: round-trip de config y de wav.

**Criterio de aceptación:** carga un `config.json` real de un modelo VITS de
Coqui y escribe un `.wav` de prueba (silencio/seno).

---

## Fase 2 — Frontend de texto (`tts-text`)

**Objetivo:** texto → secuencia de IDs idéntica a Coqui.

Mapea a Coqui: `TTS/tts/utils/text/` (`tokenizer.py`, `characters.py`,
`cleaners.py`, `phonemizers/`).

- [ ] `symbols.rs` — conjunto de símbolos/caracteres y mapa símbolo↔id.

- [ ] `cleaners.rs` — normalización: minúsculas, expansión de números,
  
      abreviaturas, espacios (portar los cleaners usados por el modelo objetivo).

- [ ] `tokenizer.rs` — `text_to_ids`, manejo de BOS/EOS, `blank` (interpolado).

- [x] `phonemizer/` — interfaz `Phonemizer` (+ `EspeakPhonemizer` subprocess con runner DI, 5 tests):
  
      - [x] **Decidido:** binding a `espeak-ng` (subproceso `-q --ipa=3 -v <voz>`),
        runner inyectable para tests. G2P propio queda para E8 si se quiere sin dep.
      - [x] MVP: modelo **character-based** (sin espeak); fonemizador disponible
        para phoneme-based. **Pendiente (E2b):** cablearlo al tokenizer + validar IDs.

- [ ] Tests: comparar IDs generados contra los de Coqui para frases fijas.

**Criterio de aceptación:** para un set de frases, los IDs coinciden con los que
produce el tokenizer de Coqui (volcados a JSON desde Python).

---

## Fase 3 — Conversión de pesos (`tools/convert_weights.py`)

**Objetivo:** `.pth` (PyTorch) → `.safetensors` (carga directa en candle).

- [x] Script Python que carga el checkpoint de Coqui y exporta (`tools/convert_weights.py`):
  
      - [x] `model.safetensors` con los tensores del generador (descarta discriminadores y
        posterior encoder); **fusiona `weight_norm`** (esquema clásico y `parametrizations`).
      - [x] `config.json` copiado.
      - [x] `tensors.json` — manifiesto de nombres y shapes.
      - [x] `vocab.json` derivado de `characters` (validar contra el modelo).

- [x] Convención de nombres PyTorch → candle `VarBuilder` documentada (`docs/coqui-mapping.md`).

- [ ] Verificación: re-cargar el safetensors y comprobar shapes (requiere `torch` + checkpoint).

**Criterio de aceptación:** se genera `model.safetensors` y un manifiesto con
los tensores necesarios para inferencia VITS.

---

## Fase 4 — VITS inferencia (`tts-models`)

**Objetivo:** el modelo completo de inferencia en candle.

Mapea a Coqui: `TTS/tts/models/vits.py`, `TTS/tts/layers/vits/`,
`TTS/tts/layers/glow_tts/`, `TTS/vocoder/models/hifigan_generator.py`.

> Solo camino de **inferencia** (`infer`): NO se porta posterior encoder,
> discriminadores ni el cálculo de losses.

> ✅ **Estado: VERIFICADO (2026-06-26).** Todo el camino de inferencia compila contra candle
> 0.8.4 en un host Linux (Rust 1.96): `layers.rs`, `text_encoder`, `duration_predictor`
> (determinista), `flow`, `decoder` (HiFi-GAN) y `Vits::infer`. `cargo check`, `cargo test`
> (12 tests verdes) y `cargo clippy` (0 warnings) pasan en el workspace completo. Fixes
> aplicados al pulir el draft: `ConvTranspose1dConfig.groups` (campo nuevo en candle 0.8.4),
> `serde_json` declarado en `tts-cli`, `Vocabulary::set_specials` para marcar blank/pad al
> cargar `vocab.json`, y limpieza de `..Default::default()` redundante. El SDP (`use_sdp=true`)
> sigue acotado (TODO 4.3b, devuelve error) — el predictor determinista sí funciona.

- [x] **4.0 — Núcleo numérico std-only** (`crates/tts-models/src/ops.rs`):
  
      `durations_from_logw`, `generate_path` (alineación monotónica), `gaussian_noise`
      (RNG reproducible para `noise_scale`). Verificado con `rustc --emit=metadata`
      (lib + tests, exit 0). Lo consumen las capas candle de abajo.

- [x] **4.1 — Capas base** (`layers/`): conv1d, LayerNorm, embeddings,
  
      activaciones; helpers de máscara de secuencia.

- [x] **4.2 — Text Encoder** (Transformer relativo de Glow-TTS):
  
      `RelativePositionTransformer`, proyección a `m_p`, `logs_p`.

- [~] **4.3 — Stochastic Duration Predictor** (o `DurationPredictor`
  
      determinista según config) — incluye los flows de duración.

- [x] **4.4 — Flow** (`ResidualCouplingBlocks`) en modo **inverso** (inference).

- [x] **4.5 — Decoder / Generator** (HiFi-GAN): upsampling + ResBlocks → waveform.

- [x] **4.6 — Ensamblado `Vits::infer`**:
  
      length regulator (expandir por duraciones), `path`/alineación monotónica,
      muestreo de `z`, flow inverso, decoder → audio.

- [ ] **4.7 — Multi-speaker / speaker embedding** (si el modelo lo tiene).

- [ ] Tests por capa: comparar salida intermedia vs volcado de Coqui (tolerancia).

**Criterio de aceptación:** dado el mismo input y semilla, la waveform generada
coincide con Coqui dentro de tolerancia numérica (ver Fase 6).

---

## Fase 5 — CLI end-to-end (`tts-cli`)

**Objetivo:** binario usable.

- [ ] `clap`: `--text`, `--model-dir`, `--out`, `--speaker`, `--device`,
  
      `--length-scale`, `--noise-scale`, `--seed`.

- [ ] Orquestación: cargar config+pesos → texto→ids → `Vits::infer` → `.wav`.

- [ ] Modo `--list-speakers`, lectura de texto desde stdin/fichero.

- [ ] Logging con `tracing` (tiempos por etapa).

**Criterio de aceptación:**
`tts --text "hello world" --model-dir models/vits-ljspeech --out out.wav`
produce un wav audible.

---

## Fase 6 — Validación / paridad con Coqui

**Objetivo:** confianza numérica de que la traducción es correcta.

- [ ] Script Python que vuelca tensores intermedios de Coqui (encoder out,
  
      duraciones, z, waveform) a `.npy`/`.safetensors` para frases fijas.

- [ ] Test de integración Rust que compara cada etapa contra esos volcados.

- [ ] Métricas: error relativo máximo, MCD entre audios, inspección espectral.

- [ ] Documentar fuentes de divergencia (orden de ops, RNG, fp32 vs fp64).

**Criterio de aceptación:** error por etapa por debajo de tolerancia acordada;
audio percibido equivalente.

---

## Fase 7 — Rendimiento

- [ ] Perfilado (CPU): identificar cuellos (STFT, convs, flow).
- [ ] Aceleración GPU (feature `cuda` / `metal` de candle).
- [ ] Cuantización / fp16 donde aplique.
- [ ] Benchmark RTF (real-time factor) vs Coqui.

**Criterio de aceptación:** RTF documentado; objetivo RTF < 1 en CPU para frases cortas.

---

## Fase 8 — Extensiones (post-MVP)

- [~] Fonemizador espeak-ng implementado (`EspeakPhonemizer`); falta cablearlo al tokenizer
      phoneme-based y empaquetar `espeak-ng-data` con la voz (W7).
- [ ] Multilingüe (`language_ids`).
- [ ] Otras arquitecturas: **Tacotron2 + HiFi-GAN**, **Glow-TTS**.
- [ ] Voice cloning (XTTS / YourTTS) — speaker encoder.
- [ ] Streaming de audio.
- [ ] Pipeline de entrenamiento/fine-tuning (gran esfuerzo; fuera del MVP).
- [ ] Bindings (FFI / WASM / servidor HTTP).

---

## Crates del workspace

| Crate        | Responsabilidad                                  |
| ------------ | ------------------------------------------------ |
| `tts-core`   | Config, errores, audio I/O, STFT/mel, device     |
| `tts-text`   | Cleaners, símbolos, tokenizer, fonemizador       |
| `tts-models` | Capas y modelos (VITS; luego Tacotron2/Glow-TTS) |
| `tts-cli`    | Binario `tts` (orquestación CLI)                 |

## Riesgos y notas

- **Fonemización:** la paridad exacta con modelos phoneme-based depende de
  `espeak-ng`. Mitigación: empezar por un modelo character-based.
- **Convención de nombres de tensores:** PyTorch ≠ candle `VarBuilder`; el
  manifiesto de la Fase 3 es clave.
- **RNG:** VITS usa muestreo (`noise_scale`). Para paridad determinista hay que
  fijar y replicar el generador; en uso normal basta con semilla configurable.
- **Versiones de candle:** API aún en evolución; fijar versión y revisar en build.
