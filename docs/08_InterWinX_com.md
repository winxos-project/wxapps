# 08 — Inter-WinX Communication (JarWinX Mesh)

> Documento de análisis técnico y especificación inicial del subsistema **Inter-WinX Communication**: una capa Tier 3 opcional que permite que **agentes IA de terceros** (locales o remotos) y **otros equipos WinX** se federen formando una **red de agentes MCP** para compartir contexto, datos y ejecutar acciones conjuntas — **sin romper la privacidad por diseño** ni la separación estricta de tiers definida en el resto del proyecto.
>
> Componente principal propuesto: **`jarwinx-mesh`** (servicio Tier 3) + protocolo **MCP-over-mTLS** (`wxmesh/1`) + bridge de solo-lectura/audit hacia el AKI local.
>
> Estado: **propuesta de diseño** (pre-ADR). Release objetivo: **v1.3** (post-MVP). Requiere ADR-0012 antes de cualquier merge en `subsystems/` o `apps/`.

---

## 0. TL;DR

WinX ya tiene un MCP Broker local (AKI) accesible solo por `UNIX socket /run/winx/aki.sock` con política deny-all (ver [01_Arquitectura_Kernel.md §4](01_Arquitectura_Kernel.md)). Esto es deliberado y **no se modifica**.

Para habilitar redes de agentes y comunicación inter-equipo, se añade un **daemon Tier 3 opcional** (`jarwinx-mesh`) que:

1. Termina conexiones de red entrantes/salientes con **mTLS + Noise XX** sobre identidades Ed25519.
2. Traduce frames `wxmesh/1` (MCP-over-mesh) a llamadas MCP locales contra el AKI, sujetas a una **capa de capabilities federadas** estricta (capabilities ≠ permisos AKI).
3. No expone nunca el AKI directamente a la red; cada tool federada se materializa como una **tool proxy** distinta, con su propio `manifest.toml` y su propia entrada en `WinX Settings → IA/MCP → Federación`.
4. Por defecto: **deshabilitado**, sin sockets escuchando, sin discovery activa, sin peers configurados.

JarWinX Mesh es a la comunicación inter-IA lo que el firewall `nftables` es a la red: una superficie controlada, auditable y reversible, separada de los servicios que protege.

---

## 1. Motivación y casos de uso

### 1.1 Necesidades detectadas

| # | Caso de uso | Quién lo necesita | Estado actual en WinX |
| --- | --- | --- | --- |
| 1 | Conectar un IDE remoto (IDEs/agentes externos, opencode) a un WinX de desarrollo | Devs que SSH-ean a un workstation WinX | No posible (AKI solo UNIX socket) |
| 2 | Federar dos workstations WinX para que un agente coordinador (en el laptop) ejecute herramientas en el desktop (compilar, lanzar QEMU, leer ficheros) | Equipos pequeños y home-labs | No posible |
| 3 | Permitir que un agente externo (otra IA, no WinX) consuma tools MCP de WinX bajo capabilities estrictas y revocables | Integradores y power users | No posible |
| 4 | Compartir contexto entre JarWinX Shell de N equipos (resultados de búsqueda, snippets, transcripciones de JarWinX Meet) bajo opt-in explícito | Equipos colaborativos | No posible |
| 5 | Ejecutar **inferencia distribuida** sencilla (un nodo aporta GPU para STT/TTS o LLM, otro consume) sin pasar por cloud | Quien tiene un equipo con GPU y otro sin | winx-models (llama.cpp) soporta servidor remoto pero queda fuera del modelo de permisos AKI |
| 6 | Auditoría centralizada de un parque pequeño de equipos WinX (logs `aki-audit.log` agregados a un nodo "controller") | Sysadmins | No posible sin syslog clásico |

### 1.2 Lo que NO es Inter-WinX

- **No** es un sustituto del WinX Store (que es Tier infra, no Tier 3). El Store distribuye `.wxpkg`/`.wxapp` firmados, no es un canal de agentes.
- **No** es un sistema de mensajería persona-persona ni VoIP (eso lo cubre JarWinX Meet, ADR-0010).
- **No** es un protocolo de clustering tipo Kubernetes ni Erlang/OTP; no hay leader election, no hay state replication automática.
- **No** habilita administración remota interactiva tipo SSH/RDP. Para shell remota se usa OpenSSH (Tier 4).
- **No** introduce cuenta cloud, broker centralizado ni servicio de directorio externo. Toda federación es punto-a-punto o malla privada.

