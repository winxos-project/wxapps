# 09 — JarWinX Server: acceso remoto vía navegador a apps y servicios WinX

> **Estado**: propuesta de diseño (pre-ADR). Release objetivo: **v1.3** (post-MVP).
>
> JarWinX Server es un servicio Tier 3 **opcional** que permite acceder desde cualquier navegador web a las aplicaciones `.wxapp` instaladas en un equipo WinX y a funciones controladas del sistema, presentando una experiencia visual fiel al escritorio del equipo de origen. No modifica el modelo de seguridad del kernel ni expone el AKI directamente; todo acceso externo pasa por una capa de autorización explícita.

---

## 0. TL;DR

Un usuario conectado a la misma red (o vía VPN) abre su navegador, navega a `https://equipo.local:8899`, introduce las credenciales WinX del equipo de destino y obtiene un **escritorio web** con:

- Las aplicaciones `.wxapp` que el propietario del equipo haya decidido exponer.
- El tema visual (colores, fuentes, iconografía) sincronizado con el tema activo en el equipo de destino.
- Un subconjunto controlado de funciones del sistema (lectura de archivos, JarWinX AI, etc.) según la lista blanca configurada.

Por defecto: **deshabilitado**. Cada nivel de exposición (localhost → LAN → internet) requiere opt-in explícito del usuario.

---

## 1. Casos de uso

| # | Caso | Descripción |
| --- | --- | --- |
| 1 | Acceso remoto personal | El usuario accede a su propio equipo WinX desde una tablet, un portátil secundario o un TV del hogar. |
| 2 | Colaboración local | Un equipo comparte sus apps `.wxapp` con colegas en la misma red (sala de trabajo, laboratorio). |
| 3 | Kiosk / presentación | El usuario expone una sola app `.wxapp` en modo kiosk para una pantalla compartida o presentación. |
| 4 | Acceso institucional | Una organización centraliza apps desarrolladas en WinX-JR para sus empleados, sin instalar nada en los equipos cliente. |

---

## 2. Arquitectura general

JarWinX Server se compone de **dos piezas independientes**:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  NAVEGADOR REMOTO (cualquier OS)                                             │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐    │
│  │  JarWinX Web Shell  (React + MUI, servido por jarwinx-serverd)           │    │
│  │                                                                      │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │    │
│  │  │  App iframe 1 │  │  App iframe 2 │  │  Launcher    │               │    │
│  │  │  (jarwinx-flow) │  │  (winx-notes) │  │  + taskbar   │               │    │
│  │  └──────────────┘  └──────────────┘  └──────────────┘               │    │
│  └─────────────────────────────┬────────────────────────────────────────┘    │
│                                │ HTTPS / WSS (TLS 1.3)                       │
└────────────────────────────────┼─────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼─────────────────────────────────────────────┐
│  EQUIPO WINX (host)                                                          │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐    │
│  │  jarwinx-serverd  (Rust / Axum, Tier 3)                                │    │
│  │                                                                      │    │
│  │  ┌────────────┐  ┌──────────────┐  ┌────────────┐  ┌─────────────┐  │    │
│  │  │ Auth (PAM) │  │ Static files  │  │ AKI Bridge │  │ Theme API   │  │    │
│  │  │ JWT tokens │  │ app web builds│  │ WS proxy   │  │ CSS vars    │  │    │
│  │  └────────────┘  └──────────────┘  └─────┬──────┘  └─────────────┘  │    │
│  └──────────────────────────────────────────┼───────────────────────────┘    │
│                                             │ UNIX socket                    │
│  ┌──────────────────────────────────────────▼───────────────────────────┐    │
│  │  AKI / MCP Broker  (Tier 0)                                          │    │
│  │  Solo tools en whitelist explícita de jarwinx-server.toml              │    │
│  └──────────────────────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Parte 1 — `jarwinx-serverd`: el servidor HTTP

### 3.1 Stack tecnológico — evaluación de alternativas

Se evaluaron los siguientes servidores HTTP / frameworks para el daemon nativo:

