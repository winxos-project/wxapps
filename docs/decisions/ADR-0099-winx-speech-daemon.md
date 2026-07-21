# ADR-0099: WinX Speech daemon — STT/TTS local (apps/winx-speech)

- **Estado**: aceptado
- **Tier afectado**: 3 (`apps/winx-speech/`, C++)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0003](ADR-0003-privacy-by-design.md) (IA 100% local), [ADR-0057](ADR-0057-intelligence-jarwinx-shell-relation.md) (IPC con jarwinx-shell), [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) (satélites de voz / winx-voiced)

> Documenta retroactivamente un área construida (`apps/winx-speech/`) sin ADR canónico
> (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

JarWinX necesita reconocimiento de voz (STT) y síntesis (TTS) ejecutados **100% en el host**
([ADR-0003](ADR-0003-privacy-by-design.md)): sin enviar audio a la nube. El bucle de voz
(wake → STT → LLM → TTS) es la columna de la experiencia de asistente y un bloqueante de UAT
(B-G en `ROADMAP-Faltantes.md`).

## Decisión

`apps/winx-speech/` (C++, Tier 3) es el daemon de voz local:

- **Motores**: whisper.cpp (STT) + Piper (TTS), con modelos locales en `models/`.
- **IPC JSON-RPC** hacia `jarwinx-shell` ([ADR-0057](ADR-0057-intelligence-jarwinx-shell-relation.md)); los
  accesores JSON se aíslan en `json_mini.h` (inline) para ser unit-testeables fuera del daemon.
- **Compat SAPI** para apps Win32 que esperan la API de voz de Windows.
- Frontera con `winx-voiced` ([ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md)): la política de
  enrutado de audio y los satélites mesh viven en `winx-voiced` (Rust); `winx-speech` es el motor.

Reglas:

1. Cero red para inferencia: STT/TTS corren en local ([ADR-0003](ADR-0003-privacy-by-design.md)).
2. Daemon opcional Tier 3: su ausencia no bloquea el escritorio ([ADR-0001](ADR-0001-four-tier-separation.md)).

## Consecuencias

- **Positivas**: voz privada por diseño; lógica JSON testeable sin arrancar el daemon.
- **Riesgos**: el bucle de voz E2E (wake→STT→LLM→TTS) no está validado; el daemon aún no arranca
  en la ISO (B-G); el backend NPU ([ADR-0015](ADR-0015-npu-gpu-inference-backends.md)) no está.

## Verificación

- `json_mini.h` extraído y testeado: `test_json_mini` (15 checks PASS); `ipc_socket.cpp` recompila
  — commit `f672590`.

- [ ] Voice-loop E2E (UAT-03) y arranque del daemon en la ISO (B-G).

## Referencias

- `apps/winx-speech/README.md`, [ADR-0057](ADR-0057-intelligence-jarwinx-shell-relation.md), [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md).
