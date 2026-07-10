# WinX Disk Manager (`winx-disk-manager`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust (libparted) + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: GParted · **Conserva**: **libparted** · **ADR**: [ADR-0014](../../../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md)

GUI de gestión de discos y particiones sobre libparted, con soporte de volúmenes
**BTRFS A/B** (updates atómicos + rollback). No reimplementa el particionado.

## Integración AKI (MCP-first)
Provee `disk.list` / `disk.partition` / `disk.mount` (sidecar privilegiado, confirmación).

## Tarea a realizar
- [ ] Sidecar Rust sobre libparted/`util-linux` (particionado, formato, montaje). *(El sidecar Rust actual es de solo lectura: envuelve `lsblk`/`df`; falta el particionado/formato/montaje.)*
- [x] Soporte subvolúmenes BTRFS A/B (ADR-0014) + estado de snapshots.
- [ ] Tools AKI `disk.*` con confirmación fuerte (acciones destructivas). *(Los tools actuales son de solo lectura.)*
- [x] UI `.wxapp`: mapa de discos/particiones y uso. *(SMART aún no.)*

## Estructura
- `src/App.tsx` — UI `.wxapp`: ranuras A/B (ADR-0014), tabla de subvolúmenes Btrfs y tabla de dispositivos con barras de uso (solo lectura).
- `src/main.tsx` — entry point.
- `src/disk.ts` — lógica pura (`summarize` de dispositivos).
- `src/sidecar.ts` — cliente `disk.*` (`list`/`subvolumes`/`slots`) con fallback demo.
- `sidecar/` — sidecar Rust (JSON-RPC stdin/stdout) que envuelve `lsblk`/`df`; sirve `disk.list`/`disk.usage` (solo lectura).
- `tests/app.test.ts`, `tests/disk.test.ts` — tests Vitest.
- `wxapp.toml` · `icons/`.

## Referencias
[ADR-0014](../../../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md) · [NATIVIZACION §3.6](../../../docs/NATIVIZACION.md)
