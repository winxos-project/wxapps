# Spec — winx-calendar (Calendario, addon opt-in)

> **Estado**: borrador v0.1 · **Tier**: 4 · **Owner**: equipo apps
> **Documento arquitectónico**: [../04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-calendar` (*WinX Calendario*) — calendario **addon Tier 4 con red opt-in** ([ADR-0068](../decisions/ADR-0068-mail-calendar-tier4-optin.md)). Distinto del applet de bandeja `calendar` de `winx-applets`.
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr` (+ `wxapp.toml`), Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winx-calendar/`. **No** se instala por defecto.

## 2. Responsabilidades
- Calendarios locales y CalDAV (opt-in); vistas día/semana/mes/agenda; eventos, recordatorios, invitaciones (iCal).
- Integración con `winx-mail` (invitaciones) y notificaciones del `winx-panel`.
- **No hace**: telemetría; ni cuentas propietarias sin configuración explícita del usuario.

## 3. Interfaces públicas
- Red **opt-in** solo a servidores CalDAV configurados (excepción explícita al deny-all).
- Almacén local iCal; notificaciones vía el daemon del panel. ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`; credenciales CalDAV en `winx-vault`.
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/winx-calendar/` (calendarios, colores, recordatorios). Credenciales en `winx-vault`.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **deny-all** salvo CalDAV configurado; cada servidor es excepción auditable.
- Asistencia de JarWinX (p. ej. "agenda mi semana") es **local** y opt-in.

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch. Por la Store, no en la ISO base.

## 8. Tests
- Unitarios de parsing iCal/recurrencias; integración CalDAV de pruebas; smoke QEMU.

## 9. Métricas de éxito
- Render de mes < 150 ms; recordatorios fiables; cero red fuera de los CalDAV declarados.

## 10. Gaps / roadmap
- v0.1: calendarios locales + vistas. v0.5: CalDAV + invitaciones. v1.0: asistencia local de JarWinX.

## 11. Referencias
- [ADR-0068](../decisions/ADR-0068-mail-calendar-tier4-optin.md), [tier4-winx-mail.md](tier4-winx-mail.md), [04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md).