| Opción | Lenguaje | Licencia | Análisis | Decisión |
| --- | --- | --- | --- | --- |
| **Axum** | Rust | MIT | Sobre Tokio + Hyper. `forbid(unsafe_code)`. Tower middleware ecosystem (compresión, CORS, archivos estáticos, tracing). WebSocket nativo. MSRV 1.80. 26k estrellas. Activo. | ✅ **Elegido** |
| **actix-web** | Rust | MIT | Benchmarks más altos. Actor model. Más difícil de integrar con Torre ecosystem. | Reserva |
| **Hono** | TypeScript | MIT | Excelente en Bun. Pero servicio de sistema → Rust preferido para aislamiento y seguridad. | Descartado |
| **Caddy** | Go | Apache 2.0 | Gran reverse proxy con HTTPS automático. Dependencia externa (binario Go). No integra con PAM/AKI nativamente. | Descartado |
| **warp** | Rust | MIT | Más simple que Axum pero menos flexible. Menos activo. | Descartado |

**Decisión**: `jarwinx-serverd` usa **Axum 0.8.x** + **tower-http** + **tokio-rustls**.

Dependencias principales (`Cargo.toml`):

```toml
[dependencies]
axum            = { version = "0.8", features = ["ws", "multipart"] }
tokio           = { version = "1",   features = ["full"] }
tower-http      = { version = "0.6", features = ["fs", "compression-gzip", "cors", "trace"] }
tokio-rustls    = "0.26"
rustls          = "0.23"
serde           = { version = "1",   features = ["derive"] }
serde_json      = "1"
toml            = "0.8"
jsonwebtoken    = "9"
pam             = "2"                          # PAM auth bridge
tracing         = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
```

### 3.2 Rutas HTTP / API

```
POST   /api/auth/login          # Autenticación (PAM) → devuelve JWT en cookie HttpOnly
POST   /api/auth/logout
GET    /api/auth/session         # Valida sesión activa

GET    /api/apps                 # Lista apps expuestas { id, name, icon, version }
GET    /api/apps/:id/manifest    # Manifiesto de la app (entitlements, descripción)
GET    /api/theme                # Tema activo del equipo → JSON con CSS tokens + paleta MUI
GET    /api/sysinfo              # Info básica (hostname, usuario, hora) — sin datos sensibles

GET    /apps/:id/*               # Archivos estáticos de la web build de la app
GET    /shell/*                  # Archivos estáticos del JarWinX Web Shell

WS     /api/events               # WebSocket: notificaciones del sistema → cliente
WS     /api/aki                  # WebSocket: AKI bridge (tools en whitelist solamente)
```

### 3.3 Autenticación

```
                       ┌──────────────┐
 Browser               │ jarwinx-serverd│            WinX PAM
 ─────────────         ├──────────────┤          ─────────────
 POST /api/auth/login  │              │  pam_authenticate()
   { user, password }  │─────────────▶│─────────────────────▶
                       │              │  OK / FAIL
                       │◀─────────────│◀─────────────────────
   Set-Cookie: lx_session=<JWT>       │
   (HttpOnly, Secure, SameSite=Strict)│
                       └──────────────┘
```

- Credenciales validadas contra **PAM** (`/etc/pam.d/winx-server`).
- Token JWT firmado con clave Ed25519 generada en primer arranque (`/etc/winx/jarwinx-server/jwt.key`, permisos 600).
- Expiración configurable (por defecto: 8 horas).
- Rate-limiting en `/api/auth/login`: máximo 5 intentos / minuto por IP.
- Sin gestión de contraseñas propias: JarWinX Server **no almacena credenciales**.
- 2FA TOTP opcional (v1.1).

### 3.4 Servicio de apps — web build

Las apps `.wxapp` tienen **dos modos de compilación**:

| Modo | Comando | Salida | Uso |
| --- | --- | --- | --- |
| **Native** | `bun build --compile --target=winx-x86_64` | binario `.wxapp` | Ejecución nativa en el equipo |
| **Web** | `bun build --target browser --outdir dist/` | `dist/` (HTML + JS + CSS) | Servido por JarWinX Server |

