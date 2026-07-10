# Spec — xdg-desktop-portal-winx (Portal FileChooser/D-Bus)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `xdg-desktop-portal-winx` — backend del portal XDG para el escritorio WinX.
- Lenguaje **C/C++** (CMake), implementa la interfaz `org.freedesktop.impl.portal.*` sobre D-Bus.
- Licencia MIT. Ubicación: `apps/xdg-desktop-portal-winx/`.

## 2. Responsabilidades
- Proveer diálogos nativos WinX para **FileChooser** (abrir/guardar), **Screenshot/ScreenCast** ([ADR-0064](../decisions/ADR-0064-screencapture-screencast-presentation.md)), **Settings** (tema/contraste) y **Wallpaper**.
- Puente entre apps sandboxed/`.wxapp` y el compositor `winxos-compositor` para selección de archivos coherente con el Glass Design System.
- **No hace**: lógica de aplicación; solo expone portales y delega en el escritorio.

## 3. Interfaces públicas
- D-Bus: `org.freedesktop.impl.portal.{FileChooser,Screenshot,ScreenCast,Settings,Wallpaper}`.
- Coopera con `wlr`-protocols del compositor (captura: `wlr-screencopy`/PipeWire) y con `xdg-desktop-portal` genérico como frontend.
- ABI: estable hacia el contrato XDG portal (versionado upstream).

## 4. Dependencias
- Runtime: `xdg-desktop-portal` (frontend), `winxos-compositor`, PipeWire (para ScreenCast, [ADR-0088](../decisions/ADR-0088-audio-subsystem-pipewire-bridge.md)).
- Build: `winx-devkit-userspace` (CMake, glib/gio, libportal).

## 5. Configuración
- `/etc/xdg/winx-portals.conf` (qué backend sirve cada interfaz). Sin estado por usuario relevante.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **ninguna**.
- El portal es el **punto de control de consentimiento**: capturas y acceso a archivos requieren interacción del usuario; nada se concede en silencio.

## 7. Empaquetado y build
- Binario nativo en `.wxpkg` firmado; hash reproducible; multi-arch x86_64 + aarch64.

## 8. Tests
- Integración D-Bus (mock de peticiones FileChooser/Screenshot); smoke QEMU (una `.wxapp` abre el diálogo de archivos).

## 9. Métricas de éxito
- Apertura del FileChooser < 200 ms; ScreenCast establece stream PipeWire < 500 ms.

## 10. Gaps / roadmap
- v1.0: FileChooser + Screenshot/ScreenCast + Settings. v1.x: portal de impresión, account, notificaciones enriquecidas.

## 11. Referencias
- [ADR-0064](../decisions/ADR-0064-screencapture-screencast-presentation.md), [ADR-0088](../decisions/ADR-0088-audio-subsystem-pipewire-bridge.md), [ADR-0026](../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md).
