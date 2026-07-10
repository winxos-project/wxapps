# winx-speech/engines/piper/

Submódulo git apuntando a `rhasspy/piper1-gpl` (fork GPL 3.0 con C API).

> **Licencia**: GPL 3.0 — enlazado **dinámicamente** (`libpiper.so`).
> Ver política en `.github/PROJECT-GUIDELINES.md §6.4`.

## Setup

```bash
git submodule add --depth 1 https://github.com/rhasspy/piper1-gpl engines/piper
git submodule update --init engines/piper
```

O usar el repo clonado en `repos/piper1-gpl/`.

## Build

```bash
cd engines/piper
cmake -B build -DCMAKE_BUILD_TYPE=Release -DPIPER_SHARED=ON
cmake --build build -j$(nproc)
# Produce: build/libpiper.so + build/piper (CLI)
```

## Modelos

Los modelos `.onnx` + `.json` se descargan en `models/` mediante
`models/download_models.sh`. No se incluyen en el repositorio.