### 1.3 Principios rectores (no negociables)

1. **Opt-in absoluto.** `jarwinx-mesh` se instala vía `.wxpkg`, no entra en la ISO base. Tras instalar, sigue **deshabilitado** hasta que el usuario lo arranque desde Settings.
2. **Deny-all por defecto.** Cero peers de confianza preconfigurados. Cero tools federadas habilitadas. Cada peer y cada tool requieren autorización humana explícita.
3. **Privacidad transitiva.** Si un agente remoto pide una tool federada, la auditoría local registra **el peer**, **el agente remoto**, **el tool**, **los argumentos** y **el resultado** en `/var/log/winx/mesh-audit.log` (append-only, signed chain).
4. **El AKI nunca sale a la red.** No se expone `/run/winx/aki.sock` por TCP/UDP/QUIC ni se proxypaisa transparentemente. `jarwinx-mesh` reimplementa la superficie expuesta con un mapper explícito.
5. **Sin telemetría.** Cero pings, cero "phone home", cero heartbeats al exterior de la malla configurada. Discovery local opcional (mDNS) y manual (pinning por fingerprint).
6. **Reversible.** `winxos-pkg remove jarwinx-mesh` deja el sistema idéntico a no haberlo instalado (excepto los logs de auditoría, que se conservan según política).
7. **Multi-arquitectura.** Funciona idéntico en x86-64 y aarch64 (ver §11).

---

## 2. Encaje en el modelo de tiers

```
┌────────────────────────────────────────────────────────────────────────────┐
│  Tier 4 ADDONS         (sin cambios)                                       │
├────────────────────────────────────────────────────────────────────────────┤
│  Tier 3 SERVICIOS                                                          │
│   ├─ JarWinX Shell, JarWinX Speech, JarWinX Meet (existentes)                       │
│   └─ jarwinx-mesh  ← NUEVO (este documento)                                   │
│        ├─ jarwinx-meshd      (daemon Rust)                                    │
│        ├─ jarwinx-mesh-cli   (CLI de control)                                 │
│        ├─ jarwinx-mesh-gui   (módulo React+MUI en WinX Settings)            │
│        └─ libwxmesh.so    (cliente para apps locales)                      │
├────────────────────────────────────────────────────────────────────────────┤
│  Tier 2 DESKTOP                                                            │
│   └─ WinX Settings → IA/MCP → "Federación" (módulo nuevo)                  │
├────────────────────────────────────────────────────────────────────────────┤
│  Tier 1 SISTEMA BASE                                                       │
│   └─ winxos-services SCM gestiona la unidad `jarwinx-mesh.service`              │
├────────────────────────────────────────────────────────────────────────────┤
│  Tier 0 KERNEL                                                             │
│   └─ AKI / MCP Broker SIN CAMBIOS — sigue siendo UNIX-only                 │
└────────────────────────────────────────────────────────────────────────────┘
```

**Reglas que se conservan**:

- Tier 0 sigue arrancando sin AKI; AKI sigue arrancando sin `jarwinx-mesh`.
- Tier 2 (Desktop) **no requiere** `jarwinx-mesh` para arrancar; el módulo "Federación" de Settings aparece como "no instalado" si falta.
- Tier 3 daemons opcionales: `jarwinx-mesh.service` no entra en `multi-user.target` por defecto, ni siquiera tras instalación. Hay que habilitarlo (`winxos-services enable jarwinx-mesh`).

---

## 3. Arquitectura del componente

### 3.1 Vista de alto nivel

```
                ┌──────────────────────────────────────────────┐
                │ Equipo WinX-A                                │
                │                                              │
                │  JarWinX Shell ──► /run/winx/aki.sock ──► AKI   │
                │                       ▲                      │
                │                       │ UNIX-only            │
                │                       │                      │
                │  jarwinx-meshd ──────────┘                      │
                │     ▲                                        │
                │     │ wxmesh/1 (mTLS + Noise XX)             │
                │     ▼                                        │
                │  TCP 4744 / QUIC 4744                        │
                └─────────────┬────────────────────────────────┘
                              │
              Internet / LAN  │  (firewall WinX nftables)
                              │
                ┌─────────────▼────────────────────────────────┐
                │ Equipo WinX-B  o  Agente externo MCP         │
                │                                              │
                │  jarwinx-meshd  ◄──► wxmesh/1  ◄──►  agent      │
                └──────────────────────────────────────────────┘
```

