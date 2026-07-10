# Spec — winx-mail (Correo, addon opt-in)

> **Estado**: borrador v0.1 · **Tier**: 4 · **Owner**: equipo apps
> **Documento arquitectónico**: [../04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-mail` (*WinX Correo*) — cliente de correo **addon Tier 4 con red opt-in** ([ADR-0068](../decisions/ADR-0068-mail-calendar-tier4-optin.md)).
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr` (+ `wxapp.toml`), Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winx-mail/`. **No** se instala por defecto.

## 2. Responsabilidades
- IMAP/SMTP/JMAP; múltiples cuentas; redacción, búsqueda local, filtros; cifrado opcional (S/MIME/PGP).
- Sugerencias de redacción/resumen **opt-in** vía JarWinX **local** (sin enviar el correo a la nube).
- **No hace**: servidor de correo; ni telemetría; ni sincronización a servicios propietarios sin que el usuario configure la cuenta.

## 3. Interfaces públicas
- Red saliente **declarada y opt-in**: solo a los servidores IMAP/SMTP que el usuario configure (excepción explícita al firewall deny-all, gestionada por el usuario).
- Almacén local de mensajes; integración con `winx-calendar` (invitaciones) y `xdg-desktop-portal-winx` (adjuntos).
- ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`; opcionalmente `intelligence.wxapp`/`jarwinx-shell` para asistencia local.
- Build: `winx-devkit-apps`.

## 5. Configuración
- Cuentas y credenciales en `winx-vault` ([ADR-0079](../decisions/ADR-0079-winx-vault-password-manager.md)); preferencias en `~/.config/winx/winx-mail/`.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **deny-all por defecto**; cada servidor configurado es una excepción explícita y auditable.
- Sin "leer tu correo en la nube": IA de asistencia es 100% local y opt-in.

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch. Distribuido por la Store, no en la ISO base.

## 8. Tests
- Unitarios de parsers MIME/IMAP; integración contra servidor de correo de pruebas; smoke QEMU.

## 9. Métricas de éxito
- Sincronización incremental eficiente; búsqueda local < 200 ms; cero red fuera de las cuentas declaradas (gate CI).

## 10. Gaps / roadmap
- v0.1: IMAP/SMTP + lectura/redacción. v0.5: JMAP, PGP, calendario. v1.0: asistencia local de JarWinX.

## 11. Referencias
- [ADR-0068](../decisions/ADR-0068-mail-calendar-tier4-optin.md), [ADR-0079](../decisions/ADR-0079-winx-vault-password-manager.md), [04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md), [tier4-winx-calendar.md](tier4-winx-calendar.md).
