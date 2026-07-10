# winx-speech/engines/whisper.cpp/

Submódulo git apuntando a `ggml-org/whisper.cpp`.

## Setup

```bash
git submodule add --depth 1 https://github.com/ggml-org/whisper.cpp engines/whisper.cpp
git submodule update --init engines/whisper.cpp
```

O si ya existe en el repo principal:

```bash
# El repo clonado está en repos/whisper.cpp (fetch-phase8)
ln -s ../../../../repos/whisper.cpp upstream  # alternativa sin submódulo
```

## Versión pinneada

whisper.cpp **v1.7.x** o superior (GGUF nativo).

## Build notes

- Se compila como biblioteca estática (`libwhisper.a`) o como objeto.
- Requiere backend GGML con soporte CUDA/Metal/CPU según plataforma.
- Para WinX: backend CPU obligatorio; CUDA/Vulkan opcionales como `.wxpkg`.
