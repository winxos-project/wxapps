# Spec — winx-syncd (Sincronización de configuración entre hosts)

> **Estado**: borrador v0.1 · **Tier**: 3 · **Owner**: equipo servicios
> **Documento arquitectónico**: [../08_InterWinX_com.md](../08_InterWinX_com.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-syncd` — daemon de sincronización **cifrada de configuración** entre equipos WinX del mismo usuario ([ADR-0070](../decisions/ADR-0070-config-sync-hosts.md)).
- No lleva prefijo `jarwinx-`: es infraestructura de sistema (no depende de IA). Distinto de `winx-sync` (UI de Syncthing, [tier3-winx-sync.md](tier3-winx-sync.md)) y de `winx-syncd` ≠ `jarwinx-mesh` (este último es el transporte).
- Ubicación: `apps/winx-syncd/`. Se apoya en `jarwinx-mesh` como transporte LAN.

## 2. Responsabilidades
- Replicar config de usuario y sistema seleccionada (temas, ajustes, layout del panel, favoritos) entre hosts sobre la malla cifrada.
- Resolución de conflictos last-writer-wins / CRDT donde aplique; cifrado extremo a extremo.
- **No hace**: sincronizar datos de aplicaciones de terceros (eso es `winx-sync`/Syncthing) ni subir nada a la nube.

## 3. Interfaces públicas
- Socket `/run/winx/winx-syncd.sock` (JSON-RPC): `sync.status`, `sync.pull`, `sync.push`, `sync.pairs`.
- Transporte vía `jarwinx-mesh` (`mesh.send`/`subscribe`). ABI interno.

## 4. Dependencias
- Runtime: `jarwinx-mesh` (transporte PQC), `winx-akid` (acceso a config/registro vía `reg.*`/`fs.*`).
- Build: `winx-devkit-userspace`.

## 5. Configuración
- `/etc/winx/sync.toml` (qué claves/paths se sincronizan, opt-in por categoría). Llaves de cifrado en `~/.config/winx/jarwinx/` (0700).

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **solo LAN vía mesh**; deny-all a Internet.
- E2E encryption; ninguna config sale en claro; auditoría de cada push/pull.

## 7. Empaquetado y build
- `.wxpkg` firmado, hash reproducible, multi-arch.

## 8. Tests
- Unitarios de merge/CRDT; integración dos hosts; verificación de cifrado E2E.

## 9. Métricas de éxito
- Propagación de cambio de config < 5 s en LAN; cero conflictos perdidos; cero red externa.

## 10. Gaps / roadmap
- v0.1: scaffold + status. v0.5: sync de apariencia/ajustes. v1.0: cobertura completa + UI en `winxos-settings`.

## 11. Referencias
- [ADR-0070](../decisions/ADR-0070-config-sync-hosts.md), [ADR-0069](../decisions/ADR-0069-collaborative-crdt-lan-mesh.md), [tier3-jarwinx-mesh.md](tier3-jarwinx-mesh.md).
