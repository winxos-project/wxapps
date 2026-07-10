# ADR-0049: Live ISO arranca a sesión GUI (Weston 14 + DRM)

- Estado: aceptado
- Tier afectado: 1, 2 (Tier 0 sin cambios)
- Autores: @core-team
- Fecha: 2026-05-26
- Extiende: ADR-0048 (audit-close pass)
- Relacionado: ADR-0073 (Weston = fallback de la cadena de arranque gráfico; render por software)

## Contexto

Tras cerrar el audit-close (ADR-0048), la ISO Live `winx-live_0.3.0-poc_x86_64.iso` arrancaba a consola (tty1 con login root + banner `winx-bringup`) pero **no** levantaba sesión gráfica, por lo que no era validable como "desktop completo en hardware real". El objetivo declarado por el usuario:

> *"Ahora nos centraremos en lograr versión desktop completa, para poder ejecutar amd64 en hardware real. Es decir, desde una ISO desktop completa en modo GUI."*

El rootfs Debian trixie minimal del POC no incluía compositor Wayland, firmware GPU, ni mecanismo de auto-arranque de sesión.

## Decisión

Convertir la ISO Live 0.3.0-poc en una **ISO desktop GUI** real lanzando Weston 14 sobre el backend DRM al iniciar sesión `root` en tty1, sin display manager.

### Cambios materiales

`toolchain/scripts/build-live-iso.sh`:

1. **debootstrap** ampliado con `--components=main,contrib,non-free,non-free-firmware`.
2. **sources.list** incluye `non-free-firmware` en suite principal y `security`.
3. **Paquetes adicionales** en el `apt install`:
   - Compositor: `weston`, `libweston-14-0`, `xwayland`.
   - Sesión / login: `seatd` (habilitado vía `systemctl enable seatd.service`).
   - GPU stack: `mesa-vulkan-drivers`, `libgl1-mesa-dri`, `libglx-mesa0`, `libegl1`, `libgles2`, `libgbm1`, `libdrm2`, `libinput10`, `libxkbcommon0`.
   - Firmware: `firmware-linux-free`, `firmware-misc-nonfree`, `firmware-iwlwifi`, `firmware-realtek`, `firmware-atheros`, `firmware-brcm80211`, `firmware-amd-graphics`, `intel-microcode`, `amd64-microcode`.
   - Tema iconos: `adwaita-icon-theme`.
4. **`/etc/xdg/weston/weston.ini`**: configura `[core]` con `shell=desktop-shell.so`, `xwayland=true`; `[shell]` con `panel-position=bottom`, `clock-format=seconds`, `background-image=/usr/share/weston/background.png`; tres `[launcher]` (foot, winxos-settings, winx-explorer) apuntando a iconos del propio paquete weston (`terminal.png`, `icon_editor.png`, `home.png`) — *no* a `hicolor/48x48/apps/*` que no existían en el rootfs minimal.
5. **`/root/.bash_profile`**: heredoc que, **solo** en `/dev/tty1` y solo si no hay ya `WAYLAND_DISPLAY` activo, lanza Weston en modo DRM y, si falla, intenta backend headless. Logs persistentes en `/var/log/winx/weston.{log,err,out}`. Si Weston falla, deja shell interactivo (no auto-ejecuta el panel QA) para diagnóstico.

## Quirks descubiertos durante validación

1. **Weston 14 NO acepta `--tty=N`**: las versiones ≤ 8/9 admitían `--tty=1` explícito; Weston 14 lo rechaza con `fatal: unhandled option: --tty=1`. La invocación correcta desde un autologin getty es **sin** flag de tty (auto-detecta vía `XDG_VTNR`/stdin).
2. **VirtualBox VMSVGA requiere 3D accel + VRAM ≥ 128 MB**: con 64 MB y sin `--accelerate3d on`, el kernel ve `vmwgfx` pero Mesa falla en EGL/GLES init y Weston no consigue inicializar el backend DRM. En hardware real no aplica (DRM GPU real). Para QA gráfico en VBox: VRAM 128 + `--accelerate3d on`.
3. **`background-image` con ruta inexistente**: si el PNG no existe, Weston cae a `background-color`. No es fatal pero deja un fondo sólido. Resolución: usar `/usr/share/weston/background.png` que viene con el paquete.
4. **`clear` en script invocado vía autologin enmascara errores**: el helper `winx-qa-tty` original ejecutaba `clear` al inicio, ocultando errores de Weston volcados a stderr. Decisión: en la rama de fallback dejar shell sin `clear` y volcar `/var/log/winx/weston.{log,err}` a pantalla.

## Evidencia

- ISO: `out/winx-live-poc/winx-live_0.3.0-poc_x86_64.iso` (~1.5 GB tras añadir firmware + mesa + weston).
- Screenshot probe5/t90.png: Weston DRM session, panel inferior con 3 launchers placeholder, reloj formateado.
- Screenshot probe6/t120.png: Weston desktop con wallpaper Weston wave, terminal `foot` abierta mostrando `df` (overlayfs + squashfs + tmpfs), panel inferior con iconos (`terminal.png`, `icon_editor.png`, `home.png`), reloj `Tue May 26, 01:24:50 PM`.
- VBox VM config probada: VMSVGA + VRAM 128 MB + `--accelerate3d on` + 2048 MB RAM + 2 vCPU + BIOS + UART1 → serial.log.

## Consecuencias

### Positivas

- La ISO arranca a desktop Wayland real en VBox (y por inferencia en hardware x86_64 con GPU genérica), cumpliendo el objetivo de "ISO desktop completa en modo GUI" del usuario.
- Firmware no-free incluido cubre Wi-Fi (Intel iwlwifi, Realtek, Atheros, Broadcom) y GPU (AMD), reduciendo riesgo en validación HW.
- Pipeline de logs persistente (`/var/log/winx/weston.*`) facilita post-mortem si la sesión falla en HW real.

### Negativas / aceptadas

- Tamaño de ISO crece de ~880 MB a ~1.5 GB por mesa + firmware + weston + xwayland. Aceptable para POC; optimización (4 perfiles ISO) en Fase 13.
- Weston es **compositor de referencia**, no el compositor WinX final (wlroots-based, ver ADR-0027). Esta ISO valida boot + GPU stack + sesión Wayland; el compositor WinX nativo se integra en Fase 11/12.
- Los launchers actuales apuntan a `winxos-settings` y `winx-explorer` que existen en `/usr/bin` como stubs Tier 2: el click abrirá los binarios reales (foot funciona; las apps Tier 2 muestran su UI actual).
- VBox 3D-accel no es requisito en HW real; sólo se documenta como prerequisito de QA gráfico en VirtualBox.

## Acciones de seguimiento

- **F11**: boot en hardware real (RPi5 imposible aquí — x86_64 only; máquinas físicas Intel/AMD).
- **F11**: revisar si conviene reemplazar Weston por compositor WinX nativo en la ISO base, o mantener Weston como fallback de rescate.
- **F7.5b**: pulir launchers de la sesión Live (iconos `winx-icon://*`, no PNGs sueltos de Weston).
- **toolchain**: ampliar `vbox-test.ps1` con flag `-Gui` que aplique VRAM 128 + `--accelerate3d on` automáticamente cuando se valide una ISO desktop.
