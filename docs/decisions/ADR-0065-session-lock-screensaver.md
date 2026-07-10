# ADR-0065: Bloqueo de sesión `ext-session-lock-v1` + autenticación PAM y salvapantallas

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop — compositor + panel)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0025](ADR-0025-memory-hardening-cfi-mte.md),
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-6](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

`ScreenSaver.tsx` ya existe como overlay React con detección de idle, pero un overlay **no es un
bloqueo seguro**: una app podría seguir recibiendo input o pintar por encima. Un lock de verdad
debe vivir en el compositor.

## Decisión

1. El **compositor** implementa `ext-session-lock-v1`: al bloquear, deja de entregar input a las
   apps y solo pinta la superficie de bloqueo. **Verificable**: ninguna app recibe eventos
   mientras está bloqueado.
2. La superficie de bloqueo (`winx-lockscreen`) es un cliente del protocolo: reloj, campo de
   contraseña y **autenticación vía PAM** del host; reutiliza la identidad/`LoginScreen`
   existente. La sesión backend no se cierra.
3. Disparadores: `Meta+L`, menú de usuario, y "bloquear al iniciar salvapantallas" (opt-in) con
   timeout independiente. La inactividad se detecta con `ext-idle-notify-v1` (no timers JS).
4. Salvapantallas con variantes seleccionables (reloj flotante, partículas, Matrix rain, negro);
   respeta `prefers-reduced-motion`.

## Consecuencias

**Positivas**: bloqueo robusto a nivel de compositor; integración con PAM; sin filtrado de input.
**Negativas / a gestionar**: el lockscreen es código sensible (endurecer, ADR-0025); un fallo en
él no debe dejar la sesión accesible — fail-closed.

## Referencias

`ext-session-lock-v1`, `ext-idle-notify-v1`, PAM.
