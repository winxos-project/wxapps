# ADR-0080: `winx-vpn` — GUI nativa de WireGuard (convierte la GUI upstream)

- **Estado**: aceptado
- **Tier afectado**: 2 (GUI) + 3 (sidecar/red) + 0 (tools AKI)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [ADR-0039](ADR-0039-firewall-gui-react-mui.md), [docs/NATIVIZACION.md §3.5](../NATIVIZACION.md)

---

## Contexto

La GUI de WireGuard del catálogo es GPL y no se integra con `winx-net` ni con el
firewall. **El protocolo y el módulo kernel WireGuard se conservan** (guardarraíl
ADR-0078 §5); solo se reescribe la GUI de gestión — un caso claro del patrón P1
(GUI + sidecar), igual que `winx-firewall-gui` (ADR-0039).

## Decisión

Se crea **`winx-vpn`** (🦀 P1):

- **UI `.wxapp`** React+MUI+Glass: túneles, peers, estado, QR de configuración.
- **Sidecar Rust**: gestión de túneles vía **netlink/`wg`** (o `boringtun` en
  contextos sin módulo kernel); claves generadas y almacenadas localmente.
- **Integración**: tools AKI `vpn.up` / `vpn.down` / `vpn.status`; coordinación con
  `winx-net` y reglas de `winx-firewall-gui`.
- **Privilegio**: el sidecar usa `CAP_NET_ADMIN` acotado (clasificación K1, ADR-0056).

## Alternativas consideradas

### Alternativa A — Empaquetar la GUI upstream (GPL)
- Pros: cero desarrollo.
- Contras: GPL; sin AKI; sin coherencia con firewall/net. **Descartada**.

### Alternativa B — Reimplementar el datapath de WireGuard
- Pros: ninguno.
- Contras: inseguro e innecesario. **Descartada** (guardarraíl ADR-0078 §5).

## Consecuencias

### Positivas
- Quita GPL; integración con red/firewall y AKI; quick win (esfuerzo S).

### Negativas / riesgos
- Requiere capability de red bien acotada → documentar en el mapa K1 (ADR-0056).

### Acciones derivadas
- [ ] Sidecar Rust (netlink/`wg`/`boringtun`) + gestión de claves local.
- [ ] Tools AKI `vpn.*` (K1, `CAP_NET_ADMIN`).
- [ ] UI `.wxapp` con import de `.conf` y QR.

## Verificación

- Importa un `.conf` de WireGuard estándar y levanta el túnel (`vpn.up`).
- `vpn.status` refleja handshake/última conexión; `vpn.down` cierra el túnel.
- El sidecar opera solo con `CAP_NET_ADMIN` (no root pleno).

## Referencias

- ADRs relacionados: ADR-0078, ADR-0039 (patrón GUI+sidecar), ADR-0056 (K1/capabilities), ADR-0004
