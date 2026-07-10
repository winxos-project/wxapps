# WinX Cloud Sync (`winx-cloud-sync`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar sobre `rclone` CLI + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: GUI sobre Rclone · **Conserva**: **rclone** (MIT)

Interfaz gráfica sobre `rclone` para sync/backup a servicios cloud (Google Drive, S3,
etc.). No reimplementa rclone; lo orquesta. (Distinto de `winx-cloud`, que es cliente
WebDAV de Nextcloud.)

## Integración AKI (MCP-first)
Provee `rclone.sync` / `rclone.remotes`. Consume `process.spawn`. Red a los remotes
declarados por el usuario.

## Tarea a realizar
- [x] Sidecar sobre `rclone` CLI: listar remotes, sync, versión. *(Falta configurar remotes y `mount`.)*
- [x] Tools AKI `rclone.*`.
- [ ] UI `.wxapp`: remotes, trabajos de sync, progreso, programación. *(Implementados: lista de remotes + acción sincronizar; falta progreso y programación.)*
- [ ] Credenciales/tokens vía `winx-vault`.

## Estructura
- `src/App.tsx` — UI `.wxapp` (`ToolListApp`): lista de remotes + acción «Sincronizar».
- `src/main.tsx` — entry point.
- `src/cloud.ts` — lógica pura (`summarize` de remotes).
- `src/sidecar.ts` — cliente `rclone.*` (`remotes`/`sync`/`status`) con fallback demo.
- `sidecar/` — sidecar Rust (JSON-RPC stdin/stdout) que envuelve `rclone`; sirve `rclone.remotes` (listremotes)/`rclone.sync`/`rclone.status` (version).
- `tests/app.test.ts`, `tests/cloud.test.ts` — tests Vitest.
- `wxapp.toml` · `package.json` · `icons/`.

## Referencias
[NATIVIZACION §3.6](../../../docs/NATIVIZACION.md) · [10_Catalogo_Servicios §11.5](../../../docs/10_Catalogo_Servicios.md)
