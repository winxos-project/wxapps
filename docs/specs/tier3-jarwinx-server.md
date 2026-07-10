# Spec — Tier 3: JarWinX Server (acceso remoto navegador)

> **Estado**: borrador v0.1
> **Tier**: 3
> **Owner**: maintainers JarWinX
> **Documento arquitectónico**: [../09_JarWinX_Server.md](../09_JarWinX_Server.md).
> **ADR**: [../decisions/ADR-0037-jarwinx-server-remote-browser-access.md](../decisions/ADR-0037-jarwinx-server-remote-browser-access.md).

---

## 1. Identidad

- Nombre: `jarwinx-server` (kebab) · `JarWinX Server` (UI) · `jarwinx_server` (código).
- Lenguaje: Rust (`jarwinx-serverd`) + TypeScript/React/MUI (`jarwinx-web-shell`).
- Base: propio sobre Axum/Tower/Tokio-Rustls (sin VNC/RFB).
- Licencia: MIT.

## 2. Responsabilidades

- Exponer apps `.wxapp` y shell web de WinX vía HTTPS + WebSocket en modo opt-in.
- Proveer autenticación local basada en PAM + JWT firmado (Ed25519).
- Servir `jarwinx-web-shell` en `/shell/*` y bundles web de apps autorizadas.
- Exponer AKI solo mediante bridge `WS /api/aki` con whitelist explícita.
- **No**: exposición directa del socket AKI ni apertura automática a internet.

## 3. Interfaces

| Interfaz | ABI |
|---|---|
| HTTPS endpoint configurable (default `127.0.0.1:18443`) | estable v1 |
| WebSocket `WS /api/aki` (bridge con whitelist) | estable v1 |
| HTTP `GET /shell/*` (JarWinX Web Shell) | estable v1 |
| CLI `jarwinx-server start|stop|status` | estable v1 |

## 4. Dependencias

- Runtime: `winx-libc`, `winx-jr` (apps web), PAM, certificados TLS, `@winxos/web-bridge` en apps.
- Build: `winx-devkit-userspace` + cargo + crates `axum`, `tower-http`, `tokio-rustls`, `jsonwebtoken`.

## 5. Configuración

- `/etc/winx/jarwinx-server.toml`: `host`, `port`, `tls.*`, `auth.*`, `aki.whitelist`.
- Default: deshabilitado. Usuario activa explícitamente.

## 6. Privacidad y seguridad

- **Default OFF**.
- TLS 1.3 obligatorio.
- Listening default `localhost` (usuario debe configurar bind público explícitamente).
- Audit log de sesiones y llamadas AKI bridge (IP, usuario, tool, resultado).
- Rate-limit conexiones.
- Sin telemetría.

## 7. Empaquetado

- `.wxpkg`: `jarwinx-server`.
- Multi-arch.

## 8. Tests

- Smoke: arrancar, login PAM válido, abrir `/shell` desde browser local.
- Auth fail → conexión denegada + audit log.
- AKI tool fuera de whitelist → `403` + registro en log de auditoría.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Latencia keystroke → render remoto (LAN) | <80 ms |
| Bandwidth 1080p typing | <500 kbps |
| Auth setup time | <30 s primera vez |

## 10. Gaps

- LSV.1: Federación / SSO opcional — v1.x.
- LSV.2: Mobile-friendly UI browser — v1.0.
- LSV.3: Documentación de hardening firewall + exposure pública.

## 11. Referencias

- [../09_JarWinX_Server.md](../09_JarWinX_Server.md).
- [../decisions/ADR-0037-jarwinx-server-remote-browser-access.md](../decisions/ADR-0037-jarwinx-server-remote-browser-access.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
