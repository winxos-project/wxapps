# Coqui TTS → Rust

Reimplementación en **Rust** del motor de síntesis de voz de
[Coqui TTS — fork `jnavarroc/TTS`](https://github.com/jnavarroc/TTS) (MPL 2.0),
usando [`candle`](https://github.com/huggingface/candle) como backend de tensores
(100% Rust, sin libtorch/ONNX) para producir un **ejecutable autónomo**.

> Lee el código del repositorio Coqui (Python) y lo traduce a Rust para
> implementar el motor como ejecutable.

## Alcance (MVP)

- **Solo inferencia**: texto → `.wav`.
- **Primer modelo**: **VITS** (end-to-end, sin vocoder externo).
- **Pesos**: checkpoints `.pth` de Coqui convertidos a `safetensors`.

El plan completo (8 fases) está en [ROADMAP.md](ROADMAP.md).

## Estructura

```
tts/
├── Cargo.toml            workspace
├── ROADMAP.md            plan detallado por fases
├── docs/
│   ├── architecture.md   diseño en capas y flujo de datos
│   └── coqui-mapping.md  correspondencia Python (Coqui) → Rust
├── crates/
│   ├── tts-core/         config, errores, audio I/O, device
│   ├── tts-text/         cleaners, símbolos, tokenizer, fonemizador
│   ├── tts-models/       VITS (inferencia) sobre candle   [esqueleto]
│   └── tts-cli/          binario `tts` (orquestación)
├── tools/
│   ├── convert_weights.py  .pth (PyTorch) → model.safetensors
│   └── requirements.txt
└── models/               modelos convertidos (gitignored)
```

## Estado

| Componente   | Estado                                            |
| ------------ | ------------------------------------------------- |
| `tts-core`   | implementado (config, audio, device, errores)     |
| `tts-text`   | implementado y typechequeado (cleaners/tokenizer) |
| `tts-models` | **esqueleto** VITS (Fase 4 pendiente)             |
| `tts-cli`    | orquestación completa (depende de `tts-models`)   |
| conversión   | `convert_weights.py` funcional                    |

## Build y uso

> ⚠️ **Entorno actual:** esta máquina bloquea la ejecución de binarios recién
> compilados (política/AV), lo que impide `cargo build` (build-scripts) y correr
> el `.exe`. El build/ejecución reales se hacen en una máquina sin esa
> restricción. Detalles en [ROADMAP.md](ROADMAP.md) (Fase 0).

```powershell
# Rust local de esta máquina:
$root='C:\Dell\Datos\rust-1.96.0-i686-pc-windows-gnu'
$env:PATH = "$root\rustc\bin;$root\cargo\bin;C:\Dell\Datos\MinGW\bin;$env:PATH"

# 1) Convertir pesos de Coqui (.pth -> safetensors)
python tools/convert_weights.py --checkpoint model.pth --config config.json --out-dir models/vits-ljspeech

# 2) Build (en máquina sin la restricción de ejecución)
cargo build --release

# 3) Sintetizar
.\target\release\tts --model-dir models/vits-ljspeech --text "hello world" --out out.wav

# Validar solo el frontend de texto (sin modelo):
.\target\release\tts --model-dir models/vits-ljspeech --text "hello" --dry-run
```

## Licencia

Trabajo derivado de Coqui TTS — **MPL 2.0**.