### 3.2 Componentes internos de `jarwinx-meshd`

| Módulo | Responsabilidad | Lenguaje |
| --- | --- | --- |
| `transport` | TCP 4744 (TLS 1.3) y QUIC 4744 (HTTP/3 + RawQUIC) | Rust + `quinn` + `rustls` |
| `handshake` | Noise XX sobre la sesión TLS (defensa en profundidad, fingerprint pinning) | Rust + `snow` |
| `identity` | Claves de nodo Ed25519, fingerprint SHA-256, rotación | Rust + `ed25519-dalek` |
| `peer_store` | DB de peers conocidos (sled o sqlite) con estado `pending / trusted / revoked` | Rust + `sqlx`/`sled` |
| `discovery` | mDNS/DNS-SD `_wxmesh._tcp.local` (LAN, opcional) + lista estática de peers | Rust + `mdns-sd` |
| `cap_engine` | Evaluación de capabilities federadas (ver §6) | Rust |
| `mcp_proxy` | Cliente AKI local (UNIX socket) + serializador wxmesh/1 | Rust |
| `audit` | Log append-only firmado (`/var/log/winx/mesh-audit.log`) con hash chain | Rust |
| `revocation` | Sincronización opcional de listas de revocación con `keys.winxos.eu` | Rust |

### 3.3 Procesos y sockets

| Recurso | Path | Permisos | Notas |
| --- | --- | --- | --- |
| Daemon | `/usr/bin/jarwinx-meshd` | 0755 root | Drops privileges a `_jarwinxmesh:_jarwinxmesh` tras `bind()` |
| Config | `/etc/winx/jarwinx-mesh/config.toml` | 0640 `_jarwinxmesh` | Solo root edita, daemon lee |
| State DB | `/var/lib/winx/jarwinx-mesh/peers.db` | 0600 `_jarwinxmesh` | Peer store |
| Audit | `/var/log/winx/mesh-audit.log` | 0640 `_jarwinxmesh:adm` | Append-only (`chattr +a`) |
| Control socket | `/run/winx/mesh.sock` | 0660 `_jarwinxmesh:winx` | Para CLI/GUI local |
| Bridge → AKI | `/run/winx/aki.sock` | 0660 (provisto por AKI) | Solo conexión saliente del daemon |
| Sockets red | TCP 4744 + UDP/QUIC 4744 | — | Solo si `[transport].enabled = true` |

Puerto **4744** (`0x1288`) propuesto como IANA-style private/experimental hasta registrar oficialmente. El usuario puede reasignarlo.

### 3.4 Diagrama de capas del protocolo

```
┌──────────────────────────────────────────────────────────┐
│  L7  wxmesh/1   (JSON-RPC 2.0 framed, MCP semantics)     │
├──────────────────────────────────────────────────────────┤
│  L6  Noise_XX_25519_ChaChaPoly_BLAKE2s   (over TLS app)  │
├──────────────────────────────────────────────────────────┤
│  L5  TLS 1.3 (rustls, mTLS, ALPN="wxmesh/1")             │
├──────────────────────────────────────────────────────────┤
│  L4  TCP 4744  |  QUIC 4744 (HTTP/3 carrier opcional)    │
└──────────────────────────────────────────────────────────┘
```

Razón del doble-túnel (TLS+Noise): TLS aporta interop con middleboxes y CAs internas; Noise aporta forward-secrecy adicional y, sobre todo, **fingerprint pinning** independiente de la PKI (defensa contra CA comprometida o MITM con cert válido). Coste: ~1 KB de handshake extra, despreciable.

---

## 4. Protocolo `wxmesh/1`

### 4.1 Framing

JSON-RPC 2.0 sobre stream binario length-prefixed (varint u32, big-endian, máx 16 MiB por frame). Codificación: **CBOR** (no JSON textual) para reducir overhead y ambigüedad numérica. Negociado vía ALPN `wxmesh/1`.

### 4.2 Métodos núcleo

