# ADR-0037: JarWinX Server — acceso remoto vía navegador a apps `.wxapp` y AKI

- **Estado**: aceptado (aprobación humana 2026-05-29)
- **Tier afectado**: 3 (servicio opcional) + SDK transversal (`@winxos/web-bridge`)
- **Autores**: @core-team
- **Fecha**: 2026-05-20

## Contexto

Las apps `.wxapp` del ecosistema WinX son, técnicamente, proyectos web
TypeScript/React compilados con `bun build`. El runtime nativo (`winx-jr`,
ADR-0035) las ejecuta como binarios single-file en el equipo.

Sin embargo, la misma base de código puede emitirse como bundle de navegador
(`bun build --target browser`). Esto abre la posibilidad de exponer las apps
del equipo a otros dispositivos vía un servidor HTTP local sin reescribirlas.

Casos de uso:

1. Acceso remoto personal (tablet, portátil secundario, TV del hogar).
2. Colaboración en LAN (compartir apps con colegas en sala/laboratorio).
3. Modo kiosk (una app a pantalla completa para presentación o pantalla compartida).
4. Acceso institucional (organización centraliza apps WinX-JR para empleados,
   sin instalar nada en el cliente).

Hoy no existe ningún componente que cubra este escenario. JarWinX Mesh
(`08_InterWinX_com.md`) cubre **federación inter-IA** entre equipos WinX, pero
no acceso humano genérico desde un navegador estándar.

Restricciones obligatorias del proyecto que cualquier solución debe respetar:

- **Privacidad por diseño** (ADR-0003): deny-all egress por defecto, sin
  telemetría, sin servicios cloud externos.
- **Licencias OSI-approved** (ADR-0004): todas las dependencias del runtime
  deben ser MIT / Apache 2.0 / BSD compatibles.
- **No exponer AKI a la red** (`01_Arquitectura_Kernel.md §4`): AKI permanece
  accesible solo por UNIX socket local; cualquier exposición externa pasa por
  una capa intermedia con whitelist explícita.
- **No bloquear el arranque** (Tier 3): el servicio debe ser opt-in,
  arrancable y detenible sin afectar al boot.
- **Framework UI estándar React + MUI** (`03_Desktop_y_Servicios.md §11.2`).

## Decisión

WinX desarrolla **JarWinX Server**: un servicio Tier 3 opcional compuesto por
dos piezas que se distribuyen y configuran juntas.

### 1. Stack del daemon: **Axum 0.8** (Rust) + **tower-http** + **tokio-rustls**

| Capa | Crate | Licencia |
| --- | --- | --- |
| Framework HTTP | `axum` 0.8 | MIT |
| Middleware (fs, CORS, gzip, tracing) | `tower-http` 0.6 | MIT |
| Runtime async | `tokio` 1.x | MIT |
| TLS | `tokio-rustls` 0.26 + `rustls` 0.23 | MIT / Apache 2.0 / ISC |
| JWT | `jsonwebtoken` 9.x | MIT |
| Autenticación PAM | `pam` 2.x | MIT / Apache 2.0 |

Razones:

- **`forbid(unsafe_code)`** en Axum → coherente con la disciplina Rust del proyecto.
- Reutiliza el ecosistema Tokio ya presente (`jarwinx-flowd`, `jarwinx-mesh`, `jarwinx-meetd`).
- WebSocket nativo + `ServeDir` para apps web sin librerías extra.
- Sin dependencia externa de runtime (vs. Caddy / nginx).

### 2. UI: **JarWinX Web Shell** \u2014 React 18 + Material UI v6

Coherente con el estándar definido en ADR posterior a 0014
(React+MUI obligatorio para todas las apps `.wxapp` UI). Servido como assets
estáticos por `jarwinx-serverd` en `/shell/*`.

### 3. Modelo de exposición \u2014 opt-in por niveles

| Nivel | Configuración | Estado por defecto |
| --- | --- | --- |
| Deshabilitado | `systemctl disable jarwinx-serverd` | ✅ **Default** |
| Localhost | `host = "127.0.0.1"` | Opt-in 1 |
| LAN | `host = "0.0.0.0"` + regla nftables auto | Opt-in 2 |
| Internet | VPN externa (Tailscale, WireGuard) | ❌ Sin soporte nativo |

