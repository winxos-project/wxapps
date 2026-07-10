# Spec — winx-voice-bridge (Puente de voz)

> **Estado**: borrador v0.1 · **Tier**: 3 · **Owner**: maintainers JarWinX / audio
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) · [tier3-winx-speech.md](tier3-winx-speech.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-voice-bridge` — puente entre el subsistema de audio y la pila de voz de JarWinX.
- Lenguaje **Rust** (`Cargo.toml`). No lleva prefijo `jarwinx-`: es infraestructura de voz reutilizable (regla de prefijo, [00_WinXOS_y_JarWinX.md](../00_WinXOS_y_JarWinX.md)).
- Ubicación: `apps/winx-voice-bridge/`.

## 2. Responsabilidades
- Enrutar audio de captura (micrófono local y satélites de voz del mesh) hacia `winx-speech` (STT) y devolver TTS al sink correcto.
- Gestionar la política de audio por cercanía con `jarwinx-mesh` ([ADR-0085](../decisions/ADR-0085-jarwinx-mesh-satellite-audio-routing.md)) sobre el puente **PipeWire** ([ADR-0088](../decisions/ADR-0088-audio-subsystem-pipewire-bridge.md)).
- **No hace**: STT/TTS en sí (eso es `winx-speech`/`winx-speechd`) ni wake-word (eso vive en `winx-speech`).

## 3. Interfaces públicas
- Socket `/run/winx/jarwinx-stt.sock` (productor de audio para STT) y enlace con `winx-speechd`.
- Nodos PipeWire registrados para captura/render. ABI interno.

## 4. Dependencias
- Runtime: PipeWire, `winx-speech`/`winx-speechd`, `jarwinx-mesh` (satélites).
- Build: `winx-devkit-userspace` (cargo, libpipewire).

## 5. Configuración
- `/etc/winx/voice-bridge.toml` (dispositivos, ganancia, ruteo por cercanía). Sin red directa.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Audio **nunca** sale del host/LAN; procesamiento 100% local.
- La activación de captura requiere opt-in de voz (wake word desactivada por defecto, [ADR-0007 §B](../decisions/ADR-0007-rebranding-winxos-jarwinx.md)).

## 7. Empaquetado y build
- Binario Rust en `.wxpkg` firmado; hash reproducible; multi-arch.

## 8. Tests
- Unitarios del ruteo; integración con PipeWire virtual; latencia captura→STT.

## 9. Métricas de éxito
- Latencia captura→STT < 80 ms; selección de satélite por cercanía correcta; cero exfiltración de audio.

## 10. Gaps / roadmap
- v0.1: ruteo mic→STT y TTS→sink. v0.5: satélites del mesh. v1.0: cancelación de eco, multi-sala.

## 11. Referencias
- [ADR-0085](../decisions/ADR-0085-jarwinx-mesh-satellite-audio-routing.md), [ADR-0088](../decisions/ADR-0088-audio-subsystem-pipewire-bridge.md), [tier3-winx-speech.md](tier3-winx-speech.md).
