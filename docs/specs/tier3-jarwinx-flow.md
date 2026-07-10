# Spec — Tier 3: JarWinX Flow (motor no-code)

> **Estado**: borrador v0.1
> **Tier**: 3
> **Owner**: maintainers JarWinX
> **ADR**: [../decisions/ADR-0036-jarwinx-flow-nocode-engine.md](../decisions/ADR-0036-jarwinx-flow-nocode-engine.md).

---

## 1. Identidad

- Nombre: `jarwinx-flow` (kebab) · `JarWinX Flow` (UI) · `jarwinx_flow` (código).
- Lenguaje: Rust (`jarwinx-flowd`) + TypeScript/React/MUI (`jarwinx-flow-ui` `.wxapp`).
- Base: propio.
- Licencia: MIT.
- Posición: servicio Tier 3 opcional (daemon + frontend `.wxapp`).

## 2. Responsabilidades

- Motor de automatización no-code nativo y local, inspirado en n8n pero clean-room.
- `jarwinx-flowd` ejecuta flujos y orquesta llamadas MCP hacia AKI por `/run/winx/aki.sock`.
- `jarwinx-flow-ui` ofrece editor visual de nodos y despliegue de flujos desde `.wxapp`.
- Formato de flujo `.lflow` (JSON firmado), portable y auditable.
- Nodos v1 mínimos: `JarWinX AI`, `MCP Tool`, `FileSystem`, `HTTP Request` (whitelist), `Schedule`, `Manual`, `If/Switch`, `Code (JS)`, `Speech Input`, `Notification`.
- **No**: dependencias cloud por defecto ni bloqueo del arranque del sistema.

## 3. Interfaces

| Interfaz | ABI |
|---|---|
| REST/WebSocket localhost (`jarwinx-flow-ui` ↔ `jarwinx-flowd`) | estable v0.1, congelable v1 |
| Socket AKI (`/run/winx/aki.sock`) consumido por `jarwinx-flowd` | depende AKI v1 |
| CLI `jarwinx-flow run <flow.lflow>` / `list` / `enable <name>` | estable v1 |
| Formato `.lflow` (JSON + firma minisign) | estable v1 |

## 4. Dependencias

- Runtime: `winx-libc`, `aki`, `jarwinx-shell` (nodos IA), `winx-jr` (ejecución de `jarwinx-flow-ui`).
- Build: `winx-devkit-userspace` + cargo + toolchain TypeScript/WinX-JR.

## 5. Configuración

- `~/.config/jarwinx/flow.toml`: límite memoria por flujo, timeout por defecto, autostart.
- `~/.local/share/jarwinx/flows/*.lflow`: definición de flujos firmados.

## 6. Privacidad y seguridad

- **Sandbox por flow** (seccomp + cgroups).
- Nodo HTTP solo a hosts whitelisted en config del flow.
- Sin telemetría.
- Audit log de cada trigger + acción.

## 7. Empaquetado

- `.wxpkg`: `jarwinx-flowd` (daemon) + `jarwinx-flow-ui` (`.wxapp`) + `jarwinx-flow-nodes-*` opcionales.
- Multi-arch.

## 8. Tests

- Smoke: flujo mínimo `Manual → JarWinX AI → Notification` ejecuta sin error.
- Sandbox: nodo HTTP a host no whitelisted → denegado.
- UI smoke: cargar/guardar `.lflow` y ejecutar trigger manual.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo trigger → action ejecutada | <50 ms |
| RAM resident daemon + 10 flows | <120 MB |
| Nodos built-in | 30 |

## 10. Gaps

- LF.1: Schema `.lflow` formal v1 — v0.5.
- LF.2: Marketplace nodos terceros — v1.x.
- LF.3: Backup/restore flows — v0.5.

## 11. Referencias

- [../decisions/ADR-0036-jarwinx-flow-nocode-engine.md](../decisions/ADR-0036-jarwinx-flow-nocode-engine.md).
- [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md), [../08_InterWinX_com.md](../08_InterWinX_com.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
