<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# ROADMAP — JarWinX Server

Plan de implementación por fases del servicio de acceso remoto Tier 3. Basado en
[ADR-0028](../../docs/decisions/ADR-0028-jarwinx-server-remote-browser-access.md).

Leyenda: ⬜ no iniciada · 🟡 en curso · ✅ completada.

Cada fase debe pasar CI multi-arch (`x86_64` + `aarch64`), `clippy --deny
warnings`, `biome check`, y auditoría de privacidad (deny-all egress por
defecto) antes de cerrarse.

---

## Resumen de fases

| Fase | Nombre | Entregable verificable | Estado |
| ---- | ------ | ---------------------- | ------ |
| F0 | Contrato HTTP/WS | `openapi/server.v0.yaml` validado | ✅ |
| F1 | Daemon estático mínimo | `jarwinx-serverd` sirve un `.wxapp` web en localhost | ⬜ |
| F2 | Autenticación PAM + JWT | Login contra PAM, cookie JWT Ed25519, rate limiting | ⬜ |
| F3 | TLS y niveles de exposición | tokio-rustls, modo LAN con regla nftables auto | ⬜ |
| F4 | JarWinX Web Shell | Shell React+MUI con launcher multi-app | ⬜ |
| F5 | AKI Bridge con whitelist | `WS /api/aki`, whitelist, paths prohibidos, auditoría | ⬜ |
| F6 | SDK `@winx/web-bridge` | Detección runtime native/web + cliente AKI unificado | ⬜ |
| F7 | Panel Settings + empaquetado | systemd unit opt-in, panel WinX Settings, ISO smoke | ⬜ |

---

## F0 — Contrato HTTP/WS ✅

- [x] OpenAPI 3.1 del daemon (`openapi/server.v0.yaml`): auth, serve, bridge.
- [ ] Validar el contrato en CI (`redocly lint` o `openapi-spec-validator`).

## F1 — Daemon estático mínimo (`jarwinx-serverd`)

Objetivo: servir un bundle web de app sin auth, solo localhost.

- [ ] Crate `serverd/` (Rust, edition 2021, MSRV 1.79, `forbid(unsafe_code)`).
- [ ] Axum 0.8 + `tower-http::ServeDir` sirviendo `/apps/{appId}/*` desde disco.
- [ ] `GET /health`, `GET /v0/apps` (lista de `.wxapp` web disponibles).
- [ ] Config TOML (`config/jarwinx-server.toml`): `host`, `port`, `apps_dir`.
- [ ] Bind **solo** a `127.0.0.1` en F1 (sin LAN todavía).
- **Salida verificable**: navegador local abre un `.wxapp` web servido por el daemon.

## F2 — Autenticación PAM + JWT

Objetivo: ninguna app accesible sin login.

- [ ] Integración PAM vía crate `pam` contra `/etc/pam.d/winx-server`.
- [ ] Generación de clave Ed25519 en primer arranque (`/var/lib/winx/server/jwt.key`, perms 0600).
- [ ] `POST /v0/auth/login` → valida PAM → emite JWT en cookie `HttpOnly; Secure; SameSite=Strict`.
- [ ] `POST /v0/auth/logout`, middleware de verificación de token en rutas protegidas.
- [ ] Rate limiting 5/min/IP con `tower_governor`.
- [ ] Tests: login OK/KO, token expirado, rate limit dispara, rutas sin token → 401.
- **Salida verificable**: acceder a una app sin cookie → 401; tras login válido → 200.

## F3 — TLS y niveles de exposición

- [ ] `tokio-rustls` 0.26 + `rustls` 0.23: certificado autofirmado generado en primer arranque (o cert provisto).
- [ ] Nivel **Localhost** (`host=127.0.0.1`) y **LAN** (`host=0.0.0.0`).
- [ ] En modo LAN: regla nftables automática que abre el puerto solo en la subred local + log.
- [ ] Aviso explícito en logs y panel: internet requiere VPN externa (no soportado nativamente).
- [ ] Tests: handshake TLS, conexión rechazada fuera de subred en modo LAN.

