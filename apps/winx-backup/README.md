# WinX Backup (`winx-backup`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: Timeshift · **Conserva**: **Btrfs snapshots** · **ADR**: [ADR-0014](../../../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md)

Herramienta de backup incremental local basada en **snapshots Btrfs** (sustituto de
Timeshift), integrada con el esquema A/B del rootfs.

## Integración AKI (MCP-first)
Provee `backup.create` / `backup.restore` / `backup.list` (confirmación en restore).
Consume `fs.read_file`.

## Tarea a realizar
- [ ] Sidecar Rust: snapshots Btrfs (programados/manuales), retención, restore.
- [x] Tools AKI `backup.*` (`list` / `create` / `restore`).
- [x] UI `.wxapp`: lista de snapshots con acción de restauración.
- [ ] Integración con `winxos-update` (snapshot pre-update, rollback).

> Nota: el sidecar Rust envuelve `btrfs subvolume list/snapshot`; `restore` es hoy
> un paso manual (remontaje + reinicio) y falta programación/retención automáticas.

## Estructura
`wxapp.toml` · `index.html` · `src/main.tsx` (entry) · `src/App.tsx` (UI) ·
`src/sidecar.ts` + `src/backup.ts` (cliente TS del sidecar, con datos demo de
fallback) · `sidecar/` (daemon Rust real: envuelve `btrfs`, JSON-RPC 2.0) ·
`tests/{app,backup}.test.ts` · `icons/`.

## Referencias
[ADR-0014](../../../docs/decisions/ADR-0014-btrfs-ab-rootfs-atomic-updates.md) · [NATIVIZACION §5](../../../docs/NATIVIZACION.md)