| Método | Dirección | Descripción |
| --- | --- | --- |
| `hello` | bidireccional | Anuncia versión, capabilities ofrecidas, identidad firmada |
| `auth.challenge` / `auth.proof` | bidireccional | Prueba de posesión de clave privada (Ed25519 sobre nonce) |
| `cap.list` | cliente→servidor | Lista de tools federadas disponibles para *este* peer |
| `cap.describe` | cliente→servidor | Manifest de una tool (esquema JSON Schema, costes, side-effects) |
| `cap.invoke` | cliente→servidor | Invocación de tool con args; respuesta puede ser stream |
| `cap.cancel` | cliente→servidor | Cancela una invocación en curso |
| `event.subscribe` / `event.unsubscribe` | cliente→servidor | Para tools de tipo stream (ej. `fs.watch`) |
| `audit.tail` | cliente→servidor | Suscripción a auditoría (requiere capability `audit:read`) |
| `ping` | bidireccional | Liveness; **nunca** se considera telemetría |

### 4.3 Diferencias con MCP estándar

| Aspecto | MCP local (Anthropic) | wxmesh/1 |
| --- | --- | --- |
| Transporte | stdio / SSE / WebSocket | TCP+TLS+Noise / QUIC |
| Identidad | implícita (proceso local) | Ed25519 explícita |
| Capabilities | basadas en confianza del proceso | tokens criptográficos por peer (ver §6) |
| Streaming | SSE | frames CBOR multiplexados (canal lógico por invocación) |
| Auditoría | opcional | obligatoria y firmada |

Mantenemos la **semántica** MCP (tools, prompts, resources) para que un cliente MCP genérico pueda hablar `wxmesh/1` con un shim ligero.

### 4.4 Identidad de nodo

- Clave maestra Ed25519 generada en primera ejecución, almacenada cifrada con clave derivada de TPM2 si está presente (fallback: keyring del usuario root via libsecret o fichero 0600).
- Fingerprint público: `wxmesh1:<base32(sha256(pubkey))>` (longitud 56 chars, sin padding). Mostrado siempre con espacios cada 4 chars para verificación humana.
- Rotación: comando `jarwinx-mesh-cli identity rotate` genera nueva clave y firma cross-sig con la anterior durante 30 días.
- Revocación: lista local `revoked.json` + opcional `keys.winxos.eu/revocations.json.minisig` (descarga manual, no auto-pull).

---

## 5. Modelos de federación

WinX define **tres modos** de federación, exclusivos por configuración:

### 5.1 Modo `client-only` (default si se habilita)

El nodo solo **consume** tools de peers remotos. No abre sockets escuchando. Caso típico: un laptop que orquesta agentes en un desktop con GPU.

### 5.2 Modo `peer` (malla privada)

El nodo **escucha y consume**. Solo acepta peers cuya fingerprint esté en `trusted_peers.toml`. Sin discovery automática salvo que el usuario active mDNS LAN.

Topología recomendada: **full mesh** de 2 a 8 nodos. Más allá, considerar el modo siguiente.

### 5.3 Modo `hub` (concentrador opcional)

Un nodo actúa como hub: relays autenticados, almacena auditoría agregada, sirve descubrimiento estático. **No** es leader, **no** gestiona estado del sistema de los peers; solo enrutamiento y auditoría.

Implementación v1: hub = peer con flag `[mesh].role = "hub"` y endpoints `/v1/peers`, `/v1/audit-agg`. No requiere SW adicional.

### 5.4 Agentes externos (no-WinX)

Un agente que **no** corre sobre WinX (ej. un IDE/agente externo en macOS, un script Python con MCP client) puede hablar `wxmesh/1` si:

1. Posee una identidad Ed25519 propia.
2. Su fingerprint está marcada `trusted` en el nodo WinX.
3. El usuario WinX le asigna un **scope de capabilities** específico y limitado.

Se proveerá `libwxmesh` portable (Rust crate + binding C) y un shim MCP↔wxmesh para clientes que solo hablen MCP estándar.

---

## 6. Capabilities federadas

### 6.1 Modelo

Cada tool federada se describe por un **manifest TOML**:

