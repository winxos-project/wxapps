# WinX OS — Manual de Usuario

> **Versión**: 1.0 (Release Candidate)  
> **Arquitectura**: x86-64 (ARM64 en desarrollo — Fase 11)  
> **Idioma del sistema**: Español / Multiidioma

---

## Índice

1. [¿Qué es WinX OS?](#1-qué-es-winx-os)
2. [Requisitos del sistema](#2-requisitos-del-sistema)
3. [Crear un USB arrancable](#3-crear-un-usb-arrancable)
4. [Instalación paso a paso](#4-instalación-paso-a-paso)
5. [Primer arranque y asistente de bienvenida](#5-primer-arranque-y-asistente-de-bienvenida)
6. [El escritorio WinX](#6-el-escritorio-winx)
7. [Gestión de usuarios y cuentas](#7-gestión-de-usuarios-y-cuentas)
8. [Configuración del sistema](#8-configuración-del-sistema)
9. [Aplicaciones incluidas](#9-aplicaciones-incluidas)
10. [Aplicaciones opcionales — WinX Store](#10-aplicaciones-opcionales--winx-store)
11. [Integración con inteligencia artificial](#11-integración-con-inteligencia-artificial)
12. [Trabajo remoto y colaborativo](#12-trabajo-remoto-y-colaborativo)
13. [Privacidad y seguridad](#13-privacidad-y-seguridad)
14. [Resolución de problemas frecuentes](#14-resolución-de-problemas-frecuentes)
15. [Licencias y créditos](#15-licencias-y-créditos)

---

## 1. ¿Qué es WinX OS?

WinX OS es un sistema operativo de escritorio que combina la familiaridad de la interfaz Windows con la robustez, seguridad y libertad del kernel Linux. Está diseñado desde cero para ser **compatible con aplicaciones Windows** a la vez que garantiza **privacidad absoluta** por diseño.

### Pilares fundamentales

| Pilar                         | Descripción                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Privacidad por diseño**     | Sin telemetría de ningún tipo. Firewall deny-all desde el arranque. IA completamente local: ningún dato sale del equipo. |
| **Compatibilidad Windows**    | Capa WinX-NT con 450 llamadas al sistema NT, Wine 11 para ejecutar binarios Win32, DLLs compatibles.                     |
| **IA integrada en el kernel** | AKI (AI Kernel Interface) permite a los modelos de IA locales controlar el sistema de forma auditada y reversible.       |
| **Código abierto**            | Kernel Linux 6.18 LTS + componentes bajo licencias OSI (MIT, LGPL, GPL). Sin binarios propietarios obligatorios.         |
| **Diseño glass moderno**      | Sistema de diseño visual WinX Glass con transparencias, blur y paleta oscura/clara/alto contraste.                       |

### Arquitectura en cuatro capas

```
┌─────────────────────────────────────────────────────────────────┐
│  TIER 4 — Addons                                                │
│  Firefox ESR · LibreOffice · GIMP · KeePassXC · VSCodium        │
├─────────────────────────────────────────────────────────────────┤
│  TIER 3 — Servicios IA y Red                                    │
│  JarWinX Shell · JarWinX Meet · JarWinX Mesh · WinX Store       │
├─────────────────────────────────────────────────────────────────┤
│  TIER 2 — Escritorio                                            │
│  Panel · Launcher · Files · Settings · Terminal · Applets        │
├─────────────────────────────────────────────────────────────────┤
│  TIER 1 — Sistema base                                          │
│  ntdll · Win32 DLLs · winxos-init · winxos-pkg · SCM            │
├─────────────────────────────────────────────────────────────────┤
│  TIER 0 — Kernel                                                │
│  Linux 6.18 LTS + WinX-NT (450 syscalls) + AKI + HAL           │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Requisitos del sistema

### Mínimos

| Componente     | Requisito                                                              |
| -------------- | ---------------------------------------------------------------------- |
| CPU            | x86-64 con SSE2 (cualquier procesador de 64 bits fabricado desde 2006) |
| RAM            | 2 GB (4 GB recomendado para IA local)                                  |
| Almacenamiento | 8 GB libres para instalación base                                      |
| GPU            | Cualquier tarjeta compatible con Mesa/DRI (Intel, AMD, NVIDIA básico)  |
| Firmware       | UEFI o BIOS con modo legacy                                            |
| Pantalla       | 1280×720 mínimo (1920×1080 recomendado)                                |

### Recomendados para uso con IA

| Componente     | Recomendación                                                       |
| -------------- | ------------------------------------------------------------------- |
| RAM            | 8 GB o más (los modelos horneados Qwen2.5 0.5B/1.5B son ligeros)    |
| Almacenamiento | 50 GB (catálogo Qwen2.5 0.5B/1.5B baked-in, ~1.5 GB total)          |
| GPU            | NVIDIA con soporte CUDA, o AMD ROCm, para aceleración de inferencia |
| CPU            | 8 cores o más para inferencia CPU eficiente                         |

### Recomendados para workstation y desarrollo

| Componente     | Recomendación                   |
| -------------- | ------------------------------- |
| RAM            | 32 GB                           |
| Almacenamiento | 250 GB NVMe                     |
| GPU            | NVIDIA RTX 3060+ o AMD RX 6600+ |

---

## 3. Crear un USB arrancable

### Desde Windows

**Opción A — Rufus (recomendado)**

1. Descarga [Rufus](https://rufus.ie) (gratuito, sin instalación).
2. Conecta una memoria USB de **≥ 4 GB** (se borrará todo su contenido).
3. Abre Rufus como administrador.
4. En **"Elección de arranque"**, selecciona el archivo `winx-1.0_x86_64-desktop.iso`.
5. Selecciona el modo **"Imagen DD"** cuando Rufus lo pregunte.
6. Haz clic en **"Empezar"** y confirma el borrado de la USB.
7. Cuando termine, la USB está lista.

**Opción B — Ventoy**

1. Instala [Ventoy](https://www.ventoy.net) en la USB.
2. Copia el archivo `.iso` en la partición `Ventoy` que aparece.
3. Arranca desde la USB y selecciona WinX en el menú Ventoy.

### Desde Linux/macOS

```bash
# Identifica tu USB (usa lsblk o diskutil list)
sudo dd if=winx-1.0_x86_64-desktop.iso of=/dev/sdX bs=4M status=progress conv=fsync
# Sustituye /dev/sdX por tu dispositivo USB (ej: /dev/sdb, /dev/disk2)
```

### Verificar integridad de la imagen

Antes de grabar, verifica que el archivo no está corrupto:

```bash
# Linux/macOS
sha256sum winx-1.0_x86_64-desktop.iso
# Compara con el hash en winx-1.0_x86_64-desktop.iso.sha256

# También puedes verificar la firma digital
minisign -Vm winx-1.0_x86_64-desktop.iso -p toolchain/keys/winx-dev-store.pub
```

---

## 4. Instalación paso a paso

### 4.1 Arrancar desde USB/DVD

1. Conecta la USB o inserta el DVD con la imagen WinX.
2. Reinicia el equipo y entra al menú de arranque pulsando la tecla correspondiente:
   - **F12** — la mayoría de portátiles y PCs BIOS/UEFI
   - **F2 / Supr** — BIOS Setup (cambia el orden de arranque)
   - **Esc** — algunos equipos HP/Dell
3. Selecciona el dispositivo USB/DVD en el menú de arranque.

### 4.2 El menú GRUB de WinX

Al arrancar desde el medio aparece el menú GRUB con estas opciones:

| Opción                                    | Descripción                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **WinX 1.0 Live — arrancar sin instalar** | Ejecuta WinX completamente desde la USB/DVD sin modificar el disco. Ideal para probar el sistema. |
| **WinX 1.0 — Instalar en disco**          | Inicia directamente el instalador.                                                                |
| **WinX 1.0 — Modo seguro (nomodeset)**    | Para equipos con GPU problemática o sin soporte KMS.                                              |
| **WinX 1.0 — DEBUG / shell initramfs**    | Para diagnóstico avanzado de arranque.                                                            |
| **Verificar integridad del medio**        | Comprueba que la ISO/USB no está dañada antes de instalar.                                        |

> **Recomendación**: utiliza primero la opción "Live" para verificar que WinX funciona correctamente con tu hardware antes de instalar.

### 4.3 El instalador WinX (`winx-install`)

Una vez en el sistema live, abre un terminal y ejecuta:

```bash
winx-install
```

O selecciona "Instalar WinX" desde el menú GRUB de arranque. El instalador TUI guía el proceso:

**Paso 1 — Selección de disco**

El instalador muestra todos los discos disponibles con su tamaño. Selecciona el disco destino con las flechas y pulsa Enter.

> ⚠️ **Advertencia**: el instalador **formateará el disco seleccionado**. Haz copia de seguridad de tus datos antes de continuar.

**Paso 2 — Esquema de particiones**

| Opción                   | Descripción                                                                     |
| ------------------------ | ------------------------------------------------------------------------------- |
| Automático (recomendado) | Crea particiones EFI (512 MB) + raíz btrfs (resto del disco) con snapshots A/B. |
| Manual                   | Permite definir particiones personalizadas. Para usuarios avanzados.            |
| Junto a otro SO          | Detecta Windows/Linux existente y crea espacio para dual-boot.                  |

**Paso 3 — Configuración inicial**

- Nombre de usuario y contraseña.
- Nombre del equipo (hostname).
- Zona horaria.
- Idioma del sistema.

**Paso 4 — Instalación**

El instalador copia el sistema (~5-15 minutos dependiendo del hardware). Una barra de progreso indica el estado.

**Paso 5 — Bootloader**

GRUB se instala automáticamente en el disco seleccionado, compatible con UEFI y BIOS legacy.

**Paso 6 — Reinicio**

Retira la USB/DVD cuando el instalador lo indique y el equipo reiniciará en WinX OS.

### 4.4 Instalación en VirtualBox

Para probar WinX en una máquina virtual:

1. Crea una nueva VM con:
   - Tipo: **Linux**, Versión: **Other Linux (64-bit)**
   - RAM: ≥ 2048 MB
   - Disco: ≥ 20 GB (VDI, dinámicamente asignado)
2. En **Configuración → Pantalla**: activa **Aceleración 3D** y selecciona VMSVGA.
3. En **Configuración → Almacenamiento**: añade la ISO en el controlador IDE.
4. Arranca la VM.

> **Nota**: en VirtualBox, el compositor Wayland usa Weston con modo DRM. Si aparece pantalla negra, reinicia y elige "Modo seguro (nomodeset)" en el menú GRUB.

---

## 5. Primer arranque y asistente de bienvenida

Al arrancar WinX por primera vez, se ejecuta automáticamente el **Asistente de Bienvenida** (`winx-welcome`):

### Paso 1 — Bienvenida

Pantalla introductoria con el logotipo WinX y una breve descripción de las características principales.

### Paso 2 — Apariencia

Elige entre tres temas visuales:

| Tema                        | Descripción                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------- |
| **WinX Dark** (por defecto) | Fondo oscuro profundo (`#0F1115`) con acentos en azul eléctrico. Ideal para largas sesiones de trabajo. |
| **WinX Light**              | Fondo claro con superficies blancas y acentos azules. Para entornos con mucha luz natural.              |
| **WinX High Contrast**      | Paleta de alto contraste certificada WCAG 2.1 AA. Para accesibilidad visual.                            |

También puedes seleccionar el wallpaper inicial entre cuatro presets o cargar tu propia imagen.

### Paso 3 — Privacidad

WinX muestra el resumen de su política de privacidad:

- ✅ **Telemetría**: desactivada permanentemente.
- ✅ **Firewall**: deny-all egress activo desde el primer segundo.
- ✅ **IA**: 100% local — los modelos se ejecutan en tu equipo.
- ✅ **Actualizaciones**: opcionales y verificadas con firma digital.

No hay nada que aceptar: es el comportamiento por defecto, sin opción de desactivarlo.

### Paso 4 — JarWinX (IA local)

Presentación de JarWinX, la IA integrada en WinX. Se ofrece descargar el modelo de lenguaje base (requiere conexión internet la primera vez, ~4 GB) o saltarlo para configurarlo después.

### Paso 5 — Listo

El asistente cierra y el escritorio WinX queda visible.

---

## 6. El escritorio WinX

### 6.1 Vista general

El escritorio WinX tiene un diseño inspirado en lo mejor del escritorio moderno:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  PANEL SUPERIOR (glass overlay)                                             │
│  [⊞ Inicio]  Nombre Ventana Activa            Hora · Red · Volumen [⊙ JarWinX] │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│                        ÁREA DE ESCRITORIO                                   │
│                        (wallpaper + iconos)                                 │
│                                                                             │
│                                                                             │
│                                                                             │
│                                                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│  PANEL INFERIOR (glass dock)                                                │
│  [Inicio] [Archivos] [Terminal] [Config] [TaskMgr] [Apps...]  [⊘ Firewall]  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Panel superior

- **Botón Inicio (⊞)**: abre el lanzador de aplicaciones con búsqueda, categorías y favoritos.
- **Menú de la app activa**: al estilo macOS, los menús de la aplicación en primer plano aparecen en el panel superior.
- **Reloj**: formato 24h con fecha. Clic para abrir el applet de calendario.
- **Applets del sistema**: volumen, red, energía. Clic para configurar.
- **Orb JarWinX (⊙)**: botón de acceso rápido a la IA. Arrastrarlo para reposicionarlo.

### 6.3 Dock inferior

El dock muestra las aplicaciones fijadas y las que están abiertas. Clic derecho en cualquier app para opciones (fijar/desanclar, cerrar, ventanas).

### 6.4 Menú Inicio / Launcher

Accede con el botón Inicio o la tecla `Super (Windows)`:

- **Búsqueda global**: escribe para buscar aplicaciones, archivos y configuración.
- **Favoritos**: tus apps más usadas, arrastrables y editables.
- **Todas las apps**: lista completa organizada por categorías.
- **Documentos recientes**: acceso rápido a los últimos archivos abiertos.
- **Menú de usuario**: bloquear pantalla, cerrar sesión, reiniciar, apagar.

### 6.5 Atajos de teclado esenciales

| Atajo            | Acción                           |
| ---------------- | -------------------------------- |
| `Super`          | Abrir/cerrar Launcher            |
| `Super + E`      | Abrir JarWinX Files (explorador) |
| `Super + T`      | Abrir winx-terminal (terminal) |
| `Super + J`      | Abrir JarWinX Shell (IA)         |
| `Super + L`      | Bloquear pantalla                |
| `Super + Q`      | Cerrar ventana activa            |
| `Super + D`      | Mostrar/ocultar escritorio       |
| `Super + ←/→`    | Mosaico izquierda/derecha        |
| `Super + ↑`      | Maximizar ventana                |
| `Super + ↓`      | Restaurar/minimizar ventana      |
| `Alt + F4`       | Cerrar aplicación                |
| `Ctrl + Alt + T` | Terminal rápida                  |

---

## 7. Gestión de usuarios y cuentas

### 7.1 Usuarios y grupos

WinX OS utiliza el modelo de usuarios Unix estándar con extensiones NT (para compatibilidad con aplicaciones Win32).

**Crear un nuevo usuario** (desde terminal):

```bash
# Crear usuario con directorio home
useradd -m -s /bin/bash -G users,audio,video,input nombre_usuario

# Establecer contraseña
passwd nombre_usuario

# Añadir a grupo sudo (para privilegios de administrador)
usermod -aG sudo nombre_usuario
```

**Desde WinX Settings → Cuentas**:

1. Abre **WinX Settings** (⚙ en el dock).
2. Navega a **Cuentas → Gestión de usuarios**.
3. Haz clic en **"+ Nueva cuenta"**.
4. Introduce nombre, nombre de usuario y contraseña.
5. Elige el tipo: **Estándar** (sin sudo) o **Administrador** (con sudo).

### 7.2 Inicio de sesión automático

Para configurar autologin en la sesión gráfica:

```bash
# Editar el servicio getty de tty1
sudo mkdir -p /etc/systemd/system/getty@tty1.service.d
sudo nano /etc/systemd/system/getty@tty1.service.d/autologin.conf
```

Contenido:

```ini
[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin tu_usuario --noclear %I linux
```

### 7.3 Pantalla de bloqueo

- **Bloquear**: `Super + L` o menú de usuario → Bloquear.
- **Tiempo de espera automático**: configurable en **Settings → Energía → Bloqueo automático**.

### 7.4 Cuentas en el perfil NT

WinX mantiene un perfil NT compatible en `WinX:\Users\nombre_usuario\` que incluye:

| Carpeta NT  | Ruta Linux            | Descripción           |
| ----------- | --------------------- | --------------------- |
| `Desktop`   | `~/Desktop`           | Escritorio            |
| `Documents` | `~/Documents`         | Documentos            |
| `Downloads` | `~/Downloads`         | Descargas             |
| `Pictures`  | `~/Pictures`          | Imágenes              |
| `Music`     | `~/Music`             | Música                |
| `Videos`    | `~/Videos`            | Vídeos                |
| `AppData`   | `~/.local/share/winx` | Datos de aplicaciones |

---

## 8. Configuración del sistema

### 8.1 WinX Settings

La aplicación **WinX Settings** centraliza toda la configuración del sistema con una interfaz React+MUI organizada en categorías.

Abre con: `Super` → escribir "Configuración" → Enter, o clic en ⚙ en el dock.

### 8.2 Personalización

**Apariencia:**

- Tema visual: WinX Dark / Light / High Contrast / temas de terceros.
- Wallpaper: selecciona de los presets incluidos (dark/light/hc) o carga tu imagen.
- Color de acento: personaliza el color primario del tema.
- Transparencia del panel: ajusta el nivel de glass blur (0–100%).
- Fuentes: tamaño de fuente global e Inter/JetBrains Mono.
- Escala de la pantalla: 100%, 125%, 150%, 200%.

**Panel y Dock:**

- Posición del dock: inferior, lateral izquierdo, lateral derecho.
- Tamaño de iconos del dock.
- Aplicaciones fijadas al dock.

### 8.3 Red

- **Wi-Fi**: escaneo y conexión a redes inalámbricas, gestión de contraseñas.
- **Ethernet**: configuración DHCP o IP estática.
- **VPN**: soporte WireGuard y OpenVPN integrado.
- **Firewall**: acceso rápido a la GUI del firewall WinX Privacy Firewall.

### 8.4 Dispositivos

- **Pantallas**: resolución, frecuencia, múltiples monitores, rotación.
- **Audio**: dispositivos de entrada/salida (bridge PipeWire), volumen por aplicación.
- **Bluetooth**: gestión de dispositivos Bluetooth.
- **Impresoras**: integración con CUPS.
- **Ratón y teclado**: velocidad, aceleración, distribución del teclado.
- **Energía**: tiempo de suspensión, bloqueo automático, gestión de batería (portátiles).

### 8.5 Sistema

- **Información del sistema**: hardware, kernel, versión WinX, identidad del kernel (`/sys/kernel/winx/`).
- **Actualizaciones**: canal (stable/beta/nightly), actualizaciones automáticas, historial.
- **Backup**: snapshots btrfs A/B, restauración a versiones anteriores.
- **Aplicaciones**: gestión de apps instaladas, permisos de aplicación.
- **Idioma y región**: idioma del sistema, formato de fecha/hora, moneda.

### 8.6 Privacidad y seguridad

- **Firewall**: reglas del WinX Privacy Firewall (nftables). Deny-all por defecto.
- **Permisos de aplicaciones**: qué apps pueden acceder a cámara, micrófono, ubicación, archivos.
- **Historial de acciones IA**: registro auditable de lo que JarWinX ha hecho en el sistema.
- **Sesiones activas**: ver y cerrar sesiones de JarWinX Server o JarWinX Mesh activas.
- **Logs**: visualizador de `/var/log/winx/` directamente desde Settings.

### 8.7 IA / JarWinX

- **Modelos instalados**: lista de modelos de **winx-models** instalados, tamaño, fecha. WinX incluye horneados **Qwen2.5 0.5B** (~469 MB) y **Qwen2.5 1.5B** (~1066 MB, por defecto), que no requieren descarga.
- **Descargar modelo**: el dashboard IA muestra el catálogo; usa `winx-models pull <modelo>` para añadir más. `winx-models default` elige el mayor que cabe en la RAM.
- **MCP / AKI Tools**: habilitar/deshabilitar herramientas individuales que JarWinX puede usar.
- **Federación Mesh**: configurar peers de confianza para JarWinX Mesh.
- **Autoaprendizaje**: opt-in (desactivado por defecto). JarWinX redacta borradores de conocimiento en reposo; requieren aprobación humana (ver §11.5).
- **Voz**: configurar motor STT (whisper.cpp) y TTS (espeak-ng out-of-box / voces Piper opcionales), idioma, velocidad.

### 8.8 Fecha y hora

- **Zona horaria**: selecciona tu zona horaria. El **reloj del panel superior** se muestra en la zona configurada.
- **Idioma / locale**: idioma y formato regional del sistema. El reloj del panel aparece **en español** (antes salía en inglés / zona incorrecta).
- **Formato 24 horas**: muestra la hora en formato 24h en lugar de AM/PM.

---

## 9. Aplicaciones incluidas

### 9.1 Aplicaciones del sistema (Tier 2)

Estas aplicaciones están incluidas en todas las ediciones de WinX OS:

| Aplicación            | Icono | Descripción                                                                    |
| --------------------- | ----- | ------------------------------------------------------------------------------ |
| **WinX Launcher**     | ⊞     | Menú de inicio y búsqueda global.                                              |
| **JarWinX Files**     | 📁    | Explorador de archivos con navegación por rutas NT (`WinX:\`).                 |
| **winx-terminal**   | ⬛     | Terminal React+MUI+xterm.js (ADR-0059) con true color y fuente JetBrains Mono. |
| **WinX Settings**     | ⚙     | Centro de control del sistema.                                                 |
| **WinX Task Manager** | 📊    | Monitor de procesos, CPU, RAM y red. Equivalente al Administrador de tareas.   |
| **WinX Welcome**      | 👋    | Asistente de bienvenida en primer arranque.                                    |
| **Applets**           | -     | Calendario, Volumen, Red. Visibles desde el panel superior.                    |
| **WinX Firewall GUI** | 🔒    | Interfaz gráfica para el firewall nftables con reglas por aplicación.          |

### 9.2 Aplicaciones WinX integradas (Tier 2 — applets)

| Aplicación                 | Equivalente Windows | Descripción                                             |
| -------------------------- | ------------------- | ------------------------------------------------------- |
| **Bloc de Notas**          | Notepad             | Editor de texto plano.                                  |
| **Calculadora**            | Calculator          | Calculadora con modos básico, científico y programador. |
| **Paint**                  | Paint               | Editor de imágenes básico con lienzo bitmap.            |
| **Editor del Registro**    | regedit             | Explorador del registro NT compatible.                  |
| **WordPad**                | WordPad             | Editor RTF básico.                                      |
| **Mapa de Caracteres**     | charmap             | Selector de caracteres Unicode.                         |
| **Herramienta de recorte** | Snipping Tool       | Capturas de pantalla parciales o completas.             |

### 9.3 Servicios de sistema incluidos

| Servicio              | Función                                                         |
| --------------------- | --------------------------------------------------------------- |
| **WinX Init** (PID 1) | Arranque paralelo del sistema, equivalente a systemd para WinX. |
| **SCM**               | Service Control Manager: gestiona los servicios NT-style.       |
| **LSASS**             | Autenticación local y gestión de tokens de seguridad.           |
| **winxos-pkg**        | Gestor de paquetes `.wxpkg` con verificación de firma minisign. |

### 9.4 JarWinX Shell — IA integrada

El servicio **JarWinX Shell** (Tier 3) proporciona la interfaz conversacional con la IA local. Se describe en detalle en la sección 11 y en el documento *JarWinX-PersonalidadPropia.md*.

---

## 10. Aplicaciones opcionales — WinX Store

El **WinX Store** permite instalar software adicional mediante paquetes `.wxpkg` firmados digitalmente. Las aplicaciones opcionales **no están en la imagen base** — se instalan bajo demanda.

### Cómo instalar desde el Store

1. Abre **WinX Store** desde el Launcher.
2. Busca la aplicación deseada.
3. Haz clic en **"Instalar"**.
4. El sistema verifica la firma digital del paquete y solicita confirmación.
5. La aplicación queda disponible en el Launcher.

### Aplicaciones preseleccionadas disponibles

| Aplicación      | Categoría      | Tamaño  | Descripción                                                     |
| --------------- | -------------- | ------- | --------------------------------------------------------------- |
| **Firefox ESR** | Web            | ~180 MB | Navegador web con privacidad. Sin telemetría Mozilla activada.  |
| **LibreOffice** | Ofimática      | ~350 MB | Suite ofimática completa: Writer, Calc, Impress, Draw, Base.    |
| **GIMP**        | Imagen         | ~120 MB | Editor de imágenes profesional.                                 |
| **KeePassXC**   | Seguridad      | ~25 MB  | Gestor de contraseñas local con cifrado AES-256.                |
| **Syncthing**   | Sincronización | ~30 MB  | Sincronización P2P de archivos entre equipos. Sin cloud.        |
| **VSCodium**    | Desarrollo     | ~350 MB | Editor de código (Visual Studio Code sin telemetría Microsoft). |
| **Inkscape**    | Diseño         | ~90 MB  | Editor de gráficos vectoriales SVG.                             |
| **VLC**         | Multimedia     | ~60 MB  | Reproductor multimedia universal.                               |
| **Audacity**    | Audio          | ~40 MB  | Editor de audio profesional.                                    |
| **Thunderbird** | Email          | ~90 MB  | Cliente de correo electrónico local.                            |

### Instalar desde terminal

```bash
# Listar paquetes disponibles
winxos-pkg list

# Buscar un paquete
winxos-pkg search firefox

# Instalar un paquete
winxos-pkg install firefox-esr

# Instalar desde archivo .wxpkg local
winxos-pkg install /ruta/al/paquete.wxpkg

# Actualizar todos los paquetes
winxos-pkg upgrade

# Eliminar un paquete
winxos-pkg remove firefox-esr

# Información de un paquete
winxos-pkg info firefox-esr
```

### Seguridad del Store

Todos los paquetes `.wxpkg` en el Store oficial están:

- Firmados con la clave privada del Store WinX (`winx-store.key`).
- Verificados automáticamente por `winxos-pkg` antes de instalar.
- Auditables: el manifiesto incluye checksums de todos los archivos.

---

## 11. Integración con inteligencia artificial

WinX OS es el primer sistema operativo con **IA integrada en el propio kernel** mediante la interfaz **AKI (AI Kernel Interface)**. Esta integración permite que los modelos de IA locales controlen el sistema de forma estructurada, auditada y completamente privada.

### 11.1 Arquitectura IA de WinX

```
┌─────────────────────────────────────────────────────────────────┐
│  JarWinX Shell (Tier 3)                                         │
│  Interfaz conversacional · Modos Plan/Código/Debug/Reunión       │
│       ↕ JSON-RPC sobre UNIX socket                              │
├─────────────────────────────────────────────────────────────────┤
│  AKI — AI Kernel Interface (Tier 0)                             │
│  Broker MCP · 40+ tools auditadas · Política deny-all           │
│  UNIX socket /run/winx/aki.sock                                 │
│       ↕ syscalls                                                │
├─────────────────────────────────────────────────────────────────┤
│  Linux 6.18 LTS + WinX-NT                                       │
└─────────────────────────────────────────────────────────────────┘
```

### 11.2 JarWinX Shell — la IA conversacional

**JarWinX Shell** es la interfaz principal para interactuar con la IA. Se accede mediante:

- Tecla `Super + J` (atajo global).
- Botón ⊙ en el panel superior.
- Terminal: escribir `jarwinx` o `jarwinx ask "tu pregunta"`.

Los modelos se ejecutan con **winx-models**: un servidor local basado en llama.cpp (`winx-llama-server`) que expone una **API compatible con Ollama en `http://127.0.0.1:11434`**.

**Modelos horneados en la ISO** (Apache-2.0, ya instalados — no requieren descarga, se copian a disco al instalar):

| Modelo            | Tamaño    | Uso                                       |
| ----------------- | --------- | ----------------------------------------- |
| **Qwen2.5 0.5B**  | ~469 MB   | Ligero, para equipos con poca RAM         |
| **Qwen2.5 1.5B**  | ~1066 MB  | Por defecto (drafting)                    |

`winx-models default` elige automáticamente el mayor modelo que cabe en la RAM (selección **RAM-consciente**). El **dashboard IA** muestra el catálogo completo y permite descargar más modelos.

**Gestionar modelos:**

```bash
winx-models list              # Ver modelos instalados
winx-models pull <modelo>     # Descargar un modelo adicional del catálogo
winx-models default           # Elegir el mayor modelo que cabe en la RAM
# O desde Settings → IA → Modelos
```

### 11.3 AKI — Qué puede hacer la IA en tu sistema

La IA puede ejecutar acciones en el sistema mediante el AKI. **Todo es auditable** y puedes ver el historial completo en Settings → Privacidad → Historial IA.

| Tool AKI             | Permiso              | Qué hace                                        |
| -------------------- | -------------------- | ----------------------------------------------- |
| `fs.read`            | Auto                 | Leer archivos del sistema                       |
| `fs.write`           | Confirmación         | Crear o modificar archivos                      |
| `fs.list`            | Auto                 | Listar contenidos de carpetas                   |
| `process.list`       | Auto                 | Ver procesos activos                            |
| `process.spawn`      | Confirmación         | Ejecutar comandos                               |
| `pkg.list`           | Auto                 | Listar software instalado                       |
| `pkg.install`        | Confirmación + Admin | Instalar software                               |
| `settings.read`      | Auto                 | Leer configuración del sistema                  |
| `settings.write`     | Confirmación         | Modificar configuración                         |
| `notifications.send` | Auto                 | Mostrar notificaciones                          |
| `display.screenshot` | Confirmación         | Captura de pantalla                             |
| `speech.listen`      | Explícito            | Transcribir audio del micrófono (whisper.cpp local) |
| `speech.speak`       | Auto                 | Reproducir texto por voz (espeak-ng local)      |

**Configurar qué puede hacer la IA:**

Settings → IA/JarWinX → MCP/AKI Tools → activa o desactiva cada tool individualmente.

### 11.4 Voz — STT y TTS local

WinX incluye reconocimiento de voz y síntesis de voz **completamente local**:

- **STT (Speech-to-Text)**: [Whisper](https://github.com/openai/whisper) via whisper.cpp. Transcribe tu voz a texto sin enviar audio a ningún servidor.
- **TTS (Text-to-Speech)**: **espeak-ng** funciona **out-of-box desde el primer arranque, sin descargar ningún modelo**. Para voces neuronales de mayor calidad, las voces [Piper](https://github.com/rhasspy/piper) en español e inglés son una descarga opcional. Todo se ejecuta localmente.

**Usar voz con JarWinX:**

- Pulsa el botón de micrófono en la ventana de JarWinX Shell.
- O usa el atajo `Super + Shift + J` para activar el dictado rápido.
- JarWinX leerá sus respuestas en voz alta si activas "Respuestas de voz" en Settings → IA → Voz.

### 11.5 Autoaprendizaje supervisado (opt-in)

El chat de **JarWinX Intelligence** usa ahora un **LLM real** (winx-models), no solo respuestas AIML predefinidas.

Además, JarWinX puede aprender de lo que no sabe contestar mediante **autoaprendizaje supervisado**:

- Cuando el sistema está **en reposo**, JarWinX Shell redacta **borradores** de nuevas categorías AIML (con el LLM local + RAG) para las preguntas que no supo responder.
- **Nada se aplica automáticamente** (ADR-0092 §8.3): cada borrador exige **aprobación humana**.
- Revisas y apruebas los borradores en la vista **LearningReview** de JarWinX Intelligence.
- La barra superior muestra un aviso (**LearningAlert**) con el número de validaciones pendientes.

La función está **desactivada por defecto**. Actívala en **Ajustes ▸ JarWinX ▸ Autoaprendizaje** (opt-in). Todo el proceso es **100% local**.

---

## 12. Trabajo remoto y colaborativo

### 12.1 JarWinX Meet — Videollamadas P2P

**JarWinX Meet** permite realizar videollamadas y reuniones con compartición de pantalla entre equipos WinX, **sin servidor central ni cuenta de terceros**.

- **Protocolo**: WebRTC P2P sobre red local o VPN WireGuard.
- **Cifrado**: DTLS-SRTP end-to-end.
- **Pantalla compartida**: compartir ventana individual o escritorio completo.
- **Notas de reunión**: JarWinX transcribe automáticamente (Whisper local) y genera resumen al finalizar.
- **Límite de participantes**: hasta 8 personas por sala (LAN), sin límite con servidor de señalización propio.

**Iniciar una reunión:**

```bash
# Crear sala y compartir enlace
jarwinx-meet create --name "Reunión diseño"

# Unirse a una sala
jarwinx-meet join winx://192.168.1.10:9292/sala-id

# Desde la GUI: Launcher → JarWinX Meet
```

### 12.2 JarWinX Mesh — Red de agentes IA

**JarWinX Mesh** (addon opcional) forma una malla privada entre equipos WinX que permite:

- **Compartir tools MCP** entre equipos de forma auditada.
- **Inferencia distribuida**: un equipo con GPU potente puede procesar peticiones IA de otro equipo de la red.
- **Contexto compartido**: los agentes de diferentes equipos pueden compartir fragmentos de contexto bajo opt-in explícito.
- **Auditoría centralizada**: todos los accesos de la malla quedan registrados.

**Instalar y configurar:**

```bash
# Instalar el addon
winxos-pkg install jarwinx-mesh

# Añadir un peer de confianza
jarwinx-mesh peer add 192.168.1.20 --fingerprint SHA256:xxxx...

# Exponer una tool al peer
jarwinx-mesh tools expose fs.read --to peer-hostname
```

Desde **Settings → IA → Federación** puedes gestionar peers y tools visualmente.

> 🔒 **Seguridad**: JarWinX Mesh usa mTLS con identidades Ed25519. Sin peers configurados, no hay ningún socket de red escuchando. El AKI local nunca se expone directamente a la red.

### 12.3 JarWinX Server — Escritorio web remoto

**JarWinX Server** (addon opcional) permite acceder a las aplicaciones WinX desde cualquier navegador web de la misma red, **sin instalar nada en el cliente**.

**Activar el acceso remoto:**

```bash
# Instalar
winxos-pkg install jarwinx-server

# Configurar y arrancar
jarwinx-server config --port 8899 --expose-apps winxos-settings,jarwinx-files
jarwinx-server start

# Acceder desde otro dispositivo:
# https://nombre-equipo.local:8899
```

El navegador remoto obtiene una interfaz WinX completa con el tema del equipo de origen, autenticada con las credenciales locales del usuario.

### 12.4 Sincronización de archivos — Syncthing

Para sincronizar archivos entre equipos sin servidor centralizado, instala **Syncthing** desde el Store:

```bash
winxos-pkg install syncthing
systemctl --user enable --now syncthing
# Abre http://localhost:8384 para configurar carpetas compartidas
```

---

## 13. Privacidad y seguridad

### 13.1 Principios de privacidad de WinX OS

WinX OS fue diseñado con privacidad como requisito de arquitectura, no como opción posterior:

| Garantía                        | Implementación                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cero telemetría**             | Variable de entorno `WINX_TELEMETRY=off` fijada en cmdline del kernel e inicialización del sistema. Imposible activar a través de configuración.          |
| **Firewall deny-all**           | `nftables` configurado con política de salida `drop` desde el primer segundo del arranque. Cada aplicación que necesita red requiere una regla explícita. |
| **IA 100% local**               | Ningún dato de conversaciones, archivos ni comandos sale del equipo. winx-models (llama.cpp, API compat Ollama :11434), whisper.cpp y espeak-ng locales.  |
| **Sin cuentas cloud**           | WinX no requiere crear ni vincular ninguna cuenta externa. Las actualizaciones se verifican con firma digital y no envían información sobre tu sistema.   |
| **Actualizaciones verificadas** | Todos los paquetes están firmados con minisign. `winxos-pkg` verifica la firma antes de instalar.                                                         |
| **Código auditable**            | Todo el sistema es código abierto bajo licencias OSI.                                                                                                     |

### 13.2 WinX Privacy Firewall

El firewall de WinX va más allá de un firewall de red tradicional: **gestiona permisos de red por aplicación**.

**Ver y editar reglas:**

Abre **WinX Firewall GUI** (🔒 en el dock) o ejecuta:

```bash
# Ver reglas activas
nft list ruleset

# Permitir Firefox
winx-firewall allow firefox-esr --dest 443/tcp

# Bloquear una aplicación completamente
winx-firewall block appname

# Ver registro de conexiones bloqueadas
tail -f /var/log/winx/firewall.log
```

### 13.3 Gestión de permisos de aplicaciones

WinX Settings → Privacidad → Permisos de aplicaciones permite controlar:

- **Cámara**: qué aplicaciones pueden acceder a la cámara.
- **Micrófono**: qué aplicaciones pueden acceder al audio (JarWinX Speech usa Whisper local).
- **Ubicación**: WinX no tiene GPS nativo; el permiso aplica a triangulación Wi-Fi.
- **Archivos**: directorios a los que cada aplicación puede acceder.
- **IA/AKI**: qué tools MCP puede usar cada agente.

### 13.4 Cifrado del disco

El instalador soporta cifrado LUKS2 del disco completo. Si activaste el cifrado, WinX pedirá la frase de paso al arrancar antes de mostrar el menú GRUB.

```bash
# Verificar que el cifrado está activo
lsblk -o NAME,FSTYPE,SIZE,MOUNTPOINT
cryptsetup status winx-root
```

### 13.5 Snapshots y recuperación

WinX usa **btrfs con snapshots A/B** para actualizaciones atómicas:

- Cada actualización del sistema crea un snapshot del sistema actual antes de aplicar cambios.
- Si una actualización falla o el sistema no arranca, GRUB muestra la opción de arrancar desde el snapshot anterior.

```bash
# Listar snapshots disponibles
btrfs subvolume list /

# Restaurar snapshot manualmente
winxos-update rollback --to snapshot-20260605

# Desde GRUB: selecciona "WinX — Versión anterior" en el menú de recuperación
```

---

## 14. Resolución de problemas frecuentes

### Pantalla negra tras arrancar

**Causa probable**: el compositor Wayland no pudo acceder a DRM/KMS (GPU no soportada o VirtualBox sin 3D).

**Solución**:

1. Reinicia y selecciona **"Modo seguro (nomodeset)"** en el menú GRUB.
2. En el sistema arrancado, abre terminal y ejecuta: `winx-qa-tty` para diagnóstico.
3. Verifica los logs: `cat /var/log/winx/compositor.log`

### El audio no funciona

```bash
# Verificar PipeWire
systemctl --user status pipewire pipewire-pulse
wpctl status

# Reiniciar PipeWire
systemctl --user restart pipewire pipewire-pulse
```

### Wi-Fi no detectado

```bash
# Ver interfaces de red
ip link show
# Ver firmwares cargados
dmesg | grep -i firmware
# Instalar firmware no-libre si falta
winxos-pkg install firmware-iwlwifi  # Intel
winxos-pkg install firmware-realtek  # Realtek
```

### JarWinX no responde

```bash
# Verificar estado del servicio
systemctl --user status jarwinx-shell
# Ver logs
journalctl --user -u jarwinx-shell -n 50
# Reiniciar
systemctl --user restart jarwinx-shell
# Verificar que winx-models (runtime LLM) está activo
systemctl --user status winx-models
winx-models list
winx-models status   # comprueba la API compatible Ollama en :11434
```

### Aplicación Win32 no arranca

```bash
# Verificar Wine 11
wine --version
# Ejecutar con diagnóstico
WINEDEBUG=+all wine programa.exe 2>&1 | head -50
# Ver logs Wine
cat ~/.local/share/winx/wine.log
```

### El sistema no arranca tras actualización

1. Reinicia y selecciona **"WinX — Versión anterior"** en el menú GRUB de recuperación.
2. Desde la versión anterior: `winxos-update rollback`
3. Reporta el error: `winxos-update report-bug`

---

## 15. Licencias y créditos

WinX OS es software libre. Los componentes principales y sus licencias:

| Componente                   | Licencia   | Origen                      |
| ---------------------------- | ---------- | --------------------------- |
| Linux 6.18 LTS (kernel base) | GPL-2.0    | kernel.org                  |
| WinX-NT Subsystem            | GPL-2.0    | Desarrollo propio + ReactOS |
| AKI (AI Kernel Interface)    | MIT        | Desarrollo propio           |
| Wine 11 (capa Win32)         | LGPL-2.1   | winehq.org                  |
| wlroots (compositor)         | MIT        | gitlab.freedesktop.org      |
| llama.cpp (runtime LLM)      | MIT        | github.com/ggerganov        |
| Qwen2.5 0.5B/1.5B (modelos)  | Apache-2.0 | huggingface.co/Qwen         |
| Whisper.cpp (STT)            | MIT        | github.com/ggerganov        |
| espeak-ng (TTS)              | GPL-3.0    | github.com/espeak-ng        |
| Piper (TTS neuronal, opc.)   | MIT        | github.com/rhasspy          |
| React + MUI (UI framework)   | MIT        | reactjs.org, mui.com        |
| Open-Shell (WinX Shell base) | MIT        | open-shell.github.io        |
| ReactOS applets              | GPL-2.0    | reactos.org                 |

Para la lista completa de dependencias y sus licencias: `winxos-pkg licenses` o consulta el archivo `THIRD-PARTY-NOTICES.md` en el repositorio.

---

*WinX OS es un proyecto de código abierto. Contribuciones, reportes de errores y propuestas de mejora en https://winx.local/contribute*

*© 2026 WinX OS Project Contributors — Licencia MIT para código original.*
