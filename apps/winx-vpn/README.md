# WinX VPN (`winx-vpn`)

> **Estado**: ✅ implementado (funcional; UI + sidecar `winx-vpnd`) · **Tier**: 3 (sidecar) + 2 (GUI) + 0 (tools)
> **Stack**: 🦀 sidecar Rust (netlink) + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: GUI de WireGuard (GPL) · **Conserva**: protocolo + módulo kernel WireGuard
> **ADR**: [ADR-0080](../../docs/decisions/ADR-0080-winx-vpn-wireguard-gui.md) · **Spec**: [tier3-winx-vpn](../../docs/specs/tier3-winx-vpn.md)

GUI nativa de gestión de túneles WireGuard (patrón GUI + sidecar, como
`winx-firewall-gui`). **No reimplementa el datapath**; coordina con `winx-net` y el
firewall.

## Integración AKI (MCP-first)
Provee `vpn.up` / `vpn.down` / `vpn.status` / `vpn.list`. El sidecar usa
`CAP_NET_ADMIN` acotado (clasificación K1, ADR-0056). Consume `net.connections`/`net.dns`.

## Tarea a realizar
- [x] Sidecar `winx-vpnd` (Rust): envuelve `wg`/`wg-quick` (netlink/boringtun diferido).
- [x] Tools AKI `vpn.*` (K1, `CAP_NET_ADMIN`); import de `.conf` con 0600.
- [x] UI `.wxapp`: túneles, peers, estado (handshake, rx/tx). [ ] QR de configuración.
- [x] Import de configuración WireGuard `.conf` (export pendiente).
- [ ] Coordinación con perfiles de `winx-firewall-gui`.
- [ ] Tests: importar `.conf` → `vpn.up`/`status`/`down`; test de capabilities.

## Estructura
`src/App.tsx` (UI de túneles) · `src/main.tsx` (entry) · `src/format.ts` · `src/useVpn.ts` (hook de estado) · `src/sidecar.ts` (cliente tipado `vpn.*`; datos demo) · `src/components/{ImportDialog.tsx,TunnelDetail.tsx,TunnelList.tsx}` · `tests/{format.test.ts,vpn.test.ts}` · `sidecar/` (Rust `winx-vpnd`, envuelve `wg`/`wg-quick`; incluye `README.md`).

## Referencias
[ADR-0080](../../docs/decisions/ADR-0080-winx-vpn-wireguard-gui.md) · [spec](../../docs/specs/tier3-winx-vpn.md) · [NATIVIZACION §3.5](../../docs/NATIVIZACION.md)