```toml
# /etc/winx/jarwinx-mesh/caps/fs.read.federated.toml
id           = "fs.read@federated"
backed_by    = "fs.read"                  # tool AKI local
description  = "Lectura de ficheros locales para peers autorizados"
path_allow   = ["/home/dev/proyecto-foo/**", "/var/log/winx/**"]
path_deny    = ["/home/dev/.ssh/**", "/etc/shadow"]
max_bytes    = 4_194_304                  # 4 MiB por llamada
rate_limit   = "60/min"
peers_allow  = ["wxmesh1:abcd ef01 ...", "wxmesh1:1234 5678 ..."]
audit_level  = "full"                     # args + first 1 KiB de result
prompt_user  = false                      # no requiere confirmación interactiva
```

### 6.2 Reglas

1. **Una tool AKI nunca se expone "raw"** a la red. Siempre hay un manifest derivado que la restringe (al menos: peers permitidos, rate-limit, audit).
2. **El usuario crea/edita manifests** desde Settings → IA/MCP → Federación, no editando ficheros (aunque editarlos manualmente es válido).
3. **Sin wildcard de peers** (`peers_allow = ["*"]`) salvo que el usuario marque expresamente el flag `[mesh].allow_public_caps = true`, no recomendado.
4. **Cap composition**: un peer puede recibir N capabilities; el set efectivo es la intersección con las que el peer pida en `cap.list`.
5. **Confirmación interactiva** (`prompt_user = true`) genera notificación en JarWinX Shell / Settings; la invocación bloquea hasta aprobar (timeout configurable, default 60 s, default action `deny`).

### 6.3 Tools no federables (lista negra dura, compilada en binario)

| Tool AKI | Razón |
| --- | --- |
| `process.kill` (PID 1 o `_winx` system processes) | Daño irreparable |
| `reg.write` bajo `HKLM\Security\*` | SAM/LSA |
| `net.firewall.*` | Auto-trojan: un peer podría abrirse a sí mismo |
| `power.shutdown`, `power.reboot` | Disponibilidad |
| `pkg.install`, `pkg.remove` | Cadena de suministro |
| `svc.start`, `svc.stop` sobre `jarwinx-mesh.service`, `aki.service`, `winxos-init` | Auto-blindaje |
| `shell.exec` | Escapa el modelo de tools |

Para habilitar alguna de estas, el usuario debe **recompilar** `jarwinx-meshd` con `WINX_MESH_ALLOW_DANGEROUS=1`, lo que marca el binario en `winxos-pkg verify` como *tampered*.

### 6.4 Tools "compartir información" (nuevas, propias de mesh)

| Tool | Descripción | Audit |
| --- | --- | --- |
| `share.context.put` / `share.context.get` | KV-store federada de pequeño tamaño (≤64 KiB/clave, TTL obligatorio) | full |
| `share.file.offer` / `share.file.fetch` | Transferencia chunked SHA-256, opt-in por path | hash + size |
| `share.event.publish` / `share.event.subscribe` | Bus pub/sub topic-based, payload ≤16 KiB | topic + size |
| `share.inference.llm` | Proxy a winx-models local para que un peer use el modelo | prompt hash + tokens |
| `share.inference.stt` / `share.inference.tts` | Proxy a JarWinX Speech | duración audio + checksum |

Estas tools no existen en el AKI local: son **exclusivas** de `jarwinx-mesh`, viven en `subsystems/jarwinx-mesh/caps/share/` y comparten el mismo modelo de capabilities.

---

## 7. Descubrimiento de peers

### 7.1 Modos disponibles

| Modo | Tráfico generado | Alcance | Default |
| --- | --- | --- | --- |
| `static` | Ninguno (lista en config) | Cualquiera | **ON** |
| `mdns-lan` | mDNS multicast 224.0.0.251 / ff02::fb | LAN | OFF |
| `manual-import` | QR/fichero firmado | Cualquiera (out-of-band) | OFF |
| `hub-directory` | HTTPS al hub configurado | Malla privada | OFF |
| `internet-rendezvous` | — | — | **PROHIBIDO en v1.x** |

No habrá DHT, ni STUN/TURN público, ni servicio "find my WinX". Si el usuario quiere atravesar NAT, lo hace con Tailscale / WireGuard / túnel SSH bajo su responsabilidad, y `jarwinx-mesh` trata esa interfaz como cualquier otra LAN.

### 7.2 Trust on First Use (TOFU) — con fricción

Cuando aparece un peer nuevo (`pending`):

