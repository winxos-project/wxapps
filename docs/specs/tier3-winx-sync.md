# Spec — `winx-sync`

> **Estado**: borrador v0.1
> **Tier**: 3 (servicio) + 2 (GUI)
> **Owner**: equipo red
> **ADR**: [../decisions/ADR-0083-winx-sync-syncthing-ui.md](../decisions/ADR-0083-winx-sync-syncthing-ui.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

UI nativa para **Syncthing** (MPL-2.0, OSI). El **core de sincronización se conserva**
(guardarraíl [ADR-0078 §5](../decisions/ADR-0078-catalog-nativization-strategy.md)); se
reskinea la web UI por un frontend Glass que consume la **REST API** del daemon. Ver
[NATIVIZACION.md §3.4](../NATIVIZACION.md).

---

## 1. Identidad

- Nombre canónico: `winx-sync` (kebab) · `WinX Sync` (UI) · `winx_sync` (código).
- Lenguaje: **TypeScript** (UI `.wxapp` React+MUI sobre `winx-jr`).
- Origen: **propio** (MIT) sobre el daemon Syncthing upstream (sin fork).
- Posición: app Tier 2 que controla el servicio Tier 3 `syncthing` vía su REST API local.

## 2. Responsabilidades

- **Hace**: gestionar carpetas y dispositivos, ver estado de sincronización, conflictos, versiones; aprobar dispositivos; mostrar uso de red.
- **No hace**: reimplementar el protocolo de sync (lo provee Syncthing); no expone la API a la red.

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Tool AKI `sync.status` | estable v1 |
| Consumo de la **REST API de Syncthing** (versión soportada fijada) | externo |
| Manifest `.wxapp` (`permissions: ["aki", "network:host:127.0.0.1:8384"]`) | estable v1 |
| Integración de carpeta sincronizada para `winx-notes` | estable v1 |

## 4. Dependencias

- **Runtime**: `syncthing` (daemon Tier 3, upstream), `winx-jr`, `winxos-compositor`, `aki`.
- **Build**: `winx-devkit-userspace`, Node/TS toolchain del devkit.
- **Conflictos**: sustituye la web UI de Syncthing (no su daemon).

## 5. Configuración

- Lee el API key local de Syncthing (`~/.local/state/syncthing/config.xml`) con permiso del usuario.
- `~/.config/winx-sync/ui.toml`: endpoint del daemon (default `127.0.0.1:8384`), preferencias de UI.

## 6. Privacidad y seguridad

- **Telemetría: cero**. Syncthing se empaqueta con anuncios globales/relays **desactivados por defecto** (solo LAN salvo opt-in).
- **Red saliente**: la del propio Syncthing (P2P entre dispositivos del usuario); la UI solo habla con `127.0.0.1`.
- API key tratada como secreto; nunca se muestra.

## 7. Empaquetado y build

- Formato: `.wxpkg` (`.wxapp`); declara dependencia del addon `syncthing`.
- Hash reproducible (ADR-0045): **sí**.
- Firma: `release.key` (minisign).
- Multi-arch: **x86_64 + aarch64** obligatorio.

## 8. Tests

- Integración: añadir/editar carpeta y dispositivo desde la UI → reflejado en Syncthing.
- `sync.status` devuelve estado real de sincronización.
- Daemon caído → la UI degrada con `unavailable` (sin crash).

## 9. Métricas de éxito

- Refresco de estado de 50 carpetas < 1 s.
- Cero exposición de la REST API fuera de loopback.

## 10. Gaps / roadmap

- **v0.1**: vista de carpetas/dispositivos/estado + `sync.status`.
- **v0.5**: conflictos, versiones, aprobación de dispositivos.
- **v1.0**: integración con `winx-notes`; degradación robusta; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0083](../decisions/ADR-0083-winx-sync-syncthing-ui.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0003](../decisions/ADR-0003-privacy-by-design.md)
- Docs: [NATIVIZACION.md](../NATIVIZACION.md), [10_Catalogo_Servicios.md §11.8](../10_Catalogo_Servicios.md)
- REST API de Syncthing (upstream).
