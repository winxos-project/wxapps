# Spec — jarwinx-mesh (Malla P2P intra-LAN)

> **Estado**: aceptado (impl., rc12) · **Tier**: 3 · **Owner**: maintainers JarWinX
> **Documento arquitectónico**: [../08_InterWinX_com.md](../08_InterWinX_com.md) · [../00_WinXOS_y_JarWinX.md](../00_WinXOS_y_JarWinX.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `jarwinx-mesh` (*JarWinX Mesh*) — servicio de malla P2P entre equipos WinX de la misma LAN.
- Lenguaje **Rust** (`Cargo.toml`). Lleva prefijo `jarwinx-` por ser Tier 3 con identidad propia y servir a la IA viva (sincronización/colaboración) — ver regla de prefijo en [00_WinXOS_y_JarWinX.md](../00_WinXOS_y_JarWinX.md).
- Licencia MIT. Ubicación: `apps/jarwinx-mesh/`. Daemon `jarwinx-meshd`, socket `/run/winx/jarwinx-mesh.sock`.

## 2. Responsabilidades
- Descubrimiento de pares por **mDNS-SD** (`_jarwinx._tcp`, satélites `_jarwinx-sat._tcp`) ([ADR-0038](../decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md), [ADR-0085](../decisions/ADR-0085-jarwinx-mesh-satellite-audio-routing.md)).
- Transporte cifrado **post-cuántico** `wxmesh/1`: X25519 + ML-KEM ([ADR-0041](../decisions/ADR-0041-mesh-postquantum-mlkem.md)).
- Substrato de transporte para colaboración CRDT ([ADR-0069](../decisions/ADR-0069-collaborative-crdt-lan-mesh.md)), sync de config ([ADR-0070](../decisions/ADR-0070-config-sync-hosts.md)) y enrutado de audio de satélites de voz.
- **No hace**: federación por Internet (es **intra-LAN**, sin nube, sin relays externos).

## 3. Interfaces públicas
- Socket de control `/run/winx/jarwinx-mesh.sock` (`_jarwinx:winx`, 0660), JSON-RPC: `mesh.peers`, `mesh.route_nearest`, `mesh.send`, `mesh.subscribe`.
- Tool MCP `mesh.*` reservada en el AKI para consumo por apps autorizadas.
- ABI: protocolo `wxmesh/1` versionado.

## 4. Dependencias
- Runtime: `mdns-sd`, pila criptográfica (X25519 + ML-KEM), `winx-akid` para autorización.
- Build: `winx-devkit-userspace` (cargo, multi-arch).

## 5. Configuración
- `/etc/winx/mesh.toml` (nombre del nodo, interfaces permitidas, opt-in de servicios). Estado por usuario en `~/.config/winx/jarwinx/mesh/`.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **solo LAN**, deny-all hacia Internet; mDNS limitado a interfaces declaradas.
- Toda sesión cifrada PQC; emparejamiento con confirmación; auditoría append-only `/var/log/winx/jarwinx-audit.log`.

## 7. Empaquetado y build
- Binario Rust en `.wxpkg` firmado; hash reproducible; multi-arch x86_64 + aarch64 (+ satélites ESP32-S3 fuera de este paquete).

## 8. Tests
- Unitarios del handshake `wxmesh/1`; integración dos nodos en red virtual; fuzz del parser de mensajes.

## 9. Métricas de éxito
- Descubrimiento de par < 2 s en LAN; handshake PQC < 50 ms; cero tráfico saliente a Internet (gate tcpdump CI).

## 10. Gaps / roadmap
- v1.0: discovery + transporte PQC + route_nearest. v1.x: roaming de satélites, métricas de calidad de enlace.

## 11. Referencias
- [08_InterWinX_com.md](../08_InterWinX_com.md), [ADR-0038](../decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md), [ADR-0041](../decisions/ADR-0041-mesh-postquantum-mlkem.md), [ADR-0085](../decisions/ADR-0085-jarwinx-mesh-satellite-audio-routing.md).