1. Notificación en JarWinX Shell + entrada en Settings → Federación.
2. Muestra fingerprint completa formateada en grupos de 4 caracteres.
3. Requiere confirmación humana **además de** introducir manualmente las primeras 8 chars del fingerprint en una caja de texto (anti-clic-trampa).
4. Solo entonces pasa a `trusted` con scope vacío. Las capabilities se asignan en un segundo paso.

---

## 8. Seguridad y modelo de amenaza

### 8.1 Amenazas consideradas

| ID | Amenaza | Mitigación |
| --- | --- | --- |
| T1 | Peer malicioso intenta `cap.invoke` no autorizada | `cap_engine` deny-by-default + `peers_allow` por manifest |
| T2 | Robo de clave de nodo | TPM2 sealing + revocación + cross-sig en rotación |
| T3 | MITM con CA comprometida | Noise pinning sobre TLS (defensa en profundidad) |
| T4 | Replay de `cap.invoke` | nonce + timestamp ±30 s + `nonce_seen` cache |
| T5 | Exfiltración masiva vía `share.file.fetch` | `max_bytes` por llamada + rate-limit + audit |
| T6 | Pivot lateral: peer pide más capabilities con el tiempo | sin auto-elevación; cada cap nueva → confirmación humana |
| T7 | Discovery activa filtra inventario de la LAN | mDNS OFF por defecto; cuando ON, anuncia solo fingerprint, no hostname ni servicios |
| T8 | DoS por peers conectándose en masa | rate-limit por IP + max 8 peers concurrentes por defecto + cgroup memory limit |
| T9 | Daemon `jarwinx-meshd` comprometido escala a root | seccomp filter estricto + `User=_jarwinxmesh` + `CapabilityBoundingSet=` vacío + `NoNewPrivileges=yes` + `ProtectSystem=strict` + `ProtectHome=read-only` + `ReadWritePaths=` mínimo |
| T10 | Manipulación de audit log | append-only (`chattr +a`) + hash chain firmado + opcional envío a hub con `audit:write` |
| T11 | Side-channel via cap.invoke (timing) | métricas de latencia no expuestas al peer; salida normalizada a múltiplos de 10 ms |
| T12 | Prompt injection: tool result contamina la decisión del agente | `jarwinx-meshd` no interpreta resultados; solo los reenvía. La defensa vive en el cliente (JarWinX Shell tiene aislamiento de canales) |

### 8.2 No-mitigaciones (asumidas)

- **No** protegemos contra el usuario root local que decida exponer tools peligrosas; eso es decisión informada.
- **No** se garantiza confidencialidad de los datos *después* de salir del nodo (un peer trusted puede hacer lo que quiera con lo recibido; es el modelo MCP estándar).

### 8.3 Auditoría — formato

`/var/log/winx/mesh-audit.log` — JSONL append-only, una línea por evento, con campos:

```json
{
  "ts": "2026-08-12T14:33:21.918Z",
  "seq": 184223,
  "prev_hash": "blake2s:...",
  "event": "cap.invoke",
  "peer_fp": "wxmesh1:abcd...",
  "peer_label": "laptop-dev",
  "agent_id": "example-agent/0.4.1",
  "cap": "fs.read@federated",
  "args_digest": "sha256:...",
  "result_status": "ok",
  "result_bytes": 1287,
  "latency_ms": 14,
  "sig": "ed25519:..."
}
```

Hash chain (`prev_hash` → `blake2s(line)`) firmada con la clave del nodo. Verificación con `jarwinx-mesh-cli audit verify`.

---

## 9. UX en WinX Settings

Nuevo módulo React perezoso en `apps/winxos-settings/src/sections/Mesh.tsx`:

```
WinX Settings → IA / MCP → Federación
├── [Resumen]      Estado, peers conectados, caps activas, ancho de banda
├── [Identidad]    Fingerprint propia, exportar, rotar, revocar
├── [Peers]        Lista (pending / trusted / revoked), por peer:
│                    ├── Capabilities asignadas (CRUD)
│                    ├── Auditoría reciente (últimos N)
│                    ├── Rate-limit observado
│                    └── Botón "Revocar" prominente
├── [Capabilities] Manifests TOML (editor + validador)
├── [Discovery]    Toggles: static / mdns-lan / hub
├── [Transporte]   Puerto, bind addr (default 127.0.0.1 + Tailscale iface), TLS cert
└── [Auditoría]    Filtros, exportar, verificar hash chain
```

