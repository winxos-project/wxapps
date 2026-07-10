# winx-welcome — Guía de uso

> **Tier**: 2 (desktop esencial)
> **App**: `winx-welcome` (`.wxapp` React + MUI sobre `winx-jr`)
> **Spec**: [tier2-winx-welcome.md](../../specs/tier2-winx-welcome.md)
> **Última actualización**: 2026-06-24 (rc12)

---

## 1. Qué es

La pantalla de **bienvenida/onboarding** que aparece en el primer arranque de la sesión de usuario.
Configura lo esencial y te presenta a **JarWinX**, la IA viva del sistema.

## 2. Pasos del asistente

1. **Idioma y región** (ES/EN/FR, [ADR-0067](../../decisions/ADR-0067-i18n-es-en-fr.md)).
2. **Cuenta local** (sin cuenta en la nube).
3. **Apariencia**: tema (claro/oscuro/alto contraste) y wallpaper.
4. **Privacidad**: confirma el firewall *deny-all* y la ausencia de telemetría.
5. **JarWinX**: presentación del Orb; **activación de voz opcional** (wake word `«Hola JarWinX»`,
   desactivada salvo que la habilites aquí).

## 3. Notas

- Nada se activa sin tu consentimiento: la voz y cualquier red quedan **off** por defecto.
- Al terminar, marca el onboarding como completado y no vuelve a mostrarse.

## 4. Privacidad

- Cero red durante el onboarding (no «registra el dispositivo»). Preferencias en el registro de usuario.

## 5. Referencias
- [tier2-winx-welcome.md](../../specs/tier2-winx-welcome.md) · [00_WinXOS_y_JarWinX.md](../../00_WinXOS_y_JarWinX.md) · [07_Privacidad](../user/07_Privacidad.md).
