# Mapeo Coqui (Python) → Rust

Tabla de correspondencias entre el código fuente de
[`jnavarroc/TTS`](https://github.com/jnavarroc/TTS) y los módulos Rust de este
proyecto. Solo se cubre el **camino de inferencia VITS**.

> Rutas de Coqui aproximadas (pueden variar según el fork/versión). Verificar
> contra el árbol real del repo al portar cada pieza.

## Texto (`tts-text`)

| Coqui (Python)                              | Rust (`tts-text`)       | Notas                                     |
| ------------------------------------------- | ----------------------- | ----------------------------------------- |
| `TTS/tts/utils/text/tokenizer.py`           | `tokenizer.rs`          | `text_to_ids`, blank intercalado, BOS/EOS |
| `TTS/tts/utils/text/characters.py`          | `symbols.rs`            | `BaseCharacters`/`Vocabulary`: símbolo↔id |
| `TTS/tts/utils/text/cleaners.py`            | `cleaners.rs`           | `phoneme_cleaners`, `english_cleaners`, … |
| `TTS/tts/utils/text/english/number_norm.py` | `cleaners.rs` (números) | expansión de números/monedas              |
| `TTS/tts/utils/text/phonemizers/`           | `phonemizer/`           | espeak-ng / gruut (Fase 8)                |

## Modelo VITS (`tts-models`)

| Coqui (Python)                                                | Rust (`tts-models`)            | Inferencia                |
| ------------------------------------------------------------- | ------------------------------ |:-------------------------:|
| `TTS/tts/models/vits.py` :: `Vits.inference`                  | `vits/mod.rs` :: `Vits::infer` | ✅                         |
| `TTS/tts/layers/vits/networks.py` :: `TextEncoder`            | `vits/text_encoder.rs`         | ✅                         |
| `TTS/tts/layers/glow_tts/transformer.py`                      | `vits/text_encoder.rs`         | ✅ (attn relativa)         |
| `TTS/tts/layers/vits/stochastic_duration_predictor.py`        | `vits/duration_predictor.rs`   | ✅                         |
| `TTS/tts/layers/glow_tts/duration_predictor.py`               | `vits/duration_predictor.rs`   | ✅ (variante determinista) |
| `TTS/tts/layers/vits/networks.py` :: `ResidualCouplingBlocks` | `vits/flow.rs`                 | ✅ (reverse)               |
| `TTS/tts/layers/generic/normalization.py`                     | `layers/norm.rs`               | ✅                         |
| `TTS/tts/layers/generic/wavenet.py` (`WN`)                    | `layers/wavenet.rs`            | ✅ (usado en flow/dp)      |
| `TTS/vocoder/models/hifigan_generator.py`                     | `vits/decoder.rs`              | ✅ (generator)             |
| `TTS/tts/layers/vits/networks.py` :: `PosteriorEncoder`       | —                              | ❌ solo training           |
| `TTS/tts/layers/vits/discriminator.py`                        | —                              | ❌ solo training           |

## Configuración (`tts-core`)

| Coqui (Python)                                     | Rust (`tts-core::config`) | Notas                                        |
| -------------------------------------------------- | ------------------------- | -------------------------------------------- |
| `TTS/tts/configs/vits_config.py`                   | `VitsConfig`              | hiperparámetros del modelo                   |
| `TTS/config/shared_configs.py` (`BaseAudioConfig`) | `AudioConfig`             | sample_rate, hop, win, n_fft, n_mels         |
| `model_args` dentro de `config.json`               | `VitsArgs`                | dims, capas, flags (sdp, multi-speaker)      |
| `characters` dentro de `config.json`               | `CharactersConfig`        | conjunto de símbolos y caracteres especiales |

## Convención de nombres de tensores

candle `VarBuilder` accede por ruta jerárquica con `/` o `.`. El script de
conversión preserva los nombres del `state_dict` de PyTorch. Ejemplos típicos:

| PyTorch `state_dict` (Coqui)                       | Ruta en `VarBuilder`            |
| -------------------------------------------------- | ------------------------------- |
| `text_encoder.emb.weight`                          | `text_encoder.emb.weight`       |
| `text_encoder.encoder.attn_layers.0.conv_q.weight` | idéntico                        |
| `flow.flows.0.enc.in_layers.0.weight`              | idéntico                        |
| `waveform_decoder.ups.0.weight`                    | `waveform_decoder.ups.0.weight` |
| `duration_predictor.*`                             | idéntico                        |

> Algunas capas en PyTorch usan `weight_norm` (pesos `*_g` / `*_v`). En
> inferencia conviene **fusionar** `weight_norm` a un único `weight` durante la
> conversión (`torch.nn.utils.remove_weight_norm`) para simplificar el port.

## Estrategia de portado (orden recomendado)

1. Config + audio I/O → poder cargar `config.json` y escribir `.wav`.
2. Tokenizer character-based → IDs idénticos a Coqui.
3. Conversión de pesos → `model.safetensors` + manifiesto.
4. Capas base (conv1d, norm, WN) con tests contra volcados de Coqui.
5. Text encoder → comparar `m_p`, `logs_p`.
6. Duration predictor → comparar duraciones.
7. Flow inverso → comparar `z`.
8. Decoder HiFi-GAN → waveform.
9. Ensamblado `infer` + CLI.
