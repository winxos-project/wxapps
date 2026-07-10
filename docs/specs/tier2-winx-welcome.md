# Spec — winx-welcome (Bienvenida / onboarding)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) · [../13_ExperienciaWinXOS.md](../13_ExperienciaWinXOS.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-welcome` (*WinX Bienvenida*).
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr`, Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winx-welcome/`.

## 2. Responsabilidades
- Onboarding de primer arranque: idioma/región ([ADR-0067](../decisions/ADR-0067-i18n-es-en-fr.md)), cuenta local, **Apariencia** (tema + wallpaper), privacidad (recordar deny-all), y activación opt-in de la voz de JarWinX ([ADR-0007 §B](../decisions/ADR-0007-rebranding-winxos-jarwinx.md)).
- Presentar a **JarWinX** como la IA viva del sistema (Orb) sin activar nada sin consentimiento.
- **No hace**: instalación del SO (eso es `winxos-installer`); solo configura la sesión del usuario.

## 3. Interfaces públicas
- Escribe preferencias vía AKI (`reg.write` para HKCU de apariencia/idioma) y `@winxos/registry`.
- Marca de "onboarding completado" en `~/.config/winx/`.
- ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`, `@winxos/registry`, catálogos i18n `@winxos/shell`.
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/winx-welcome/seen` (flag). Idioma/tema/wallpaper se persisten en el registro de usuario.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **ninguna** (sin "registrar dispositivo", sin cuenta cloud).
- La voz/wake word queda **desactivada** salvo opt-in explícito en este flujo.

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch.

## 8. Tests
- Unitarios de la máquina de pasos; integración (aplica tema y verifica registro); smoke QEMU primer arranque.

## 9. Métricas de éxito
- Flujo completable en < 60 s; cero llamadas de red observables (gate tcpdump en CI).

## 10. Gaps / roadmap
- v1.0: idioma/cuenta/apariencia/privacidad/voz. v1.x: migración desde Windows (perfil/wallpaper), tour de JarWinX.

## 11. Referencias
- [13_ExperienciaWinXOS.md](../13_ExperienciaWinXOS.md), [ADR-0067](../decisions/ADR-0067-i18n-es-en-fr.md), [ADR-0003](../decisions/ADR-0003-privacy-by-design.md), [00_WinXOS_y_JarWinX.md](../00_WinXOS_y_JarWinX.md).
