#!/usr/bin/env bash
# SPDX-License-Identifier: MPL-2.0
# bench_rtf.sh — mide el RTF (Real-Time Factor) del CLI `tts` (ROADMAP W8/E7).
# RTF = tiempo_de_sintesis / duracion_del_audio. Objetivo: RTF < 1 en CPU.
set -euo pipefail

MODEL_DIR="" TEXT="Hola, soy JarWinX." RUNS=3 TTS_BIN="${TTS_BIN:-tts}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --model-dir) MODEL_DIR="$2"; shift 2;;
    --text)      TEXT="$2"; shift 2;;
    --runs)      RUNS="$2"; shift 2;;
    --bin)       TTS_BIN="$2"; shift 2;;
    -h|--help)   sed -n '2,6p' "$0"; exit 0;;
    *) echo "arg desconocido: $1" >&2; exit 2;;
  esac
done
[[ -n "$MODEL_DIR" ]] || { echo "falta --model-dir" >&2; exit 2; }
command -v "$TTS_BIN" >/dev/null 2>&1 || { echo "no se encuentra el binario '$TTS_BIN' (usa --bin)" >&2; exit 1; }

OUT="$(mktemp --suffix=.wav)"; trap 'rm -f "$OUT"' EXIT
total_ms=0
for i in $(seq 1 "$RUNS"); do
  t0=$(date +%s%N)
  "$TTS_BIN" --model-dir "$MODEL_DIR" --text "$TEXT" --out "$OUT" >/dev/null 2>&1
  t1=$(date +%s%N)
  ms=$(( (t1 - t0) / 1000000 ))
  total_ms=$(( total_ms + ms ))
  echo "run $i: ${ms} ms"
done
avg_ms=$(( total_ms / RUNS ))

# Duracion del wav (samples / sample_rate) leyendo la cabecera WAV.
read_le() { od -An -tu4 -j "$1" -N4 "$OUT" | tr -d ' '; }
data_bytes=$(read_le 40); rate=$(read_le 24)
secs=$(awk -v b="$data_bytes" -v r="$rate" 'BEGIN{printf "%.3f", (b/2)/r}')
rtf=$(awk -v ms="$avg_ms" -v s="$secs" 'BEGIN{ if(s>0) printf "%.3f", (ms/1000)/s; else print "n/a"}')
echo "---"
echo "media: ${avg_ms} ms/sintesis | audio: ${secs}s @ ${rate}Hz | RTF: ${rtf} (objetivo < 1)"