JarWinX Server **no abre puertos a internet** por sí solo. Para acceso fuera de
la LAN, el usuario debe usar un túnel VPN bajo su responsabilidad.

### 4. Autenticación \u2014 PAM + JWT Ed25519

- Credenciales validadas contra **PAM** (`/etc/pam.d/winx-server`).
- JarWinX Server **no almacena contraseñas propias**.
- Token JWT firmado con clave Ed25519 generada en primer arranque,
  cookie `HttpOnly; Secure; SameSite=Strict`.
- Rate limiting: 5 intentos / minuto / IP (`tower_governor`).
- 2FA TOTP opcional desde v1.5.

### 5. AKI Bridge \u2014 whitelist explícita

Las apps web invocan tools MCP del AKI únicamente a través del bridge
WebSocket `WS /api/aki`. Tools y paths deben estar en
`[aki.whitelist]` del fichero de configuración. Bloqueado por defecto.

Rutas siempre prohibidas (no override): `/etc/`, `/proc/`, `/sys/`,
`/run/winx/`. Toda llamada al bridge se registra en log de auditoría
(`/var/log/winx/jarwinx-server-aki.log`).

### 6. SDK \u2014 `@winxos/web-bridge`

Librería TypeScript publicada en el workspace compartido `apps/sdk/packages/`.
Permite a las apps detectar runtime (`native` | `web`) y usar el cliente AKI
adecuado en cada caso. La plantilla `bun create winx-app` genera el patrón
automáticamente.

### 7. Posición en la matriz de tiers

| Componente | Tier | Lenguaje |
| --- | --- | --- |
| `jarwinx-serverd` | 3 | Rust + Axum |
| `jarwinx-web-shell` (.wxapp web) | 3 | React + MUI |
| Panel WinX Settings | 2 | TypeScript (React+MUI sobre winx-jr) |
| `@winxos/web-bridge` (SDK) | transversal | TypeScript |

## Alternativas consideradas

### Alternativa A \u2014 Caddy como reverse proxy + binarios separados

- Pros: HTTPS automático (ACME), excelente rendimiento, configuración simple.
- Contras: dependencia externa en Go; no integra nativamente con PAM ni con
  el UNIX socket del AKI; añade un binario más en la ISO base; complica el
  modelo de privilegios.
- **Descartada**: Axum + Rust permite integración nativa sin proxy intermedio.

### Alternativa B \u2014 actix-web

- Pros: benchmarks puros ligeramente superiores a Axum.
- Contras: actor model menos idiomático; ecosistema de middleware más cerrado;
  no comparte tan bien código con `jarwinx-flowd` / `jarwinx-meshd` que ya usan
  Axum/Tower.
- **Descartada**: la consistencia de stack pesa más que ~5% de RPS.

### Alternativa C \u2014 Servidor en TypeScript sobre WinX-JR (Hono o Express)

- Pros: mismo lenguaje que el frontend.
- Contras: un servicio de sistema con auth, TLS y bridge MCP requiere el
  aislamiento y la seguridad de Rust; eleva la superficie de ataque (`eval`,
  prototype pollution); peor consumo de memoria para conexiones simultáneas.
- **Descartada**: los servicios de sistema en WinX son Rust por política
  (ADR-0001 §3).

### Alternativa D \u2014 VNC / RDP / Apache Guacamole

- Pros: soluciones maduras de escritorio remoto.
- Contras: transmiten pixels (alto ancho de banda); no aprovechan que las
  apps `.wxapp` son web bundles; experiencia no nativa web; Guacamole añade
  un stack Java enorme; problemas de privacidad con servicios típicos.
- **Descartada**: no encaja con la naturaleza web de las `.wxapp`.

### Alternativa E \u2014 Servir apps directamente (sin shell)

- Pros: simplicidad máxima.
- Contras: pierde la experiencia de escritorio coherente; no permite
  multitarea ni sincronización de tema; no integra con AKI; usuarios no
  pueden cambiar entre apps fluidamente.
