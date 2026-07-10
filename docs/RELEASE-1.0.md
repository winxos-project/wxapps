# WinX OS 1.0 — Release Notes

> **Estado**: Release Candidate 21 (2026-07-07) — ISO firmada, escritorio gráfico WinX
> operativo (QEMU/KVM); AKI Tier 0 in-tree (**43/43 tools reales**, incl. `reg.*` y
> `speech.*`); LLM local horneado en la ISO (`winx-models`). Histórico rc4→rc21 abajo.
> GA target: 2026-Q3.

## Qué es WinX OS

WinX OS es un sistema operativo de escritorio compatible con Windows construido sobre Linux, diseñado con privacidad por diseño (sin telemetría, firewall deny-all por defecto, IA 100% local).

## Descargas (rc11)

| Imagen                                | Arquitectura | Tamaño   | SHA-256            |
| ------------------------------------- | ------------ | -------- | ------------------ |
| `winx-1.0.0-rc11_x86_64-desktop.iso`  | x86-64       | 1.45 GB  | `efaf8fcc…` (ver `.sha256`) |
| workstation / server                   | x86-64       | —        | pendiente build    |

Todas las imágenes están firmadas con minisign (clave de desarrollo: `toolchain/keys/`;
las claves de release v1.0 están pendientes de ceremonia — ver `SIGNING_KEYS.md`).

## Novedades rc12 → rc21

### IA local — LLM real horneado en la ISO

- **`winx-models`**: runtime LLM local basado en **llama.cpp** (servidor estático
  `winx-llama-server`) con un **shim compatible con la API de Ollama** en
  `http://127.0.0.1:11434`. El chat de **JarWinX Intelligence** pasa de solo-AIML
  a **LLM real** sin cambiar el cliente existente.
- **Catálogo de modelos horneados en la ISO** (Apache-2.0): **Qwen2.5 0.5B**
  (469 MB) y **Qwen2.5 1.5B** (1066 MB, por defecto para *drafting*). Ya vienen
  copiados en la ISO — **no requieren descarga inicial** y se instalan a disco con
  el sistema. CLI `winx-models list / pull / default` con **selección
  RAM-consciente** (elige el mayor modelo que cabe en la RAM disponible).
- **Dashboard IA**: muestra el catálogo local + estado de descarga; la selección de
  modelo en Intelligence ahora refleja el modelo real disponible (antes quedaba
  fijado a un `phi4` inexistente y no cambiable).

### Autoaprendizaje supervisado (opt-in)

- En reposo, **JarWinX Shell** redacta borradores de categorías AIML (LLM local +
  RAG) para las preguntas que aún no sabe contestar. **Nada se auto-aplica**
  (ADR-0092 §8.3): las propuestas requieren **aprobación humana**.
- **UI de aprobación** (`LearningReview` en Intelligence) + **aviso en la barra
  superior** (`LearningAlert`) con el nº de validaciones pendientes.
- Se activa en **Ajustes ▸ JarWinX ▸ Autoaprendizaje** (por defecto **desactivado**).

### Voz out-of-box

- **espeak-ng** proporciona voz (TTS) **desde el primer arranque sin descargar
  ningún modelo**. Las voces neuronales (Piper) siguen siendo una descarga opcional.

### Fecha, hora e idioma

- Nueva sección **Ajustes ▸ Fecha y hora**: zona horaria, idioma/locale y formato
  24 h. El **reloj del panel** se muestra en español y en la zona configurada
  (antes salía en inglés / zona incorrecta).

### Instalador y seguridad

- **Cifrado de disco LUKS2 opcional** en el instalador; **GRUB dual BIOS + UEFI**.
- **Ejecución de un PE Win32 real** verificada y **gateada en CI** (`test-c`:
  loader PE → IAT → ntdll → `NtWriteFile`).
- **Release engineering**: firma/ceremonia minisign, imágenes Docker de CI
  (ghcr), build reproducible (`SOURCE_DATE_EPOCH`) y SBOM de la ISO.

## Novedades rc5 → rc7

- **rc5**: kernel con `CONFIG_DRM_VBOXVIDEO` (+FB VESA fallback), squashFS `-no-xattrs`, fallback Weston a fbdev — VBox PASS 13/14.
- **rc6**: Weston sync fix + EFI fix + `cmd.exe` PE incluido en `/winx/system32/` — VBox PASS 14/14 con `t08-desktop.png`.
- **rc7**: dm-verity sobre el squashfs (root hash `fde68ca8…`, cmdline generada en `out/winx-verity-cmdline.txt`) — VBox PASS 13/14 + 1 SKIP (T07.overlay).

## Novedades en rc4 respecto a rc3

