# WinX Mesh Dashboard (`winx-mesh-dashboard`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr)
> **Propuesta**: catálogo §6 (innovación) · **ADR**: [ADR-0038](../../../docs/decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md) + [ADR-0041](../../../docs/decisions/ADR-0041-mesh-postquantum-mlkem.md)

Panel de gestión de la red P2P **JarWinX Mesh**: peers conectados (mDNS), tools AKI
compartidas y estado del handshake post-cuántico (X25519+ML-KEM).

## Integración AKI (MCP-first)
Provee `mesh.peers` / `mesh.status`. Consume `net.connections`. Habla con `jarwinx-meshd`.

## Tarea a realizar
- [x] Lista de peers descubiertos (mDNS `_jarwinx-mesh._tcp.local.`) + estado.
- [x] Estado del handshake mTLS+Noise / post-cuántico ML-KEM (ADR-0041).
- [ ] Catálogo de tools AKI compartidas entre equipos (aprobación por peer).
- [x] Tools AKI `mesh.*`.

## Estructura
`src/App.tsx` (UI: lista de peers + satélites de voz y chip de ruteo con `ToolListApp`) · `src/main.tsx` (entry) · `src/mesh.ts` (helpers `rssiQuality`/`ROUTING_LABEL`) · `src/sidecar.ts` (clientes TS `mesh.*` y `voice.*`, con fallback de datos demo) · `tests/` (`app.test.ts`, `mesh.test.ts`).

> Sidecar Rust nativo aún no implementado (solo cliente TS con fallback demo; en destino lo sirve `jarwinx-mesh` + `winx-voiced`).

## Referencias
[ADR-0038](../../../docs/decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md) · [ADR-0041](../../../docs/decisions/ADR-0041-mesh-postquantum-mlkem.md) · [08_InterWinXOS_com](../../../docs/08_InterWinXOS_com.md)
