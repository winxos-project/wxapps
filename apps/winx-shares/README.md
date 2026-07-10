# WinX Shares (`winx-shares`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: configuración de Samba · **Conserva**: **smbd** (servidor Samba)
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md)

GUI nativa para compartir carpetas (Samba/SMB): edita `smb.conf` y controla `smbd`.
No reimplementa el servidor.

## Integración AKI (MCP-first)
Provee `shares.list` / `shares.add` / `shares.remove`. Consume `svc.start` / `svc.stop`.

## Tarea a realizar
- [x] Sidecar Rust: editar `smb.conf` (validado) + control de `smbd` vía SCM.
- [x] Tools AKI `shares.*`.
- [ ] UI `.wxapp`: recursos compartidos, permisos, usuarios SMB, estado.

## Estructura
`src/App.tsx` (UI: lista de recursos compartidos + eliminar, vía `ToolListApp`) · `src/main.tsx` (entry) · `src/shares.ts` (resumen por protocolo SMB/NFS) · `src/sidecar.ts` (cliente TS `shares.*`, con fallback de datos demo) · `tests/` (`app.test.ts`, `shares.test.ts`) · `sidecar/` (Rust `winx-sharesd`: envuelve `net usershare` de Samba — `list`/`add`/`remove` — por JSON-RPC).

> UI aún básica (lista + eliminar); permisos, usuarios SMB y estado del servicio pendientes.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [NATIVIZACION §3.5](../../../docs/NATIVIZACION.md)
