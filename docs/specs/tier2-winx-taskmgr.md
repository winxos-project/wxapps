# Spec — winx-taskmgr (Administrador de tareas)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) · [../00_WinXOS_y_JarWinX.md](../00_WinXOS_y_JarWinX.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-taskmgr` (Pascal: *WinX Task Manager*).
- App **`.wxapp`** React 18 + MUI v6 + TS sobre `winx-jr` ([ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)/[ADR-0035](../decisions/ADR-0035-bun-as-winx-jr-runtime.md)), estética Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winx-taskmgr/`.
- Posición en boot: Tier 2, lanzado on-demand por el panel/lanzador.

## 2. Responsabilidades
- Mostrar procesos, CPU/RAM/IO, árbol de procesos NT (PID/PPID), y permitir finalizar/priorizar.
- Pestañas: Procesos · Rendimiento · Inicio · Servicios · Usuarios (paridad funcional con el Administrador de tareas de Windows).
- **No hace**: gestión de paquetes (eso es `winxos-pkg`/Store), ni edición de servicios del sistema más allá de start/stop.

## 3. Interfaces públicas
- Datos del sistema **vía AKI/MCP** (43 tools, v1.2): `process.list/info/kill`, `svc.list/start/stop/status`, `net.connections`. Sin acceso directo a `/proc` (pasa por el broker `winx-akid`).
- Sin sockets propios; ventana Wayland gestionada por `winxos-compositor`.
- ABI: interno (consume la ABI MCP congelada del AKI, [ADR-0008](../decisions/ADR-0008-abi-freeze-v1-rf3.md)).

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki` (cliente MCP). 
- Build: `winx-devkit-apps` (bun + esbuild).
- Conflictos: ninguno.

## 5. Configuración
- Preferencias por usuario en `~/.config/winx/winx-taskmgr/` (columnas, intervalo de refresco). Sin claves de registro.

## 6. Privacidad y seguridad
- Telemetría: **cero** ([ADR-0003](../decisions/ADR-0003-privacy-by-design.md)). Red saliente: **ninguna**.
- Permisos AKI declarados en `wxapp.toml`: `process.*`, `svc.*` (trust L2 — requiere confirmación para `process.kill`/`svc.stop`).
- Modelo de amenazas: una app sin privilegios que solo puede actuar a través del broker auditado.

## 7. Empaquetado y build
- Formato `.wxapp` (`.wxpkg` firmado). Hash reproducible (gate CI). Firma `release.key`.
- Multi-arch: x86_64 + aarch64 (el bundle JS es arch-agnóstico; `winx-jr` aporta el binario por arch).

## 8. Tests
- Unitarios de los parsers de métricas; integración mock del cliente AKI; smoke en QEMU (abre, lista procesos, mata un proceso de prueba).

## 9. Métricas de éxito
- Arranque < 400 ms; refresco de lista < 16 ms/frame; RAM < 80 MB con 500 procesos.

## 10. Gaps / roadmap
- v1.0: pestañas Procesos/Rendimiento/Servicios. v1.x: GPU/NPU usage, gráficas históricas, exportación.

## 11. Referencias
- [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0084](../decisions/ADR-0084-reactos-applets-defork.md), [10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md), [01_Arquitectura_Kernel.md §4.1](../01_Arquitectura_Kernel.md) (catálogo AKI).