### Desktop Shell

- **Glass Panel Overlay**: `WinxTopBar` + `WinxDock` + `JarWinX IA Orb` renderizados vía GTK4+WebKit con `GtkLayerShell`. El escritorio muestra el diseño macos-web glass (ADR-0056) directamente en la ISO.
- **winxos-compositor** (wlroots) es ahora el compositor primario; Weston es fallback.
- **App Menu Bar**: los menús de la app activa aparecen en el top bar al estilo macOS.

### Aplicaciones (Tier 2)

- **winx-launcher**: categoría "Favoritos" persistente (localStorage), menú contextual por clic derecho.
- **jarwinx-files**: navegación completa por rutas NT (`WinX:\Users\`, `WinX:\Program Files\`, etc.), sidebar reorganizado (Quick Access / This PC / WinX).
- **winxos-settings**: selector de wallpaper visual con 4 presets.
- **winx-welcome**: paso "Apariencia" — el usuario elige tema y wallpaper en el onboarding.

### Sistema

- Plymouth theme "winx" para el splash de arranque.
- mako como daemon de notificaciones con tema glass.
- Wallpapers dark/light/HC SVG.
- Orb drag position persistente entre sesiones.
- **Detección automática de VirtualBox vía SMBIOS**: GRUB lee el tipo SMBIOS 1 en boot y añade `noapic` automáticamente cuando detecta `product="VirtualBox"` o `vendor="innotek GmbH"`.

## Requisitos mínimos

| Componente     | Mínimo                                        |
| -------------- | --------------------------------------------- |
| CPU            | x86-64 con SSE2 (64-bit)                      |
| RAM            | 2 GB (4 GB recomendado)                       |
| Almacenamiento | 8 GB para instalación                         |
| GPU            | Mesa/DRI compatible (Intel/AMD/Nvidia básico) |
| Firmware       | UEFI o BIOS con modo legacy                   |

## Instalación rápida

```bash
# Desde la ISO live, ejecuta en terminal:
winx-install
```

El instalador TUI guía el proceso: selección de disco, **cifrado LUKS2 opcional**,
formateo (btrfs A/B), instalación y configuración del bootloader (**GRUB dual
BIOS + UEFI**).

## Arquitectura de componentes

| Tier          | Componentes                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — Kernel    | Linux 6.18.1 LTS + WinX-NT (450 syscalls) + AKI (MCP broker, 43/43 tools reales)                                                                                 |
| 1 — Base      | glibc 2.40 fork, ntdll/kernel32/user32/gdi32 (Wine 11 baseline), winxos-init (PID 1), winxos-pkg                                                                 |
| 2 — Desktop   | winx-panel (glass overlay), winx-launcher, jarwinx-files, winxos-settings, winx-taskmgr, winx-welcome, winx-applets (calendar/volume/network), winx-firewall-gui |
| 3 — Servicios | jarwinx-shell (IA + AKI), winx-models (runtime LLM llama.cpp, API Ollama-compat :11434), jarwinx-meet (P2P video), jarwinx-mesh (LAN P2P), winxos-store (Store daemon), winx-speech (STT+TTS) |
| 4 — Addons    | VSCodium, Firefox ESR, LibreOffice, GIMP, KeePassXC, Syncthing                                                                                                   |

## Privacidad

- Telemetría: **desactivada por defecto** (imposible activar — `WINX_TELEMETRY=off` fijado en kernel cmdline y runtime)
- Firewall: **deny-all egress** activado desde arranque
- IA: **100% local** — `winx-models` (runtime llama.cpp, API compatible Ollama en
  `:11434`), whisper.cpp (STT) y espeak-ng/Piper (TTS). Ningún dato sale del equipo
- Logs: locales únicamente, sin exfiltración

## Conocido — Limitaciones rc4

- El glass panel (`winx-panel-webview`) requiere GTK4+WebKit compilado contra GtkLayerShell. En sistemas sin los paquetes `gir1.2-gtk4layershell-1.0` (Debian trixie), cae a ventana maximizada sin layer-shell (visible pero no overlay).
- VirtualBox: requiere `WEBKIT_DISABLE_DMABUF_RENDERER=1` (ya configurado por defecto en el launcher).
- ARM64: 0% — Fase 11 diferida. Solo x86-64 en rc4.
- Store/Update online: cliente implementado; `update-server` con publish + Dockerfiles
  listo para deploy.
- ARM64: build aarch64 en CI; foco de la 1.0 sigue siendo x86-64.

## Historial de versiones

Ver [CHANGELOG.md](../CHANGELOG.md).

## Licencia

MIT para código WinX original. Dependencias OSI-approved únicamente. Ver [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).