El directorio de web builds se configura en `jarwinx-server.toml` y `jarwinx-serverd` los sirve vía `tower_http::services::ServeDir`:

```toml
# /etc/winx/jarwinx-server.toml
[server]
host    = "127.0.0.1"   # "0.0.0.0" para LAN
port    = 8899
tls     = true

[apps]
web_builds_dir = "/var/lib/winx/jarwinx-server/apps"

[[apps.exposed]]
id      = "jarwinx-flow-ui"
name    = "JarWinX Flow"
enabled = true

[[apps.exposed]]
id      = "winx-notes"
name    = "WinX Notes"
enabled = true
```

### 3.5 AKI Bridge (WebSocket)

El bridge permite a las apps web en el navegador invocar un subconjunto controlado de MCP tools del equipo.

```
 App en navegador                 jarwinx-serverd              AKI
 ─────────────────                ─────────────              ─────
 WS /api/aki
   {"tool": "fs.read_file",
    "args": { "path": "..." }}
                  ─────────────────────────────────────────▶
                                   Validar: ¿tool en whitelist?
                                   Validar: ¿path no prohibido?
                                   Invocar AKI UNIX socket
                  ◀─────────────────────────────────────────
   {"result": "..."}
```

- Solo tools en `[aki.whitelist]` del config se pueden invocar.
- Rutas bloqueadas: `/etc/`, `/proc/`, `/sys/`, `/run/winx/` (salvo excepciones explícitas).
- Sin acceso de escritura al FS salvo opt-in explícito.
- Cada llamada queda en log de auditoría (`/var/log/winx/jarwinx-server-aki.log`).

```toml
[aki]
enabled = true

[aki.whitelist]
tools = [
  "fs.read_file",      # lectura de ficheros (con path allowlist)
  "fs.list_dir",
  "ai.chat",           # JarWinX AI (winx-models) — sin acceso a disco
  "notifications.send",
]

[aki.path_allowlist]
read = [
  "~/Documents",
  "~/Desktop",
]
```

### 3.6 Sincronización de tema

`GET /api/theme` devuelve un objeto JSON con los tokens del tema activo de WinX, listo para consumir como `createTheme()` de MUI en el web shell:

```json
{
  "palette": {
    "mode": "dark",
    "primary":   { "main": "#0078D4" },
    "secondary": { "main": "#60CDFF" },
    "background": { "default": "#1C1C1C", "paper": "#272727" }
  },
  "typography": {
    "fontFamily": "\"Segoe UI Variable\", \"Inter\", sans-serif"
  },
  "shape": { "borderRadius": 8 },
  "winx": {
    "accentColor": "#0078D4",
    "wallpaperUrl": "/api/theme/wallpaper.jpg",
    "blurEnabled": true
  }
}
```

El servidor lee el tema de `~/.config/winx/theme.toml` del usuario autenticado. El wallpaper se sirve redimensionado (max 1920×1080) para no saturar la conexión.

### 3.7 Configuración completa (`jarwinx-server.toml`)

```toml
# /etc/winx/jarwinx-server.toml
# Valores por defecto — sección [server]

[server]
host    = "127.0.0.1"   # "0.0.0.0" para exposición LAN
port    = 8899
tls     = true           # false solo para debug local
tls_cert = "/etc/winx/jarwinx-server/cert.pem"   # autogenerado en primer arranque
tls_key  = "/etc/winx/jarwinx-server/key.pem"

[auth]
jwt_expiry_hours  = 8
max_login_attempts = 5   # por minuto por IP
totp_required     = false

[apps]
web_builds_dir = "/var/lib/winx/jarwinx-server/apps"
kiosk_mode     = false   # si true: solo expone una app, sin shell
kiosk_app_id   = ""

[aki]
enabled = false          # bridge AKI deshabilitado por defecto

[privacy]
log_access     = true
log_aki_calls  = true
log_dir        = "/var/log/winx/jarwinx-server/"
```

### 3.8 TLS en LAN — certificado auto-firmado

