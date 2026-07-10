# WinX Wine Manager (`winx-wine-manager`)

> **Estado**: ✅ implementado (funcional; sidecar Rust pendiente) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Propuesta**: catálogo §6 (innovación) · **ADR**: [ADR-0022](../../../docs/decisions/ADR-0022-wine11-arm64ec-hangover.md) + [ADR-0013](../../../docs/decisions/ADR-0013-ntsync-nt-synchronization.md)

GUI para gestionar prefijos Wine/DXVK/VKD3D: instalar apps Windows, configurar DLLs y
ver compatibilidad. Aprovecha Wine 11 + ARM64EC + Hangover (ADR-0022) y NTSync (ADR-0013).

## Integración AKI (MCP-first)
Provee `wine.prefixes` / `wine.run` / `wine.config`. Consume `process.spawn`, `fs.*`.

## Tarea a realizar
- [ ] Sidecar Rust: gestión de prefijos Wine (crear/clonar/borrar), winetricks, DXVK/VKD3D.
- [x] Tools AKI `wine.*`.
- [ ] UI `.wxapp`: prefijos, apps instaladas, DLL overrides, base de compatibilidad.
- [ ] Estado de ARM64EC/Hangover y NTSync por prefijo.

## Estructura
`src/App.tsx` (UI `ToolListApp`: prefijos Wine) · `src/main.tsx` (entry) · `src/sidecar.ts` (cliente TS tipado `wine.*`, datos demo) · `tests/app.test.ts`. Sin sidecar Rust todavía (pendiente).

## Referencias
[ADR-0022](../../../docs/decisions/ADR-0022-wine11-arm64ec-hangover.md) · [ADR-0013](../../../docs/decisions/ADR-0013-ntsync-nt-synchronization.md) · [NATIVIZACION.md](../../../docs/NATIVIZACION.md)