Cada cambio destructivo (añadir peer, ampliar cap, deshabilitar audit) requiere **autenticación adicional** (winx-polkit prompt) más allá de la sesión gráfica.

---

## 10. CLI

`jarwinx-mesh-cli` (Rust, mismo binario que `jarwinx-meshd` por subcomandos):

```
jarwinx-mesh status
jarwinx-mesh identity show | rotate | export
jarwinx-mesh peer list | add <fp> [--label foo] | trust <fp> | revoke <fp>
jarwinx-mesh cap list | grant <peer-fp> <cap-id> | revoke <peer-fp> <cap-id>
jarwinx-mesh audit tail | verify [--from <seq>]
jarwinx-mesh test connect <host:port>
jarwinx-mesh discovery enable mdns-lan | disable mdns-lan
```

Todo subcomando que cambie estado pide confirmación TTY excepto con `--yes` y deja entrada en audit log.

---

## 11. Multi-arquitectura

Sin código `arch-specific` esperado. Dependencias verificadas:

| Crate | x86-64 | aarch64 | Notas |
| --- | --- | --- | --- |
| `tokio` | ✔ | ✔ | — |
| `rustls` (con `aws-lc-rs`) | ✔ | ✔ | aws-lc-rs ARMv8-Crypto aceleración |
| `quinn` | ✔ | ✔ | — |
| `snow` | ✔ | ✔ | Noise puro Rust |
| `ed25519-dalek` | ✔ | ✔ | NEON path opcional |
| `mdns-sd` | ✔ | ✔ | — |
| `sled` | ✔ | ✔ | — |

CI obligatorio (igual que el resto del repo): `cargo test` + `cargo clippy --deny warnings` + `cargo deny check` + integración QEMU x86-64 y aarch64 con dos nodos virtuales hablando `wxmesh/1`.

---

## 12. Empaquetado y release

| Artefacto | Tipo | Canal | Notas |
| --- | --- | --- | --- |
| `jarwinx-meshd` | `.wxpkg` | `stable`, `beta` | Servicio + CLI |
| `jarwinx-mesh-settings` | `.wxpkg` | mismo canal | Sección React+MUI para Settings |
| `libwxmesh` (Rust + C) | `.wxpkg` | mismo canal | Para apps que quieran integrarse |
| `wxmesh-shim` | `.wxpkg` | mismo canal | Adaptador MCP-estándar ↔ wxmesh/1 |

Distribución por el **WinX Store Server** (ver [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)) bajo categoría `system/mesh`. **Nunca preinstalado** en la ISO base.

---

## 13. Interacciones con otros componentes WinX

| Componente | Interacción | Nota |
| --- | --- | --- |
| AKI / MCP Broker | `jarwinx-meshd` es un **cliente más** del AKI; el broker no sabe que existe | Sin cambios en AKI |
| JarWinX Shell | Puede consumir `share.inference.llm` para offload de inferencia | Cliente, no servidor |
| JarWinX Speech | Expone `share.inference.stt/tts` cuando hay GPU/CPU sobrante | Opt-in |
| JarWinX Meet | Puede usar `share.context` para sincronizar transcripciones entre asistentes de varios participantes WinX | Caso de uso 4 §1.1 |
| WinX-JR | Apps `.wxapp` pueden importar `@winxos/mesh` (binding TS de `libwxmesh`) | Permiso `mesh:client` por app |
| Firewall WinX | Regla deny-all-in por defecto; `jarwinx-mesh` añade rule explícita TCP/UDP 4744 cuando se habilita transporte | Visible en Firewall GUI |
| winxos-services SCM | Gestiona unidad `jarwinx-mesh.service` | start/stop/status estándar |
| WinX Store | Distribuye los `.wxpkg` (no es Tier 3, es infra) | — |
| WinX Update | `jarwinx-mesh` se actualiza como cualquier addon, no como parte del sistema base | — |

---

## 14. Riesgos abiertos y decisiones pendientes