En el primer arranque, `jarwinx-serverd` genera un par Ed25519 + certificado X.509 auto-firmado (`SAN: equipo.local, 192.168.x.x, 127.0.0.1`). El certificado se exporta a `~/.config/winx/jarwinx-server-cert.pem` para que el usuario pueda importarlo en el navegador del dispositivo cliente.

Para LAN con dominio real, el usuario puede sustituir los ficheros `cert.pem` / `key.pem` por un certificado de Let's Encrypt u otra CA.

---

## 4. Parte 2 — JarWinX Web Shell: el entorno visual en el navegador

### 4.1 Descripción

JarWinX Web Shell es una SPA React + MUI que simula la experiencia de escritorio WinX en el navegador. Se sirve como assets estáticos desde `jarwinx-serverd` (`GET /shell/*`) y no tiene dependencias de servidor una vez cargada, salvo la API REST y los WebSockets de `jarwinx-serverd`.

### 4.2 Componentes del shell

```
JarWinX Web Shell (SPA React 18 + MUI v6)
│
├── ThemeProvider            ← consume GET /api/theme → createTheme()
├── AuthGuard                ← verifica sesión activa, redirige a login si expira
│
├── Desktop
│   ├── Wallpaper            ← fondo sincronizado con el equipo
│   ├── WindowManager        ← gestión de ventanas flotantes en CSS/JS
│   │   ├── AppWindow        ← wrapper con titlebar WinX
│   │   │   └── <iframe sandbox>   ← app .wxapp web build aislada
│   │   └── ...
│   ├── Taskbar
│   │   ├── StartButton      ← abre AppLauncher
│   │   ├── RunningApps      ← icono + miniatura por ventana abierta
│   │   ├── SystemTray       ← reloj, notificaciones, estado conexión
│   │   └── SearchBar        ← búsqueda local entre apps expuestas
│   └── DesktopIcons         ← accesos directos a apps expuestas
│
├── AppLauncher              ← grid de apps disponibles, con iconos y nombres
├── NotificationCenter       ← consume WS /api/events
├── LoginScreen              ← POST /api/auth/login
└── AkiBridgeProvider        ← contexto React para WS /api/aki (disponible en iframes vía postMessage)
```

### 4.3 Aislamiento de apps en iframe

Cada app `.wxapp` web build se monta en un `<iframe sandbox>` con políticas estrictas:

```html
<iframe
  src="/apps/jarwinx-flow-ui/"
  sandbox="allow-scripts allow-same-origin allow-forms"
  allow="clipboard-read; clipboard-write"
  loading="lazy"
  title="JarWinX Flow"
/>
```

La comunicación entre el shell y la app ocurre vía `window.postMessage` con un protocolo definido en `@winxos/web-bridge`:

```ts
// Desde la app (en iframe)
import { WebBridge } from "@winxos/web-bridge";

const bridge = new WebBridge();
const result = await bridge.call("fs.read_file", { path: "~/Documents/nota.txt" });
```

El shell intercepta el mensaje, lo reenvía por WebSocket al `jarwinx-serverd` AKI Bridge, y devuelve la respuesta a la app vía `postMessage`.

### 4.4 Window Manager web

Implementación CSS + React sin dependencias adicionales. Cada `AppWindow` es un `div` absoluto con:

- **Drag**: `pointer-events` + `onPointerMove` (sin librerías externas).
- **Resize**: handles en los bordes.
- **Z-order**: array de `windowId[]` en estado global; foco en click eleva la ventana.
- **Minimizar / maximizar / cerrar**: botones estilo WinX en el titlebar.
- **Snap**: zona de snap en bordes del viewport (50%/50% o cuartos) al arrastrar cerca del borde.

> No se usa ninguna librería de windowing externa. La implementación es propia para mantener coherencia con el WinX Design Language.

### 4.5 Sincronización de tema en tiempo real

Cuando el usuario cambia el tema en el equipo WinX, `jarwinx-serverd` emite un evento por WebSocket (`/api/events`):

```json
{ "type": "theme_changed", "theme": { ... } }
```

