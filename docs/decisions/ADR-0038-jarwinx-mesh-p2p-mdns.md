# ADR-0038: JarWinX Mesh y JarWinX Meet — Arquitectura P2P intra-LAN

- **Estado**: aceptado
- **Tier afectado**: 3
- **Autores**: @core-team
- **Fecha**: 2026-05-21

---

## Contexto

WinX necesita capacidades de comunicación P2P entre nodos del mismo usuario en la red local (LAN) sin depender de infraestructura cloud externa:

1. **Descubrimiento de nodos**: varios equipos WinX en la misma red deben encontrarse automáticamente.
2. **Compartición de herramientas AKI**: un nodo puede invocar tools AKI de otro nodo (ej. `winx.exec` remoto).
3. **Videoconferencia local**: llamadas de vídeo/audio entre nodos WinX sin servidor TURN/STUN externo.

Restricciones:
- **Privacidad total**: ningún identificador sale de la red local.
- **Sin servidores cloud**: cero dependencias de infraestructura externa para funcionar en LAN.
- **Tier 3**: no bloquea el arranque ni el Tier 2 Desktop.

---

## Decisión

### JarWinX Mesh (`apps/jarwinx-mesh/`)

**Tecnología**: Rust + `mdns-sd` (DNS-SD/mDNS puro en Rust, sin dependencia de Avahi/D-Bus).

**Protocolo de descubrimiento**: DNS-SD sobre mDNS (`_jarwinx-mesh._tcp.local.`).

Cada nodo WinX:
1. Registra un servicio mDNS con su hostname, IP y puerto 7430.
2. Publica en registros TXT el catálogo de tools AKI disponibles (`aki_tools=winx.exec,winx.fs.search,...`).
3. Descubre y mantiene una tabla de peers (TTL 120 s, auto-pruning).

**IPC local**: JSON-RPC 2.0 sobre Unix socket `/run/winx/mesh.sock`.

**Motivo de elección de `mdns-sd`**: crate pura Rust sin bindings C, implementa RFC 6762/6763 directamente. Encaja con el objetivo de builds reproducibles y sin dependencias de sistema externas.

### JarWinX Meet (`apps/jarwinx-meet/`)

**Tecnología**: TypeScript/Bun + `livekit-server-sdk`.

**Arquitectura**: sala P2P a través de un SFU embebido (`repos/livekit` — fork a integrar en Fase 9+). En el scaffold actual, el daemon gestiona el estado de salas y genera tokens de acceso; el SFU correrá en `localhost:7880`.

**Señalización**: el token de sala es un `base64url(room_id:identity:ts)`. En producción debe firmarse con HMAC-SHA256 usando una clave negociada via `jarwinx-mesh` (intercambio en la LAN).

**IPC local**: JSON-RPC 2.0 sobre Unix socket `/run/winx/meet.sock`.

## Alternativas consideradas

### Para JarWinX Mesh

#### libp2p (Rust)
- Pros: ecosistema P2P completo; NAT traversal; soporte QUIC.
- Contras: overkill para descubrimiento LAN; no soporta DNS-SD nativo (RFC 6762/6763); mucho peso para el caso de uso.
- **Descartada**: `mdns-sd` es suficiente y mucho más simple para el ámbito LAN.

#### Avahi + D-Bus
- Pros: estándar de facto en Linux para mDNS.
- Contras: requiere el daemon Avahi corriendo (dependencia pesada de sistema); binding D-Bus en Rust añade complejidad; conflicto conceptual con `winx-` service model.
- **Descartada**: la crate `mdns-sd` elimina la dependencia de Avahi sin sacrificar funcionalidad.

#### mDNS manual (socket UDP 224.0.0.251:5353)
- Pros: sin dependencias extra.
- Contras: implementar RFC 6762/6763 completo desde cero es complejo y propenso a errores; `mdns-sd` ya lo resuelve.
- **Descartada**: `mdns-sd` encapsula esta complejidad correctamente.

### Para JarWinX Meet

#### Jitsi Meet
- Pros: muy completo; WebRTC nativo; comunidad grande.
- Contras: pesado (requiere XMPP y Java); no es un daemon ligero embebible; demasiado para el caso de uso LAN local.
- **Descartada**: fuera de escala para LAN P2P.

#### Matrix / Element
- Pros: protocolo federado estándar; cifrado E2E.
- Contras: protocolo complejo; requiere homeserver; demasiado para LAN; la filosofía federada es diferente al modelo P2P intra-LAN de WinX.
- **Descartada**: añade complejidad de homeserver innecesaria para el caso de uso.

#### WebRTC nativo punto a punto (sin SFU)
- Pros: el más simple; zero-infrastructure.
- Contras: escala mal para 3+ participantes (N*(N-1) streams); sin control de calidad de servicio; la topología malla completa degrada con más de 2 participantes.
- **Descartada**: el SFU embebido (LiveKit) es necesario para sesiones de 3+ nodos.

## Consecuencias

### Positivas

- Descubrimiento automático sin configuración (mDNS zero-config).
- Sin servidores externos: privacidad garantizada.
- `jarwinx-mesh` expone el catálogo AKI inter-nodo, habilitando tool-calling distribuido (Fase 9).
- `jarwinx-meet` puede funcionar en LAN con calidad de red local (baja latencia).

### Negativas / riesgos

- mDNS no funciona en redes con multicast desactivado (VPNs corporativas). Mitigación: fallback a broadcast UDP en redes `/24`.
- El token de sala sin HMAC real (scaffold) es inseguro fuera de LAN. **Blocker para v1.0**: implementar firma en Fase 9.
- `repos/livekit` aún no está integrado en el árbol de fuentes (Fase 9).

### Acciones derivadas

- [ ] Implementar `apps/jarwinx-mesh/` con crate `mdns-sd` — descubrimiento + tabla de peers.
- [ ] Implementar `/run/winx/mesh.sock` (JSON-RPC 2.0) con operaciones `peer.list`, `peer.tool_call`, `peer.disconnect`.
- [ ] Fetch `repos/livekit` en Fase 9 e integrar SFU en `jarwinx-meetd`.
- [ ] Implementar firma HMAC-SHA256 de tokens de sala con clave inter-nodo (blocker v1.0 de JarWinX Meet).
- [ ] Implementar fallback broadcast UDP para redes sin multicast.
- [ ] Tests en `tests/tier3/jarwinx-mesh/` con dos instancias QEMU en red virtual.

## Verificación

- `jarwinx-meshd --version` arranca y registra el servicio mDNS en `_jarwinx-mesh._tcp.local.`.
- `jarwinx-mesh peer list` devuelve los nodos WinX descubiertos en la LAN.
- Test de dos QEMU en red virtual: el peer A aparece en la tabla del peer B en < 5 s.
- `jarwinx-meetd` arranca y escucha en `/run/winx/meet.sock`.
- Auditoría tcpdump: cero bytes egress fuera de la red local durante sesión JarWinX Meet.
- Build x86_64 y aarch64 sin errores (`cargo build --target x86_64-unknown-linux-gnu` y `aarch64-unknown-linux-gnu`).

---

## Referencias

- RFC 6762 — Multicast DNS
- RFC 6763 — DNS-Based Service Discovery
- `repos/livekit` — fork LiveKit SFU (pendiente fetch-phase9)
- `docs/08_InterWinX_com.md` — diseño de comunicación entre nodos WinX
- ADR-0046 — VirtualBox acceptance test (referencia de metodología)
