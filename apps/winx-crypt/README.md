# WinX Crypt (`winx-crypt`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: VeraCrypt → cifrado **nativo LUKS** · **Conserva**: LUKS/cryptsetup + primitivas cripto
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) + [ADR-0024](../../../docs/decisions/ADR-0024-verified-boot-dm-verity.md)

GUI nativa de cifrado de volúmenes sobre **LUKS/cryptsetup** (alineado con verified
boot). VeraCrypt se mantiene para contenedores cross-platform. **No reimplementa cripto.**

## Integración AKI (MCP-first)
Provee `crypt.create` / `crypt.open` / `crypt.close` / `crypt.status` (sidecar privilegiado, K1).

## Tarea a realizar
- [x] Sidecar Rust sobre `cryptsetup` (LUKS2): abrir/cerrar/listar volúmenes.
- [x] Tools AKI `crypt.*` con confirmación; claves nunca en claro.
- [x] UI `.wxapp`: volúmenes y estado de montaje (abrir con passphrase / cerrar).
- [ ] Interop: importar contenedores VeraCrypt (solo lectura) si es viable.

## Estructura
- `src/App.tsx` — UI `.wxapp` (`ToolListApp`): lista de volúmenes, estado abierto/cerrado, acciones abrir (prompt de passphrase) / cerrar.
- `src/main.tsx` — entry point.
- `src/crypt.ts` — lógica pura (`summarize` del estado de volúmenes).
- `src/sidecar.ts` — cliente `crypt.*` (`list`/`open`/`close`) con fallback demo.
- `sidecar/` — sidecar Rust (JSON-RPC stdin/stdout) que envuelve `lsblk`/`cryptsetup` (LUKS); sirve `crypt.list`/`crypt.open`/`crypt.close`.
- `tests/app.test.ts`, `tests/crypt.test.ts` — tests Vitest.
- `wxapp.toml` · `icons/`.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [ADR-0024](../../../docs/decisions/ADR-0024-verified-boot-dm-verity.md) · [NATIVIZACION §3.4](../../../docs/NATIVIZACION.md)