## F4 — JarWinX Web Shell

- [ ] `.wxapp` web `jarwinx-web-shell` (React 18 + MUI v6), compilada con `bun build --target browser`.
- [ ] Pantalla de login (consume `POST /v0/auth/login`).
- [ ] Launcher: lista apps disponibles (`GET /v0/apps`), abre cada una en ventana del shell.
- [ ] Gestión de ventanas web (multitarea), sincronización de tema (dark/light) y de locale.
- [ ] **Política UX**: cierre/min/max siempre visibles, click-derecho contextual, tooltips on-hover, dark mode, ARIA, i18n es_ES/en_US.
- **Salida verificable**: tras login el usuario cambia entre dos apps dentro del shell.

## F5 — AKI Bridge con whitelist

Objetivo: que las apps web invoquen tools MCP de forma segura.

- [ ] `WS /api/aki`: puente WebSocket ↔ UNIX socket `/run/winx/aki.sock`.
- [ ] Solo tools/paths en `[aki.whitelist]` del config; bloqueado por defecto.
- [ ] Paths siempre prohibidos (sin override): `/etc/`, `/proc/`, `/sys/`, `/run/winx/`.
- [ ] Log de auditoría de cada llamada en `/var/log/winx/jarwinx-server-aki.log`.
- [ ] Tests: tool whitelisted OK, tool no whitelisted → denegada, path prohibido → denegado y auditado.

## F6 — SDK `@winx/web-bridge`

- [ ] Paquete TS en `apps/SDK/packages/@winx/web-bridge/`.
- [ ] API `detectRuntime(): 'native' | 'web'`.
- [ ] Cliente AKI unificado: en `native` usa el binding de winx-jr; en `web` usa `WS /api/aki`.
- [ ] Integración en `create-winx-app` (plantilla genera el patrón automáticamente).
- [ ] Tests: misma app funciona en ambos runtimes con el mismo código.

## F7 — Panel Settings y empaquetado

- [ ] systemd unit `jarwinx-serverd.service` (opt-in, deshabilitado por defecto).
- [ ] Panel en WinX Settings → Acceso remoto: habilitar, elegir nivel, gestionar whitelist AKI, ver sesiones.
- [ ] `.wxpkg` del web-shell firmado, instalable con `winxos-pkg`.
- [ ] Documentar en `docs/03_Desktop_y_Servicios.md §Tier3`, `docs/06_Fuentes_OSS.md`, `docs/HOSTS.md` (PR review).
- [ ] Smoke test en ISO Live: habilitar, login desde otro equipo de la LAN, abrir una app.

---

## Dependencias OSS nuevas (requieren PR review + update `06_Fuentes_OSS.md`)

| Dependencia | Licencia | Uso | Fase |
| ----------- | -------- | --- | ---- |
| `axum` 0.8 | MIT | framework HTTP/WS | F1 |
| `tower-http` 0.6 | MIT | ServeDir, CORS, gzip, tracing | F1 |
| `tokio` 1.x | MIT | runtime async | F1 |
| `tokio-rustls` 0.26 + `rustls` 0.23 | MIT/Apache-2.0/ISC | TLS | F3 |
| `jsonwebtoken` 9.x | MIT | JWT Ed25519 | F2 |
| `pam` 2.x | MIT/Apache-2.0 | autenticación | F2 |
| `tower_governor` | MIT/Apache-2.0 | rate limiting | F2 |

## Riesgos

- **Superficie de ataque**: es un servicio de red; auditar auth y bridge antes de cada GA.
- **Exposición accidental**: el nivel LAN debe ser explícito y muy visible en el panel.
- **AKI bridge**: la whitelist es la frontera de seguridad crítica; deny-by-default estricto y fuzzing del parser de mensajes.
