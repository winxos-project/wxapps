# Spec — winx-imageviewer (Visor de imágenes)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo desktop
> **Documento arquitectónico**: [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-imageviewer` (*WinX Visor de imágenes*).
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr` (+ `wxapp.toml`), Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)). También applet (`apps/winx-applets/src/imageviewer`).
- Licencia MIT. Ubicación: `apps/winx-imageviewer/`.

## 2. Responsabilidades
- Visualizar PNG/JPEG/WebP/GIF/BMP/SVG/AVIF; zoom, rotación, pase de diapositivas, EXIF básico.
- Handler por defecto de tipos de imagen (asociación MIME), integración con `jarwinx-files`.
- **No hace**: edición destructiva (eso es `mspaint`/GIMP); solo rotación/recorte no destructivo opcional.

## 3. Interfaces públicas
- Apertura de archivos vía AKI `fs.read` y `xdg-desktop-portal-winx` (FileChooser). 
- Registro como handler MIME en el sistema (`@winxos/registry`).
- ABI: interno.

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`; decodificación vía APIs web del WebView (`wry`).
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/winx-imageviewer/` (último directorio, orden, fondo del lienzo). Sin red.

## 6. Privacidad y seguridad
- Telemetría: **cero**. Red: **ninguna** (no descarga miniaturas remotas ni "buscar imágenes similares" online).
- Permiso AKI `fs.read` (trust L1) limitado a la ruta abierta.

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch.

## 8. Tests
- Unitarios de detección de formato/EXIF; smoke QEMU (abre varios formatos, zoom/rotación).

## 9. Métricas de éxito
- Apertura de imagen 4K < 250 ms; navegación entre imágenes < 80 ms; RAM proporcional al tamaño decodificado.

## 10. Gaps / roadmap
- v1.0: visor + slideshow + EXIF. v1.x: recorte no destructivo, comparación, descripción de imagen por JarWinX (local).

## 11. Referencias
- [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md), [ADR-0084](../decisions/ADR-0084-reactos-applets-defork.md), [tier2-winx-applets.md](tier2-winx-applets.md).
