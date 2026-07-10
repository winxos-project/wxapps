# sapi-compat — SAPI (Speech API) compatibility layer

> **Estado**: ⏳ diferido a v1.x (post-v1.0).

Proporciona una capa de compatibilidad con la SAPI 5.x de Windows, de forma
que aplicaciones Win32 que usen `ISpVoice` / `ISpRecognizer` (a través de
`sapi.dll`) puedan funcionar sin modificación en WinX.

## Diseño previsto

```
app Win32 → sapi.dll (COM) → SAPI-compat bridge → winx-speech IPC
```

- `sapi.dll` implementará las interfaces COM `ISpVoice`, `ISpRecognizer`,
  `ISpStream`, etc. forwarding las llamadas al daemon `winx-speechd`.
- Se ubicará en `subsystems/win32/sapi/` como DLL Tier 1 (no en Tier 3).
- Este directorio contiene los headers de interoperabilidad y el protocolo
  de comunicación SAPI ↔ winx-speech.

## Referencias

- Spec SAPI 5.4: docs/decisions/ (ADR pendiente)
- Implementación: diferida post-Fase 8
