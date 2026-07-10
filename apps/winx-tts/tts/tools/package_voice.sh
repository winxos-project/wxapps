#!/usr/bin/env bash
# SPDX-License-Identifier: MPL-2.0
# Copyright (c) 2026 WinX OS Project Contributors
#
# package_voice.sh — empaqueta una voz winx-tts como winxos-voice-<lang>.wxpkg
# firmado (ROADMAP winx-tts W4; firma minisign, ADR-0045; reproducible ADR-0045).
#
# El .wxpkg es un tar.zst con:
#   manifest.toml            (metadatos del addon, formato addons/*/manifest.toml)
#   model/config.json        (config Coqui)
#   model/model.safetensors  (pesos del generador)
#   model/vocab.json         (vocabulario, opcional pero recomendado)
#
# Uso:
#   package_voice.sh --voice-dir DIR --lang es_ES [--name es_ES-mls-medium] \
#                    [--version 1.0.0] [--out-dir OUT] [--key release.key] [--no-sign]
#
# DIR debe contener config.json + model.safetensors (+ vocab.json).
set -euo pipefail

VOICE_DIR="" LANG_CODE="" VOICE_NAME="" VERSION="1.0.0" OUT_DIR="." KEY="" SIGN=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --voice-dir) VOICE_DIR="$2"; shift 2;;
    --lang)      LANG_CODE="$2"; shift 2;;
    --name)      VOICE_NAME="$2"; shift 2;;
    --version)   VERSION="$2"; shift 2;;
    --out-dir)   OUT_DIR="$2"; shift 2;;
    --key)       KEY="$2"; shift 2;;
    --no-sign)   SIGN=0; shift;;
    -h|--help)   sed -n '2,20p' "$0"; exit 0;;
    *) echo "arg desconocido: $1" >&2; exit 2;;
  esac
done

[[ -n "$VOICE_DIR" && -n "$LANG_CODE" ]] || { echo "faltan --voice-dir y --lang" >&2; exit 2; }
[[ -f "$VOICE_DIR/config.json" ]] || { echo "no existe $VOICE_DIR/config.json" >&2; exit 1; }
[[ -f "$VOICE_DIR/model.safetensors" ]] || { echo "no existe $VOICE_DIR/model.safetensors" >&2; exit 1; }
[[ -n "$VOICE_NAME" ]] || VOICE_NAME="$LANG_CODE"

PKG="winxos-voice-${LANG_CODE}"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/$PKG/model"

cp "$VOICE_DIR/config.json"       "$STAGE/$PKG/model/config.json"
cp "$VOICE_DIR/model.safetensors" "$STAGE/$PKG/model/model.safetensors"
[[ -f "$VOICE_DIR/vocab.json" ]] && cp "$VOICE_DIR/vocab.json" "$STAGE/$PKG/model/vocab.json"

# Manifest (formato addons/*/manifest.toml). Voz = addon Tier 4, sin binarios.
cat > "$STAGE/$PKG/manifest.toml" <<MANIFEST
name = "$PKG"
version = "$VERSION"
arch = "all"
license = "MPL-2.0"
depends = ["winx-speech"]
provides = ["voice:$VOICE_NAME"]
mcp-tools = []

# Voz neural para winx-tts (motor VITS/candle). 100% local (ADR-0003).
# lang = "$LANG_CODE"
[voice]
engine = "winx-tts"
lang = "$LANG_CODE"
name = "$VOICE_NAME"
model = "model/"

[install]
target = "/usr/share/winx/voices/$VOICE_NAME"
MANIFEST

mkdir -p "$OUT_DIR"
OUT="$OUT_DIR/${PKG}_${VERSION}_all.wxpkg"

# Reproducible: orden estable, mtime fijo, sin metadatos de owner (ADR-0045).
TAR_OPTS=(--sort=name --owner=0 --group=0 --numeric-owner
          --mtime="@${SOURCE_DATE_EPOCH:-0}")
COMP="gzip"; EXT="gz"
if command -v zstd >/dev/null 2>&1; then COMP="zstd"; EXT="zst"; fi

if [[ "$COMP" == "zstd" ]]; then
  tar "${TAR_OPTS[@]}" -C "$STAGE" -cf - "$PKG" | zstd -q -19 -o "$OUT" -f
else
  tar "${TAR_OPTS[@]}" -C "$STAGE" -czf "$OUT" "$PKG"
fi
echo "paquete: $OUT ($(du -h "$OUT" | cut -f1))"

# Firma minisign (ADR-0045). Sin clave/binario -> aviso, no falla (dev).
if [[ "$SIGN" -eq 1 ]]; then
  if command -v minisign >/dev/null 2>&1 && [[ -n "$KEY" ]]; then
    minisign -S -s "$KEY" -m "$OUT"
    echo "firma:   $OUT.minisig"
  else
    echo "AVISO: sin firma (minisign ausente o --key no dado). Firmar antes de publicar (ADR-0045)." >&2
  fi
fi