- **Descartada**: el shell aporta el valor diferencial frente a "URLs sueltas".

## Consecuencias

### Positivas

- WinX gana una superficie de acceso remoto sin servicios cloud.
- Las apps `.wxapp` se convierten automáticamente en accesibles desde
  cualquier navegador (zero-install para el cliente) sin reescribirlas.
- Modelo de exposición opt-in escalonado: deshabilitado → localhost → LAN →
  VPN; ninguna sorpresa de exposición.
- La reutilización del stack (Axum, Tokio, Rust) reduce mantenimiento.
- El SDK `@winxos/web-bridge` se publica una sola vez y todas las apps lo
  consumen desde el workspace compartido (`apps/node_modules/`).
- Compatibilidad con kiosk facilita despliegues en TV / pantallas compartidas.

### Negativas / riesgos

- Nuevo daemon = nueva superficie de ataque. Mitigado por: PAM, JWT corto,
  rate limiting, sandbox de iframes, CSP estricta, AKI whitelist, sin
  almacenamiento de credenciales.
- Las apps que quieran modo web deben tener su lógica de servidor *no* en
  el lado app (es servida estática). Cualquier llamada con privilegios debe
  pasar por el AKI bridge → puede requerir nuevas tools MCP.
- El web shell debe ofrecer una experiencia "lo bastante" como WinX nativo
  sin caer en una segunda implementación divergente del desktop.
- Mantenimiento de mockups + design system MUI custom (Fluent-inspired).

### Acciones derivadas

- [ ] Abrir issue `tier3/jarwinx-server` + `design-discussion`.
- [ ] Definir esquema completo `jarwinx-server.toml` (Rust `serde` + JSON Schema).
- [ ] Definir protocolo `@winxos/web-bridge` (mensajes `postMessage` + tipos TS).
- [ ] Bootstrap del crate `apps/jarwinx-server/` (Rust workspace).
- [ ] Bootstrap del paquete `apps/wxapps/jarwinx-web-shell/`.
- [ ] Bootstrap del paquete `apps/sdk/packages/@winxos/web-bridge/`.
- [ ] Plantilla `bun create winx-app` con dual target (native + browser).
- [ ] Plugin `jarwinx-server-settings` para WinX Settings (panel Tier 2).
- [ ] Auditar `tower_governor` o implementar rate-limiter propio.
- [ ] Actualizar `docs/06_Fuentes_OSS.md` con nuevas dependencias.
- [ ] Documentar en `docs/10_Catalogo_Servicios.md` (cuando exista).

## Verificación

- `cargo clippy --deny warnings` + `cargo test` pasan en x86_64 y aarch64.
- Test de integración: login PAM mock + listado de apps + servicio estático
  de un bundle web mínimo + WebSocket echo → en QEMU ambas arch.
- Auditoría tcpdump con `host = "127.0.0.1"`: cero egress al exterior.
- Auditoría tcpdump con `host = "0.0.0.0"`: solo tráfico de y hacia clientes
  autenticados; ninguna conexión saliente espontánea.
- `jarwinx-serverd` no aparece en la cadena de boot del sistema mínimo
  (`winx-minimal`); solo arranca si el usuario lo habilita en WinX Settings.
- Test del modelo de threat: intento de invocar tool fuera de whitelist
  devuelve 403 y queda registrado en log.

## Referencias

- Documentos: [09_JarWinX_Server.md](../09_JarWinX_Server.md),
  [03_Desktop_y_Servicios.md §11](../03_Desktop_y_Servicios.md),
  [08_InterWinX_com.md](../08_InterWinX_com.md)
- ADRs relacionados: ADR-0003 (privacidad), ADR-0035 (winx-jr),
  ADR-0004 (licencias OSI), ADR-0007 (marca JarWinX), ADR-0036 (JarWinX Flow)
- Dependencias externas: [Axum](https://github.com/tokio-rs/axum) (MIT),
  [tower-http](https://github.com/tower-rs/tower-http) (MIT),
  [tokio-rustls](https://github.com/rustls/tokio-rustls) (MIT/Apache 2.0)
