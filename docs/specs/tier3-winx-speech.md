# Spec — Tier 3: WinX Speech (STT/TTS local)

> **Estado**: borrador v0.1
> **Tier**: 3
> **Owner**: maintainers JarWinX
> **Cobertura**: `winx-speech`/`winx-speechd` (daemon) (Speech-to-Text + Text-to-Speech 100% local).

---

## 1. Identidad

- Nombre: `winx-speech` (kebab) · `WinX Speech` (UI) · `winx_speech` (código).
- Lenguaje: Rust (orquestador) + C++ (motores: whisper.cpp, piper).
- Base: propio + binding a `whisper.cpp` (STT) + `piper` (TTS).
- Licencia: MIT (propio) + MIT (whisper.cpp) + MIT (piper).
- Posición: daemon Tier 3, opcional.

## 2. Responsabilidades

- **STT**: convertir audio → texto, on-device.
- **TTS**: convertir texto → audio, on-device. **Funciona sin ningún modelo desde el primer
  arranque** vía `espeak-ng` (síntesis por formantes); las voces neurales (Piper) son una
  mejora opcional descargable.
- Wake-word detection (compartido o delegado a `jarwinx-shell`; decidir en J3.x).
- VAD (Voice Activity Detection).
- Exponer API local a `jarwinx-shell`, `winx-terminal` (dictado), `winx-jr` apps.
- **No**: cualquier procesamiento cloud.

## 3. Interfaces

| Interfaz | ABI |
|---|---|
| `/run/jarwinx/speech.sock` (UNIX socket, gRPC binary) | estable v1 |
| D-Bus `org.jarwinx.Speech` (start/stop session, transcribe) | estable v1 |
| CLI `winx-speech transcribe <audio.wav>` | estable v1 |

## 4. Dependencias

- Runtime: `winx-libc`, PipeWire (vía servicio `Audiosrv` Tier 1), modelos descargables.
- Build: `winx-devkit-userspace` + cmake + clang.

## 5. Configuración

- **Default out-of-box**: TTS con **`espeak-ng` (síntesis por formantes, sin modelo)** — funciona
  desde el primer arranque sin descargar nada. Piper/neural es una mejora **opcional descargable**.
- `/etc/jarwinx/speech.toml`: motor TTS (default `espeak-ng`), modelo STT (default `whisper-small.es-en`),
  modelo TTS neural opcional (p.ej. `piper-es-mls_10246`).
- Modelos neurales (Piper, whisper) en `/var/lib/jarwinx/models/` (no parte del paquete; descarga
  explícita). `espeak-ng` **no** requiere modelo.

## 6. Privacidad y seguridad

- **100% local**, cero red.
- Audio NO se persiste por defecto (config `record_sessions = false`).
- Capabilities mínimas (acceso device audio vía PipeWire).
- Sin telemetría.

## 7. Empaquetado

- `.wxpkg`: `winx-speech` (daemon) + `winx-speech-models-*` (cada modelo es paquete separado).
- Multi-arch.
- Reproducible (sin modelos en hash).

## 8. Tests

- Smoke: transcribir audio español 10s → texto razonable (WER referencia).
- Smoke TTS: generar audio de "hola mundo" → archivo `.wav` válido.
- Privacy: tcpdump cero egress.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Latencia STT 10s audio (whisper-small, CPU x86_64) | <3 s |
| Latencia TTS frase 10 palabras (piper neural, opcional) | <200 ms |
| WER español modelo small | <12% |

> **Nota**: la métrica Piper aplica sólo a la voz neural opcional. El TTS **out-of-box**
> (`espeak-ng`, sin modelo) está disponible desde el primer arranque sin descarga alguna.

## 10. Gaps

- LS.1: Modelo + idioma matrix v1 (default per locale).
- LS.2: Aceleración GPU (Vulkan/CUDA) — v1.x.
- LS.3: Streaming STT (parcial mientras hablas) — v0.5.

## 11. Referencias

- [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md) (consumidor principal).
- [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §3.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
