# Arquitectura

Motor de inferencia TTS en Rust sobre `candle`. Diseño en capas, un crate por
responsabilidad, todo orquestado por el binario `tts`.

```
┌─────────────────────────────────────────────────────────────┐
│                          tts-cli (bin)                       │
│   parseo CLI · carga modelo · orquesta pipeline · escribe wav│
└───────────────┬─────────────────────────────┬───────────────┘
                │                             │
        ┌───────▼────────┐           ┌────────▼─────────┐
        │   tts-text     │           │   tts-models     │
        │ cleaners       │  ids ──▶  │ VITS (infer)     │
        │ symbols        │           │  text encoder    │
        │ tokenizer      │           │  duration pred.  │
        │ phonemizer     │           │  flow (inverso)  │
        └───────┬────────┘           │  decoder/HiFiGAN │
                │                     └────────┬─────────┘
                └──────────┬───────────────────┘
                           │
                   ┌───────▼────────┐
                   │   tts-core     │
                   │ config (serde) │
                   │ error          │
                   │ audio (wav)    │
                   │ stft / mel     │
                   │ device         │
                   └────────────────┘
                           │
                   ┌───────▼────────┐
                   │ candle-core/nn │  (tensores, autograd off, VarBuilder)
                   └────────────────┘
```

## Flujo de datos (inferencia VITS)

1. **Texto** → `tts-text::cleaners` normaliza (números, abreviaturas, espacios).
2. → `tts-text::phonemizer` (opcional; solo modelos phoneme-based).
3. → `tts-text::tokenizer` produce `Vec<i64>` de IDs (+ blanks, BOS/EOS).
4. **IDs** → `tts-models::Vits::infer`:
   - *Text encoder*: embedding + transformer relativo → `m_p`, `logs_p`, máscara.
   - *Duration predictor*: predice duraciones por token → longitudes.
   - *Length regulator*: expande `m_p`/`logs_p` a longitud de frames.
   - *Sampling*: `z_p = m_p + exp(logs_p) * noise * noise_scale`.
   - *Flow inverso*: `z = flow.reverse(z_p)`.
   - *Decoder (HiFi-GAN)*: `z` → waveform.
5. **Waveform** (`Tensor` f32, [-1,1]) → `tts-core::audio` → `.wav` (PCM16).

## Por qué candle

- 100% Rust → un único `.exe` sin libtorch/ONNX.
- `VarBuilder` carga `safetensors` con nombres jerárquicos (mapeables a PyTorch).
- Soporta CPU y, por features, CUDA/Metal.
- Inferencia sin autograd: solo forward.

## Carga de pesos

Coqui guarda checkpoints `.pth` (PyTorch). candle no lee `.pth` directamente, así
que se convierten **offline** a `safetensors` con `tools/convert_weights.py`.
El `VarBuilder` de candle accede a los tensores por ruta (`enc_p.emb.weight`, …);
el script preserva esos nombres para que el mapeo sea 1:1. Ver
[`coqui-mapping.md`](coqui-mapping.md).

## Decisiones y límites del MVP

- Solo **forward / inferencia**. No se portan posterior encoder, discriminadores
  ni losses (solo se usan en entrenamiento).
- Primer objetivo: **VITS** (end-to-end, sin vocoder externo).
- Fonemización: arrancar con un modelo **character-based** para evitar `espeak-ng`;
  el fonemizador completo es Fase 8.
- Determinismo: el muestreo depende de un RNG con semilla configurable
  (`--seed`); la paridad bit-a-bit con Coqui requiere replicar su RNG (Fase 6).

## Entorno de build (esta máquina)

La máquina bloquea ejecutar binarios recién compilados (política/AV), lo que
impide `cargo build` completo (build-scripts) y ejecutar el `tts.exe` aquí.
Verificación local = `rustc --emit=metadata` (typecheck, no ejecuta). El build y
run reales se hacen en una máquina sin esa restricción. Ver `ROADMAP.md` (Fase 0).
