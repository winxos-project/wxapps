<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# JarWinX Server

> Servicio Tier 3 **opcional** que expone apps `.wxapp` (como bundles de
> navegador) y un AKI Bridge controlado, accesibles desde cualquier navegador
> en localhost o LAN. MIT. Ver
> [ADR-0028](../../docs/decisions/ADR-0028-jarwinx-server-remote-browser-access.md).

## Qué resuelve

Las apps `.wxapp` son proyectos React/TS compilables también como bundle de
navegador (`bun build --target browser`). JarWinX Server sirve esos bundles más
un **JarWinX Web Shell** para acceder al equipo desde una tablet, portátil
secundario, TV o cliente de la LAN, **sin instalar nada** en el cliente.

Casos de uso: acceso remoto personal · colaboración LAN · modo kiosk · acceso
institucional.

## Componentes

| Componente | Tier | Lenguaje | Rol |
| ---------- | ---- | -------- | --- |
| `jarwinx-serverd` | 3 | Rust + Axum 0.8 + tokio-rustls | Daemon HTTP/WS, auth PAM+JWT, AKI bridge |
| `jarwinx-web-shell` | 3 | React 18 + MUI v6 | Shell web servido en `/shell/*` |
| `@winx/web-bridge` | transversal | TypeScript (SDK) | Detección runtime `native`/`web` + cliente AKI |
| Panel WinX Settings | 2 | React+MUI (winx-jr) | Habilitar/configurar el servicio |

## Modelo de exposición (opt-in por niveles)

| Nivel | Configuración | Default |
| ----- | ------------- | ------- |
| Deshabilitado | `systemctl disable jarwinx-serverd` | ✅ |
| Localhost | `host = "127.0.0.1"` | Opt-in 1 |
| LAN | `host = "0.0.0.0"` + regla nftables auto | Opt-in 2 |
| Internet | VPN externa (Tailscale/WireGuard), bajo responsabilidad del usuario | ❌ sin soporte nativo |

JarWinX Server **no abre puertos a internet por sí solo**.

## Seguridad (no negociable)

- **Auth**: PAM (`/etc/pam.d/winx-server`) + JWT Ed25519, cookie `HttpOnly; Secure; SameSite=Strict`. No almacena contraseñas propias.
- **Rate limit**: 5 intentos/min/IP (`tower_governor`). 2FA TOTP opcional v1.5.
- **AKI Bridge**: `WS /api/aki`, tools y paths solo si están en `[aki.whitelist]`. Bloqueado por defecto.
- **Paths siempre prohibidos** (sin override): `/etc/`, `/proc/`, `/sys/`, `/run/winx/`.
- **Auditoría**: toda llamada al bridge se registra en `/var/log/winx/jarwinx-server-aki.log`.

## Estado

🟢 **Daemon Axum implementado (funcional en localhost).** `jarwinx-serverd` (Rust +
Axum + Tokio) con router HTTP/WS (`routes.rs`), autenticación por secreto/JWT
(`auth.rs`), bridge AKI por WebSocket (`ws.rs`), descubrimiento mDNS (`mdns.rs`),
estado compartido (`state.rs`) y servido de estáticos/bundles `.wxapp`. Las fases
del ROADMAP (PAM completo, TLS tokio-rustls, niveles LAN/nftables, Web Shell,
whitelist del bridge, SDK `@winx/web-bridge`, panel Settings) siguen **por fases**.

Ver [ROADMAP.md](ROADMAP.md).

Artefacto de contrato ya definido: [`openapi/server.v0.yaml`](openapi/server.v0.yaml).

## Estructura

Layout real (crate Rust del daemon; el `web-shell/` React aún no existe):

```
apps/jarwinx-server/
├── README.md                  # este archivo
├── ROADMAP.md                 # plan por fases
├── Cargo.toml · Cargo.lock    # crate Rust del daemon
├── openapi/server.v0.yaml     # contrato HTTP/WS del daemon
├── static/                    # activos/bundles servidos
└── src/                       # daemon Axum
    ├── main.rs                # arranque + binding
    ├── routes.rs              # router HTTP/WS
    ├── auth.rs                # secreto/JWT
    ├── ws.rs                  # bridge AKI por WebSocket
    ├── mdns.rs                # descubrimiento LAN
    └── state.rs               # estado compartido
```

> Pendiente (ROADMAP): `web-shell/` (React+MUI) y el SDK `@winx/web-bridge`
> (`apps/SDK/packages/@winx/web-bridge/`).
