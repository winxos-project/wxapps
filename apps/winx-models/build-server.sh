#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 WinX OS Project Contributors
#
# build-server.sh — compila `winx-llama-server` (llama.cpp vanilla, CPU) para WinX.
#
# Opción B (ADR-0099 addendum): runtime LLM = llama.cpp llama-server + shim WinX
# Ollama-API (`winx-models-serve`). Aquí solo se compila el server VANILLA; la
# "personalización WinX" (API Ollama, loopback, branding) vive en el shim, no en un
# fork C++ — así el server sigue el upstream sin deuda de mantenimiento.
#
# Salida: out/winx-llama-server (binario). La ISO lo estagea a /usr/bin/.
set -euo pipefail

REPO_ROOT="${REPO_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
SRC="${LLAMACPP_SRC:-${REPO_ROOT}/repos/llama.cpp}"
OUT="${OUT_DIR:-${REPO_ROOT}/out}"
BUILD="${SRC}/build-winx"

[[ -d "$SRC" ]] || { echo "build-server: falta ${SRC} (repos/llama.cpp)" >&2; exit 1; }
command -v cmake >/dev/null || { echo "build-server: cmake no instalado" >&2; exit 1; }

echo "[winx-models] configurando llama.cpp (CPU, sin curl/webui)..."
cmake -B "$BUILD" -S "$SRC" \
    -DCMAKE_BUILD_TYPE=Release \
    -DBUILD_SHARED_LIBS=OFF \
    -DGGML_NATIVE=OFF \
    -DLLAMA_CURL=OFF \
    -DLLAMA_BUILD_TESTS=OFF \
    -DLLAMA_BUILD_EXAMPLES=OFF \
    -DLLAMA_BUILD_UI=OFF >/dev/null

echo "[winx-models] compilando llama-server..."
cmake --build "$BUILD" --target llama-server -j"$(nproc)"

BIN="$(find "$BUILD" -name llama-server -type f | head -1)"
[[ -n "$BIN" ]] || { echo "build-server: no se produjo llama-server" >&2; exit 1; }

mkdir -p "$OUT"
install -m0755 "$BIN" "$OUT/winx-llama-server"
echo "[winx-models] listo: $OUT/winx-llama-server ($(du -h "$OUT/winx-llama-server" | cut -f1))"
