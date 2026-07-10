# winx-tts — Validación de calidad y rendimiento (ROADMAP W8)

Servicio Tier 3 (`winx-speech`, unit `apps/winx-speech/winx-speech.service`):
**no bloquea el arranque** (ADR-0001) y la inferencia es **100% local** (ADR-0003).

## 1. Paridad numérica (E6 — prerrequisito de calidad)

Antes de medir MOS, validar que la traducción a Rust coincide con Coqui dentro
de tolerancia (volcados intermedios: encoder out, duraciones, z, waveform). Ver
`ROADMAP.md` Fase 6. Mientras E6 no pase, Piper sigue como fallback (W1).

## 2. Calidad percibida (MOS)

- **MOS** (Mean Opinion Score, 1–5) con ≥ 15 oyentes sobre un set fijo de frases
  es_ES y en_US; comparar winx-tts vs Piper vs muestra natural.
- **Objetivo MVP**: MOS de winx-tts ≥ MOS de Piper − 0.2 (no regresión audible)
  para promover winx-tts a motor por defecto y retirar Piper.
- Inteligibilidad: WER de un STT (whisper) sobre el audio sintetizado < 5%.

## 3. Latencia y RTF (rendimiento, E7)

- **RTF** (Real-Time Factor) = tiempo_de_síntesis / duración_del_audio.
  Objetivo: **RTF < 1** en CPU para frases cortas (ADR/ROADMAP E7).
- **TTFB** (time-to-first-byte de audio) para respuestas habladas de JarWinX/ALIA.
- Medir por arch (x86_64 y aarch64, ADR-0002) y por dispositivo (cpu/cuda/metal).

Medición con el CLI (`tools/bench_rtf.sh`):

```bash
tools/bench_rtf.sh --model-dir /usr/share/winx/voices/es_ES \
  --text "Hola, soy JarWinX." --runs 5
# imprime: ms por etapa, duración del wav y RTF medio.
```

## 4. CI multi-arch

`/.github/workflows/winx-tts-ci.yml`: `fmt` + `clippy -D warnings` + `build` +
`test` en `x86_64-unknown-linux-gnu` y `aarch64-unknown-linux-gnu`
(cross con `gcc-aarch64-linux-gnu`). Los tests se ejecutan en la arch host; el
audio/MOS se valida en hardware (Fases 6–8).

## 5. Checklist de promoción (retirar Piper)

- [ ] E6 paridad numérica dentro de tolerancia.
- [ ] MOS es_ES y en_US ≥ objetivo.
- [ ] RTF < 1 en CPU (x86_64 y aarch64).
- [ ] Sin red ni telemetría (auditoría `docs/LICENCIA-Y-PRIVACIDAD.md`).
- [ ] `speech.tts` E2E vía AKI con voz `.wxpkg` instalada (W2/W4).