El shell actualiza el `ThemeProvider` de MUI sin recargar la página, y los iframes reciben el evento vía `postMessage` para que puedan adaptar sus estilos internos.

### 4.6 Modo Kiosk

Si `kiosk_mode = true` en la configuración, el shell no muestra escritorio, barra de tareas ni launcher: arranca directamente en la app configurada en `kiosk_app_id`, en pantalla completa. Pensado para TVs y pantallas compartidas.

---

## 5. Seguridad

### 5.1 Niveles de exposición y defensa por defecto

| Nivel | Configuración | Estado por defecto | Riesgo |
| --- | --- | --- | --- |
| Deshabilitado | `systemctl disable jarwinx-serverd` | ✅ **Default** | Ninguno |
| Localhost | `host = "127.0.0.1"` | Opt-in 1 | Solo el propio equipo |
| LAN | `host = "0.0.0.0"` + regla nftables auto | Opt-in 2 | Red local (requiere contraseña WinX) |
| Internet | Requiere túnel externo (Tailscale, WireGuard) | ❌ Sin soporte nativo | Alto — responsabilidad del usuario |

JarWinX Server **no abre puertos a internet** por sí solo. Para acceso remoto fuera de la LAN se recomienda Tailscale u otra VPN.

### 5.2 Controles de seguridad activos

| Control | Implementación |
| --- | --- |
| Autenticación | PAM + JWT Ed25519 (HttpOnly, Secure, SameSite=Strict) |
| Rate limiting login | `tower_governor` — 5 intentos / min / IP |
| TLS | `tokio-rustls` + certificado autogenerado o del usuario |
| CSP | `Content-Security-Policy: default-src 'self'; frame-src 'self'` |
| CORS | Deshabilitado por defecto. Configurable con lista de orígenes. |
| Aislamiento de apps | iframe `sandbox` + CSP por frame |
| AKI whitelist | Lista explícita de tools + allowlist de paths |
| Sin credenciales almacenadas | Validación delegada a PAM, sin DB de contraseñas propia |
| Logs de auditoría | Todo acceso a AKI bridge queda en log firmado |

### 5.3 Modelo de amenazas

| Amenaza | Mitigación |
| --- | --- |
| Acceso no autorizado a la red | Contraseña WinX obligatoria + TLS |
| XSS en app web | iframe sandbox + CSP estricto |
| App maliciosa accede a AKI | Whitelist explícita + PAM del usuario |
| Robo de token de sesión | HttpOnly + SameSite=Strict + HTTPS obligatorio |
| Enumeración de apps | `/api/apps` solo disponible con sesión válida |
| Exfiltración de archivos | Path allowlist en AKI bridge; sin acceso a `/etc/`, `/proc/` |

---

## 6. Integración con el ecosistema WinX

### 6.1 Control desde WinX Settings

JarWinX Server se gestiona desde `WinX Settings → Red y Acceso Remoto → JarWinX Server`:

- Activar/desactivar el servicio.
- Ver conexiones activas (IP, usuario, app en uso).
- Gestionar apps expuestas (lista de checkboxes).
- Gestionar whitelist de tools AKI.
- Descargar el certificado TLS para importar en otros dispositivos.
- Ver logs de acceso en tiempo real.

### 6.2 Posición en tiers

| Componente | Tier | Lenguaje | Descripción |
| --- | --- | --- | --- |
| `jarwinx-serverd` | **3** | Rust / Axum | Daemon HTTP server. No bloquea boot. |
| `jarwinx-web-shell` | **3** | React + MUI | SPA servida por `jarwinx-serverd`. |
| Panel en WinX Settings | **2** | TypeScript (React+MUI sobre winx-jr) | Sección `JarWinX Server` en `winxos-settings`. |
| `@winxos/web-bridge` | SDK web | TypeScript | Lib para apps que quieran usar el bridge AKI. |

### 6.3 Relación con otros servicios

