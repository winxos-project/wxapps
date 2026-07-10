# Spec — winx-trash (Papelera)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) · [../12_FileSystem.md](../12_FileSystem.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-trash` (*WinX Papelera / Recycle Bin*).
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr`, Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)). También expuesta como applet (`apps/winx-applets/src/trash`).
- Licencia MIT. Ubicación: `apps/winx-trash/`.

## 2. Responsabilidades
- Implementar la papelera estilo FreeDesktop (`~/.local/share/Trash/`) con semántica NT visible (`WinX:\$Recycle.Bin`).
- Restaurar, vaciar, ver metadatos (ruta original, fecha de borrado). Integración con `jarwinx-files` y el escritorio.
- **No hace**: borrado seguro/shred (eso es una utilidad aparte), ni cuotas de disco.

## 3. Interfaces públicas
- Operaciones de FS **vía AKI**: `fs.list/stat/read/write` sobre el namespace de papelera; mover/restaurar mediante el daemon de papelera.
- Señal D-Bus/IPC al escritorio para actualizar el icono (lleno/vacío).
- ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`, integración con `xdg-desktop-portal-winx` para el FileChooser de restauración.
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/winx-trash/` (política de auto-vaciado opcional, días de retención). Sin red.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **ninguna**.
- Permisos AKI `fs.*` restringidos al subárbol de papelera (trust L2 para `fs.write`/borrado definitivo).

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch x86_64 + aarch64.

## 8. Tests
- Unitarios de la lógica de metadatos `.trashinfo`; integración restore/empty; smoke en QEMU.

## 9. Métricas de éxito
- Listado < 200 ms con 1000 elementos; restauración atómica; RAM < 60 MB.

## 10. Gaps / roadmap
- v1.0: restaurar/vaciar/metadatos. v1.x: papelera por volumen, previsualización, retención configurable.

## 11. Referencias
- [12_FileSystem.md](../12_FileSystem.md), [ADR-0011](../decisions/ADR-0011-filesystem-virtual-namespace.md), [ADR-0084](../decisions/ADR-0084-reactos-applets-defork.md).
