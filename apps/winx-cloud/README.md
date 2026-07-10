# WinX Cloud (`winx-cloud`)

> **Estado**: 🟡 UI funcional (demo) · sidecar WebDAV pendiente · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust (WebDAV) + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: cliente de Nextcloud · **Conserva**: servidor Nextcloud (upstream)
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md)

Cliente de sincronización nativo sobre **WebDAV** (regla: el servidor self-host se
mantiene upstream; se nativiza el cliente).

## Integración AKI (MCP-first)
Provee `cloud.sync` / `cloud.status`. Consume `fs.read_file` / `fs.write_file`.
Red solo al servidor declarado por el usuario (Privacy Firewall).

## Tarea a realizar
- [ ] Sidecar Rust: cliente WebDAV (sync bidireccional, resolución de conflictos).
- [ ] Tools AKI `cloud.*`.
- [ ] UI `.wxapp`: cuentas, carpetas sincronizadas, estado, conflictos.
- [ ] Credenciales vía `winx-vault`.

## Estructura
`wxapp.toml` · `src/main.tsx` (entry) · `src/App.tsx` (UI) · `src/storage.ts`
(helpers de estado/almacenamiento puros) · `tests/storage.test.ts` · `icons/`.
Sidecar Rust WebDAV: **pendiente**.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [NATIVIZACION §3.5](../../../docs/NATIVIZACION.md)


## Estado (2026-06-19)

🟡 **UI implementada** (sobre datos demo) + helpers de almacenamiento con tests.
**Pendiente**: sidecar Rust WebDAV y tools AKI `cloud.*`.
**Plan**: cliente WebDAV (sidecar Rust) contra servidor Nextcloud upstream.
