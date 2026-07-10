# WinX Sync (`winx-sync`)

> **Estado**: ✅ implementado (funcional; app 🟢) · **Tier**: 2 (GUI) + 3 (servicio)
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: web UI de Syncthing · **Conserva**: **core de sincronización Syncthing**
> **ADR**: [ADR-0083](../../docs/decisions/ADR-0083-winx-sync-syncthing-ui.md) · **Spec**: [tier3-winx-sync](../../docs/specs/tier3-winx-sync.md)

UI nativa Glass que reskinea la web UI de Syncthing consumiendo su **REST API** local.
**No reescribe el motor de sync** (probado y sensible): conserva el daemon upstream.

## Integración AKI (MCP-first)
Provee `sync.status` (para JarWinX Shell). La UI solo habla con `127.0.0.1:8384`.
Sirve de backend de sincronización a `winx-notes`.

## Tarea a realizar
- [ ] Cliente de la **REST API de Syncthing** (versión soportada fijada).
- [ ] UI `.wxapp`: carpetas, dispositivos, estado, conflictos, versiones.
- [x] Tool AKI `sync.status`.
- [ ] Empaquetar Syncthing con anuncios globales/relays **off** por defecto (solo LAN).
- [x] Degradación robusta si el daemon está caído (`unavailable`, sin crash).
- [ ] Integración de carpeta sincronizada en `winx-notes`.

## Estructura
`src/App.tsx` (UI: carpetas/dispositivos, pausar/reanudar, progreso) · `src/main.tsx` (entry) · `src/sync.ts` (`overallProgress`/`summarize`) · `src/sidecar.ts` (cliente tipado `sync.*`; datos demo) · `tests/sync.test.ts`. App 🟢 sin sidecar Rust; depende del daemon `syncthing`.

## Referencias
[ADR-0083](../../docs/decisions/ADR-0083-winx-sync-syncthing-ui.md) · [spec](../../docs/specs/tier3-winx-sync.md) · [NATIVIZACION §3.4](../../docs/NATIVIZACION.md)