- **JarWinX Mesh** (`08_InterWinX_com.md`): complementario. Mesh es para agentes IA entre equipos WinX (mTLS + protocolo wxmesh). JarWinX Server es para acceso humano desde navegador genérico. No se solapan.
- **WinX Privacy Firewall**: cuando `host = "0.0.0.0"`, `jarwinx-serverd` llama a la API de nftables para añadir la regla de entrada en el puerto configurado. Al desactivar el servicio, elimina la regla.
- **AKI / MCP Broker**: `jarwinx-serverd` actúa como cliente AKI a través del UNIX socket, con las mismas restricciones que cualquier otro cliente Tier 3.

---

## 7. SDK para apps — `@winxos/web-bridge`

Las apps `.wxapp` que quieran ser compatibles con JarWinX Server deben:

1. Tener un **build target web** (`bun build --target browser --outdir dist/`).
2. Declarar en su manifiesto `winx.json` que soportan modo web: `"web": true`.
3. Usar `@winxos/web-bridge` para invocar tools AKI en lugar de `@winxos/aki` (que solo funciona en modo nativo).

```ts
// Detección automática de entorno
import { getRuntime } from "@winxos/runtime-detect";

const runtime = getRuntime(); // "native" | "web"

if (runtime === "native") {
  const { Aki } = await import("@winxos/aki");
  // ...
} else {
  const { WebBridge } = await import("@winxos/web-bridge");
  // ...
}
```

La plantilla `bun create winx-app` generará este patrón automáticamente en apps nuevas.

---

## 8. Roadmap

| Versión | Hito JarWinX Server |
| --- | --- |
| **v1.3** | `jarwinx-serverd` v0.1: auth PAM + servicio apps estáticas + tema sync. Web Shell v0.1: login, launcher, ventanas básicas, iframes. |
| **v1.4** | AKI bridge WebSocket. `@winxos/web-bridge` SDK. Panel en WinX Settings. Modo kiosk. |
| **v1.5** | 2FA TOTP. Notificaciones en tiempo real. Snap de ventanas. Modo móvil (responsive). |
| **v2.0** | Multi-usuario (un servidor, varios usuarios del equipo con sesiones independientes). API pública documentada (OpenAPI 3.1). Extensiones de shell como `.wxapp`. |

---

## 9. Acciones derivadas (pre-ADR)

- [ ] Abrir issue `tier3/jarwinx-server` + `design-discussion`.
- [ ] Redactar ADR-0018: decisión de stack (Axum vs. alternativas) y modelo de seguridad.
- [ ] Definir esquema completo de `jarwinx-server.toml` (JSON Schema / Rust `serde`).
- [ ] Definir protocolo `@winxos/web-bridge` (mensajes postMessage + tipos TypeScript).
- [ ] Diseñar mockups del JarWinX Web Shell (Figma / Penpot) antes de implementar.
- [ ] Evaluar `tower_governor` para rate-limiting o implementación propia.
- [ ] Añadir target `bun build --target browser` a la plantilla `winx-app` del SDK.
- [ ] Actualizar `docs/06_Fuentes_OSS.md` con Axum, tower-http, tokio-rustls, jsonwebtoken, pam (crate).

---

## 10. Referencias

- [03_Desktop_y_Servicios.md §11](03_Desktop_y_Servicios.md) — WinX-JR, formato `.wxapp`, SDK WinX-AF.
- [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) — catálogo de apps `.wxapp`.
- [08_InterWinX_com.md](08_InterWinX_com.md) — JarWinX Mesh (federación entre equipos WinX).
- [ADR-0003](decisions/ADR-0003-privacy-by-design.md) — privacidad por diseño.
- [ADR-0035](decisions/ADR-0035-bun-as-winx-jr-runtime.md) — WinX-JR runtime.
- Dependencias externas: [Axum](https://github.com/tokio-rs/axum) (MIT) · [tower-http](https://github.com/tower-rs/tower-http) (MIT) · [tokio-rustls](https://github.com/rustls/tokio-rustls) (MIT/Apache 2.0) · [pam crate](https://github.com/1wilkens/pam) (MIT/Apache 2.0).

---

**Anterior**: [08_InterWinX_com.md](08_InterWinX_com.md) · **Siguiente**: [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md)