1. **Puerto IANA**: 4744 es provisional. Decidir si solicitar asignación oficial.
2. **TUF para revocación de claves de nodo**: ¿reutilizamos la root TUF del Store o claves independientes? (recomendación: **independientes**, dominio distinto, no mezclar zonas de confianza).
3. **NAT traversal**: descartado en v1.x. Reevaluar en v2.x si surge demanda real (posiblemente vía adapter Tailscale opcional).
4. **Soporte de WebTransport**: candidato para v1.4 (permite a browsers conectarse), pero amplía superficie de ataque.
5. **Federación con MCP "puro"**: shim funciona para conectar agentes externos. ¿Avanzamos a contribuir wxmesh/1 al estándar MCP upstream? Decisión en ADR-0012.
6. **Modelo de coste / quotas** para `share.inference.llm`: limitar tokens/día por peer. Diseño en v1.4.
7. **Audit aggregation**: protocolo del hub no detallado aún (probablemente reutilizar `audit.tail` con filtrado).

---

## 15. Plan de implementación

| Hito | Versión | Contenido |
| --- | --- | --- |
| H1 | v1.3-alpha | `jarwinx-meshd` + `wxmesh/1` transport TCP+TLS, sin Noise, sin GUI; CLI mínima; capabilities estáticas; manual de peering por fichero |
| H2 | v1.3-beta | Noise XX, QUIC, mDNS-LAN opcional, audit log firmado, tools `share.context.*` |
| H3 | v1.3 | Plugin Settings completo, tools `share.file.*` y `share.event.*`, shim MCP↔wxmesh, integración JarWinX Shell |
| H4 | v1.4 | `share.inference.*`, hub mode, revocación TUF-lite, quotas |
| H5 | v1.5 | WebTransport, federación con MCP estándar upstream (si decisión §14.5 = ✔) |

Pre-requisito de H1: aprobar **ADR-0012: Inter-WinX Mesh & wxmesh/1 protocol**. Sin ADR aprobado, no se crea ningún directorio en `subsystems/` ni `apps/`.

---

## 16. Cambios documentales asociados (a aplicar cuando se apruebe ADR-0012)

- [README.md](../README.md): añadir Tier 3 mention `jarwinx-mesh` (opcional) y entrada en tabla de docs.
- [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md): nueva sección Tier 3 "JarWinX Mesh".
- [05_ISO_v1_MVP.md](05_ISO_v1_MVP.md): añadir fila v1.3 en roadmap; confirmar **no entra en ISO v1.0**.
- [06_Fuentes_OSS.md](06_Fuentes_OSS.md): añadir crates `snow`, `quinn`, `mdns-sd`, `aws-lc-rs`, `sled` si no estaban.
- [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md): añadir categoría `system/mesh`.
- [Estructura_WinX_SRC.md](Estructura_WinX_SRC.md): añadir scaffolding `subsystems/jarwinx-mesh/` y `apps/winxos-settings/modules/mesh/`.
- `.github/PROJECT-GUIDELINES.md`: añadir JarWinX Mesh a la lista de Tier 3 y a "Tareas que NO debe hacer un agente sin aprobación humana" (cambios en `wxmesh/1` = ABI).

---

## 17. Resumen ejecutivo

Inter-WinX Communication se entrega como **`jarwinx-mesh`**, un servicio Tier 3 opcional, instalable por `.wxpkg`, que añade a WinX la capacidad de:

- Federarse con **otros equipos WinX** en malla privada (2–8 nodos típicos).
- Permitir que **agentes IA externos** (agentes externos, opencode, scripts MCP) consuman tools locales bajo capabilities estrictas y revocables.
- **Compartir contexto, ficheros, eventos e inferencia** entre nodos opt-in.
- Mantener intactas las garantías de WinX: cero telemetría, deny-all, auditoría firmada, AKI nunca expuesto, reversibilidad total, multi-arquitectura.

El AKI/MCP Broker del Tier 0 **no se modifica**. La superficie de red queda confinada a un único daemon userspace endurecido, controlado desde Settings, con un protocolo (`wxmesh/1`) cuya ABI se congela tras la primera release estable y se gobierna por ADR.

---

**Última actualización**: 18 de mayo de 2026
**Estado**: propuesta de diseño — pendiente de ADR-0012

---

**Anterior**: [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md) · **Siguiente**: [09_JarWinX_Server.md](09_JarWinX_Server.md) · **Documentos relacionados**: [01](01_Arquitectura_Kernel.md), [03](03_Desktop_y_Servicios.md), [10](10_Catalogo_Servicios.md), [ADR-0011](decisions/)
**Release objetivo**: v1.3
