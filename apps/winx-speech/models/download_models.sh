#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 WinX OS Project Contributors
#
# download_models.sh — descarga los modelos de voz para winx-speech.
#
# Los modelos NO se incluyen en el repositorio git.  Este script los descarga
# desde las fuentes oficiales (Hugging Face / piper-samples) y los deja en
# este directorio.
#
# Uso:
#   ./download_models.sh [--stt-only] [--tts-only] [--lang es_ES|en_US]
#
# Modelos descargados por defecto:
#   STT: ggml-base.en.bin  (whisper.cpp base model, ~142 MB)
#   TTS: es_ES-mls-medium  (piper, ~70 MB)  +  en_US-libritts-high (~80 MB)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Directorio canónico de modelos del sistema instalado (persistente, escribible).
# El servicio winx-speech.service apunta aquí. En repo/dev usa el dir del script;
# overridable con WINX_SPEECH_MODEL_DIR. Cuando el script se instala en
# /usr/local/bin (winx-speech-models), descarga a /var/lib/winx/speech/models.
if [[ -n "${WINX_SPEECH_MODEL_DIR:-}" ]]; then
    MODEL_DIR="$WINX_SPEECH_MODEL_DIR"
elif [[ "$SCRIPT_DIR" == "/usr/local/bin" || -d /var/lib/winx/speech ]]; then
    MODEL_DIR="/var/lib/winx/speech/models"
else
    MODEL_DIR="$SCRIPT_DIR"
fi
mkdir -p "$MODEL_DIR"

STT_ONLY=0
TTS_ONLY=0
LANG=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --stt-only) STT_ONLY=1 ;;
        --tts-only) TTS_ONLY=1 ;;
        --lang)     LANG="$2"; shift ;;
        *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
    shift
done

download() {
    local url="$1" dest="$2" want_sha="${3:-}"
    if [[ -f "$dest" ]]; then
        echo "  [skip] $(basename "$dest") already exists"
        return
    fi
    echo "  [get]  $url"
    curl -fsSL --progress-bar -o "$dest" "$url"
    # Verificación de integridad (fail-closed) si el manifest trae el sha256.
    # Sin hash declarado, avisa pero no bloquea (privacidad/robustez: nunca sirve
    # un modelo alterado; ADR-0003 espíritu verify-then-trust).
    if [[ -n "$want_sha" ]]; then
        local got
        got="$(sha256sum "$dest" | awk '{print $1}')"
        if [[ "$got" != "$want_sha" ]]; then
            echo "  [ERR]  sha256 mismatch en $(basename "$dest")" >&2
            echo "         esperado=$want_sha obtenido=$got" >&2
            rm -f "$dest"
            exit 1
        fi
        echo "  [ok]   sha256 verificado"
    else
        echo "  [warn] sin sha256 en el manifest — descarga sin verificar"
    fi
}

# ---------------------------------------------------------------------------
# STT models (whisper.cpp GGUF)
# ---------------------------------------------------------------------------
if [[ $TTS_ONLY -eq 0 ]]; then
    echo "=== Downloading STT models (whisper.cpp) ==="
    BASE_URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main"
    download "$BASE_URL/ggml-base.en.bin"    "$MODEL_DIR/ggml-base.en.bin"
    # TODO(@winx-speech): add ggml-small.en and multilingual variants
fi

# ---------------------------------------------------------------------------
# TTS models (piper)
# ---------------------------------------------------------------------------
if [[ $STT_ONLY -eq 0 ]]; then
    echo "=== Downloading TTS models (piper) ==="
    PIPER_BASE="https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0"

    if [[ -z "$LANG" || "$LANG" == "es_ES" ]]; then
        download "$PIPER_BASE/es/es_ES/mls/medium/es_ES-mls-medium.onnx"         "$MODEL_DIR/es_ES-mls-medium.onnx"
        download "$PIPER_BASE/es/es_ES/mls/medium/es_ES-mls-medium.onnx.json"    "$MODEL_DIR/es_ES-mls-medium.onnx.json"
    fi

    if [[ -z "$LANG" || "$LANG" == "en_US" ]]; then
        download "$PIPER_BASE/en/en_US/libritts/high/en_US-libritts-high.onnx"       "$MODEL_DIR/en_US-libritts-high.onnx"
        download "$PIPER_BASE/en/en_US/libritts/high/en_US-libritts-high.onnx.json"  "$MODEL_DIR/en_US-libritts-high.onnx.json"
    fi
fi

echo "=== Done. Models in $MODEL_DIR ==="
