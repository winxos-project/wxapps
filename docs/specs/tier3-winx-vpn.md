# Spec — `winx-vpn`

> **Estado**: borrador v0.1
> **Tier**: 3 (servicio de red) + 2 (GUI) + 0 (tools AKI)
> **Owner**: equipo red
> **ADR**: [../decisions/ADR-0080-winx-vpn-wireguard-gui.md](../decisions/ADR-0080-winx-vpn-wireguard-gui.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

Convierte la **GUI de WireGuard** (GPL) a nativa. El **protocolo y el módulo kernel
WireGuard se conservan** (guardarraíl [ADR-0078 §5](../decisions/ADR-0078-catalog-nativization-strategy.md));
se reescribe la gestión (patrón GUI + sidecar, como `winx-firewall-gui`).

---

## 1. Identidad

- Nombre canónico: `winx-vpn` (kebab) · `WinX VPN` (UI) · `winx_vpn` (código).
- Lenguaje: **Rust** (sidecar `winx-vpnd`) + **TypeScript** (UI `.wxapp` React+MUI).
- Origen: **propio** (MIT). No reimplementa el datapath WireGuard.
- Posición: sidecar Tier 3 privilegiado + UI Tier 2 sobre `winx-jr`.

## 2. Responsabilidades

- **Hace**: importar/crear túneles WireGuard (`.conf`), gestionar peers/claves, levantar/bajar túneles, mostrar estado (handshake, rx/tx), QR de configuración.
- **No hace**: implementar el cifrado/datapath (usa módulo kernel WireGuard o `boringtun`); no toca reglas de firewall directamente (coordina con `winx-firewall-gui`).

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Tools AKI `vpn.up` / `vpn.down` / `vpn.status` / `vpn.list` | estable v1 |
| Import/export de configuración **WireGuard `.conf`** | externo, estable |
| Sidecar socket `/run/winx/winx-vpn.sock` | privado |
| Manifest `.wxapp` (`permissions: ["aki"]`) | estable v1 |

## 4. Dependencias

- **Runtime**: módulo kernel WireGuard (o `boringtun` userspace), `winx-net`, `aki`, `winx-jr`, `winxos-compositor`. Coordina con `winx-firewall-gui` (ADR-0039).
- **Build**: `winx-devkit-userspace`, Rust 1.79, crates `wireguard-control`/netlink, `qrcode`.
- **Conflictos**: ninguno.

## 5. Configuración

- Túneles en `/etc/winx/wireguard/*.conf` (root-only) + estado en `/run/winx`.
- `~/.config/winx-vpn/ui.toml`: preferencias de UI (autostart de túnel, etc.).

## 6. Privacidad y seguridad

- **Telemetría: cero**.
- **Red saliente**: solo el túnel VPN configurado por el usuario; sin callbacks.
- Sidecar con **`CAP_NET_ADMIN` acotado** (clasificación K1, [ADR-0071](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)); no root pleno.
- Claves privadas con permisos 0600; nunca se muestran en claro salvo export explícito.
- Acciones `vpn.up/down` auditadas vía AKI; tools destructivas con confirmación.

## 7. Empaquetado y build

- Formato: `.wxpkg` (UI `.wxapp` + sidecar `winx-vpnd`).
- Hash reproducible (ADR-0045): **sí**.
- Firma: `release.key` (minisign).
- Multi-arch: **x86_64 + aarch64** obligatorio.

## 8. Tests

- Integración: importar `.conf` estándar y levantar túnel; `vpn.status` refleja handshake; `vpn.down` cierra.
- Seguridad: el sidecar opera solo con `CAP_NET_ADMIN` (test de capabilities).
- Smoke en QEMU con dos nodos.

## 9. Métricas de éxito

- `vpn.up` operativo < 1 s tras importar configuración.
- Cero privilegios por encima de `CAP_NET_ADMIN`.

## 10. Gaps / roadmap

- **v0.1**: sidecar + tools `vpn.*` + import `.conf` + up/down.
- **v0.5**: gestión de peers/claves, QR, estado en vivo.
- **v1.0**: integración con perfiles de `winx-firewall-gui`; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0080](../decisions/ADR-0080-winx-vpn-wireguard-gui.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0039](../decisions/ADR-0039-firewall-gui-react-mui.md), [ADR-0071](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)
- Docs: [NATIVIZACION.md](../NATIVIZACION.md), [10_Catalogo_Servicios.md §11.8](../10_Catalogo_Servicios.md)
