# 12 — Sistema de Ficheros WinX

> **🔒 v1-FROZEN** (RF3 — 2026-06-01): el layout de disco (subvolúmenes btrfs), el namespace
> virtual y el mapeo NT son **contratos inmutables** en v1.0. Modificaciones requieren
> aprobación humana (§8.3) + ADR explícito. Bloqueado por `freeze-guard.yml`.
>
> Definición canónica del layout de disco, namespace virtual de usuario y mapeo NT para WinX v1.0. Todo componente que lea o escriba al disco debe seguir estas convenciones.

---

## 1. Filosofía de diseño

WinX presenta al usuario un sistema de ficheros **limpio y localizado**, totalmente diferente del layout POSIX que el kernel usa internamente. Esta dualidad se consigue mediante tres capas:

| Capa | Quién la ve | Descripción |
|---|---|---|
| **Física (FHS + WinX)** | Kernel, daemons, herramientas de sistema | Árbol POSIX estándar + subtree `/winx/` |
| **NT Object Namespace** | Programas Win32/WinX-NT | Unidades `C:`, `D:`, pipes, devices |
| **Namespace Virtual WinX** | Usuario final (Explorer, File Picker) | Tres carpetas localizadas; Linux oculto |

**Principios no negociables:**

1. Un usuario ordinario nunca ve `/bin`, `/etc`, `/usr`, ni ningún directorio POSIX raíz.
2. El explorador muestra exactamente tres entradas en el nivel raíz: **Sistema**, **Aplicaciones**, **Usuarios** (nombres localizados por idioma).
3. Los programas Win32/WinX-NT usan paths NT (`C:\WinX\...`); los daemons Linux usan paths POSIX (`/winx/...`). La traducción es responsabilidad del NT Object Manager.
4. El filesystem físico es **btrfs** con subvolúmenes — permite rollback atómico de actualizaciones del sistema.
5. Los nombres de los tres directorios raíz son **internos e invariables** (`SISTEMA`, `APLICACIONES`, `USUARIOS`); el Explorer los traduce en tiempo de ejecución.

---

## 2. Particionado de disco de referencia

### 2.1 Esquema GPT (disco único, instalación típica)

```
┌────────────────────────────────────────────────────────────────┐
│  GPT Partition Table                                           │
├──────┬──────────┬────────┬───────────────────────────────────┤
│  #   │ Tamaño   │ Tipo   │ Contenido                          │
├──────┼──────────┼────────┼───────────────────────────────────┤
│  1   │ 512 MiB  │ EF00   │ EFI System Partition (FAT32)       │
│      │          │        │ Montada en /boot/efi               │
├──────┼──────────┼────────┼───────────────────────────────────┤
│  2   │ 4–8 GiB  │ 8200   │ Swap (o swapfile en btrfs @swap)  │
├──────┼──────────┼────────┼───────────────────────────────────┤
│  3   │ Resto    │ 8300   │ Root — btrfs con subvolúmenes      │
│      │          │        │ Ver §2.2                           │
└──────┴──────────┴────────┴───────────────────────────────────┘
```

> **Mínimo recomendado**: 32 GiB disco total. Instalación base WinX ocupa ~6–8 GiB.

### 2.2 Subvolúmenes btrfs

```
Subvolumen       Punto de montaje     Opciones mount
────────────────────────────────────────────────────────────────────
@                /                    noatime,compress=zstd:3
@home            /home                noatime,compress=zstd:3
@winx            /winx                noatime,compress=zstd:3,nodev
@var             /var                 noatime,nodatacow
@tmp             /tmp                 noatime (o tmpfs)
@snapshots       /.snapshots          noatime
@winx-apps       /winx/apps           noatime,compress=zstd:3,nodev,nosuid
```

**Justificación de subvolúmenes separados**:

- `@winx`: permite snapshot del árbol WinX antes de actualizaciones del sistema; un rollback solo restaura `/winx/` sin tocar `/home/`.
- `@winx-apps`: permite snapshot de aplicaciones instaladas separado del OS base.
- `@var` con `nodatacow`: evita fragmentación en bases de datos y logs (btrfs COW es contraproducente para archivos de escritura frecuente).

### 2.3 Opciones de montaje globales

```ini
# /etc/fstab relevante
LABEL=WINX-ROOT   /            btrfs  subvol=@,noatime,compress=zstd:3,space_cache=v2  0 1
LABEL=WINX-ROOT   /home        btrfs  subvol=@home,noatime,compress=zstd:3              0 2
LABEL=WINX-ROOT   /winx        btrfs  subvol=@winx,noatime,compress=zstd:3,nodev       0 2
LABEL=WINX-ROOT   /winx/apps   btrfs  subvol=@winx-apps,noatime,compress=zstd:3,nodev,nosuid 0 2
LABEL=WINX-ROOT   /var         btrfs  subvol=@var,noatime,nodatacow                    0 2
LABEL=WINX-ROOT   /.snapshots  btrfs  subvol=@snapshots,noatime                        0 2
LABEL=EFI         /boot/efi    vfat   umask=0077                                        0 2
tmpfs             /tmp         tmpfs  defaults,nosuid,nodev,size=2G                     0 0
```

---

## 3. Layout físico — árbol POSIX

```
/                          ← raíz btrfs (@)
├── bin  → usr/bin         ← merged-usr (symlink)
├── sbin → usr/bin
├── lib  → usr/lib
├── lib64 → usr/lib
├── boot/                  ← bootloader + vmlinuz + initrd
│   └── efi/               ← ESP (FAT32 montado)
├── dev/                   ← devtmpfs
├── etc/                   ← configuración del sistema Linux
│   ├── winx/              ← configuración WinX visible desde POSIX
│   │   ├── locale/        ← ficheros i18n FS (ver §6)
│   │   └── machine-id     ← ID máquina (no HWID, solo UUID v4 local)
│   └── fstab, hosts, ...
├── home/                  ← subvolumen @home; cuentas de usuario
│   ├── <usuario>/         ← home de cada cuenta (ver §5.2)
│   └── shared/            ← carpeta pública compartida entre usuarios
├── opt/                   ← apps terceros no-WinX (opcional, evitar)
├── proc/                  ← procfs
├── run/                   ← tmpfs runtime
│   └── winx/              ← sockets WinX (AKI, pipes NT...)
├── sys/                   ← sysfs
├── tmp/                   ← tmpfs, vaciado en reboot
├── usr/                   ← programas sistema Linux base
│   ├── bin/               ← ejecutables Linux
│   ├── lib/               ← librerías Linux
│   ├── share/             ← datos arquitectura-independiente
│   └── include/           ← headers (paquetes -dev)
├── var/                   ← subvolumen @var
│   ├── log/               ← logs Linux
│   ├── lib/               ← estado persistente daemons Linux
│   └── winx/
│       ├── registry/      ← hives NT (SYSTEM, SOFTWARE, SAM, SECURITY)
│       └── logs/          ← logs WinX (accesibles como C:\WinX\Logs\)
└── winx/                  ← subvolumen @winx — ÁRBOL WinX OS (ver §4)
```

> **Regla**: todo lo que pertenece a WinX OS vive en `/winx/`. Todo lo que pertenece a Linux base vive en `/usr/`. Los procesos de usuario viven en `/home/`. Esta separación es inviolable.

---

## 4. Árbol WinX OS — `/winx/`

```
/winx/                          ← raíz del OS WinX (≡ C:\WinX\)
├── system32/                   ← DLLs y EXEs NT (ntdll, kernel32, user32, gdi32…)
│   ├── ntdll.dll
│   ├── kernel32.dll
│   ├── user32.dll
│   ├── gdi32.dll
│   ├── advapi32.dll
│   ├── csrss.exe
│   ├── lsass.exe
│   ├── services.exe
│   ├── winlogon.exe
│   └── drivers/               ← .sys drivers NT (Ring 3 + módulos kernel)
│       └── *.sys
├── syswow64/                   ← DLLs 32-bit compat (post-v1.0)
├── sysnative/                  ← alias para acceso 32→64 (post-v1.0)
├── fonts/                      ← fuentes del sistema
│   └── *.ttf / *.otf / *.ttc
├── cursors/                    ← cursores del sistema
├── config/                     ← configuración WinX de máquina
│   ├── locale/
│   │   └── fs-names.ini        ← nombres localizados de directorios (ver §6)
│   ├── themes/                 ← temas .msstyles instalados
│   │   └── winx-default/
│   ├── oobe/                   ← configuración primer arranque
│   └── machine.conf            ← hostname, timezone, lang default
├── boot/                       ← ficheros boot WinX (UEFI vars, splash)
├── services/                   ← binarios de servicios propios WinX
│   ├── winxos-update             ← daemon actualizaciones
│   ├── winx-pkg-daemon         ← daemon paquetes
│   ├── aki-broker              ← AKI MCP Broker
│   └── winx-speech/           ← daemon TTS/STT (Tier 3)
├── apps/                       ← subvolumen @winx-apps (ver §5.1)
│   ├── system/                 ← apps incluidas en el OS base
│   │   ├── jarwinx-files/
│   │   ├── winxos-settings/
│   │   ├── winx-terminal/
│   │   ├── winx-taskbar/
│   │   └── winxos-store/
│   └── installed/              ← apps instaladas por el usuario / admin
│       └── <appid-version>/    ← cada app en su propio directorio
│           ├── app.wxpkg       ← manifiesto
│           ├── bin/
│           ├── lib/
│           └── data/
├── localstate/                 ← datos globales de apps (≡ C:\ProgramData\)
│   └── <appid>/
├── runtime/                    ← runtime WinX-NT (Wine forks, JR, etc.)
│   ├── wine/                   ← Wine 11 fork base (ADR-0042)
│   └── winx-jr/                ← Bun fork (Tier 3)
└── winx-nt/                    ← (kernel-side, solo lectura userspace)
    └── ← sección gestionada por el instalador del kernel; no modificar
```

### 4.1 Versiones y actualizaciones

Los subvolúmenes btrfs permiten **rollback atómico**:

```
Snapshot antes de actualización:  /.snapshots/@winx-pre-update-20260521
Actualización aplica a:           /winx/  (subvolumen @winx live)
Rollback si falla:                btrfs subvolume snapshot -r /.snapshots/... /winx
```

`winxos-update` (Tier 1) gestiona el ciclo completo: descarga → verify (minisign) → snapshot → apply → verify boot → commit o rollback.

---

## 5. Namespace Virtual WinX — lo que ve el usuario

### 5.1 Raíz virtual del explorador

El explorador WinX presenta una vista **virtualizada** del disco. Los tres directorios raíz son las **únicas entradas visibles** para el usuario normal:

```
📁 Sistema          ← /winx/apps/system/ + /winx/  (solo lectura para no-admin)
📁 Aplicaciones     ← /winx/apps/installed/
📁 Usuarios         ← /home/
```

Todo el árbol Linux (`/bin`, `/etc`, `/usr`, `/var`, etc.) está **oculto**. Solo administradores y herramientas de sistema pueden activar "Mostrar árbol del sistema" en el Explorador para ver el árbol POSIX completo.

> **Implementación**: el WinX Explorer consulta el NT Object Manager para resolver la vista virtual. No usa bind mounts ni OverlayFS; es una capa de presentación pura en el cliente del explorador.

### 5.2 Estructura de carpetas de usuario

Dentro de `Usuarios/<nombre>/` (físico: `/home/<nombre>/`):

```
/home/<usuario>/
├── .winx/                     ← dotdir WinX (oculto en Explorer)
│   ├── appdata/
│   │   ├── Local/             ← ≡ C:\Users\<name>\AppData\Local\
│   │   ├── Roaming/           ← ≡ C:\Users\<name>\AppData\Roaming\
│   │   └── LocalLow/          ← ≡ C:\Users\<name>\AppData\LocalLow\
│   ├── ntuser.dat             ← hive NT HKCU personal
│   └── profile/               ← perfil NT (NTUSER.DAT cargado en logon)
├── Desktop/    (Escritorio)    ← XDG_DESKTOP_DIR
├── Documents/  (Documentos)
├── Downloads/  (Descargas)
├── Pictures/   (Imágenes)
├── Music/      (Música)
├── Videos/
├── Public/     (Compartido)   ← visible a otros usuarios del sistema
└── <nombre de apps>...        ← datos de apps en plain dotdirs (ocultos)
```

Los **nombres en negrita** son los que ve el usuario en el explorador (localizados). Los nombres físicos en disco son siempre en inglés (compatibilidad con herramientas Linux).

> **Regla**: los directorios de usuario en disco usan **siempre nombres en inglés** (`Documents`, no `Documentos`). La localización es responsabilidad del explorador y las APIs de shell, nunca del filesystem.

### 5.3 Carpeta compartida entre usuarios

`/home/shared/` es accesible como `Usuarios/Compartido/` desde el explorador. Permisos: `rwxrwsr-x` (GID winx-users, sticky-bit de grupo). Cualquier archivo creado aquí hereda el grupo `winx-users`.

---

## 6. Localización de nombres de directorio

### 6.1 Fichero de mapeo

`/winx/config/locale/fs-names.ini` define los nombres de presentación de los tres directorios raíz y de las carpetas de usuario XDG:

```ini
# WinX Virtual Filesystem Display Names
# Formato: CLAVE = locale:nombre[, locale:nombre, ...]
# El explorador usa el nombre del locale activo; fallback → en_US.

[root]
SISTEMA      = es_ES:Sistema,     en_US:System,        fr_FR:Système,       de_DE:System,      pt_BR:Sistema,     zh_CN:系统,   ja_JP:システム
APLICACIONES = es_ES:Aplicaciones, en_US:Applications,  fr_FR:Applications,  de_DE:Anwendungen, pt_BR:Aplicativos, zh_CN:应用,   ja_JP:アプリ
USUARIOS     = es_ES:Usuarios,     en_US:Users,         fr_FR:Utilisateurs,  de_DE:Benutzer,    pt_BR:Usuários,    zh_CN:用户,   ja_JP:ユーザー

[user-folders]
Desktop      = es_ES:Escritorio,  en_US:Desktop,       fr_FR:Bureau,        de_DE:Schreibtisch, pt_BR:Área de Trabalho
Documents    = es_ES:Documentos,  en_US:Documents,     fr_FR:Documents,     de_DE:Dokumente,    pt_BR:Documentos
Downloads    = es_ES:Descargas,   en_US:Downloads,     fr_FR:Téléchargements, de_DE:Downloads,  pt_BR:Downloads
Pictures     = es_ES:Imágenes,    en_US:Pictures,      fr_FR:Images,        de_DE:Bilder,       pt_BR:Imagens
Music        = es_ES:Música,      en_US:Music,         fr_FR:Musique,       de_DE:Musik,        pt_BR:Música
Videos       = es_ES:Videos,      en_US:Videos,        fr_FR:Vidéos,        de_DE:Videos,       pt_BR:Vídeos
Public       = es_ES:Compartido,  en_US:Shared,        fr_FR:Partagé,       de_DE:Freigegeben,  pt_BR:Compartilhado

[system-folders]
SISTEMA_APPS = es_ES:Aplicaciones del Sistema, en_US:System Applications, fr_FR:Applications système
```

### 6.2 API de resolución

```c
// Tier 2 — winx-panel / jarwinx-files
// Resuelve el nombre de pantalla para un directorio virtual.
const wchar_t *WinxGetDisplayName(WINX_VIRTUAL_DIR dir, LCID locale);
```

La implementación lee el INI cacheado en memoria al inicio de sesión. Los cambios de idioma no requieren reinicio: el explorador recarga el caché en el evento `WM_WINX_LOCALE_CHANGE`.

---

## 7. Mapeo NT — Namespace del Object Manager

### 7.1 Tabla de mapeo C: ↔ POSIX

```
Path NT                                  Path POSIX
──────────────────────────────────────────────────────────────────────────
C:\                                  →  / (raíz virtual NT; ver nota*)
C:\WinX\                             →  /winx/
C:\WinX\System32\                    →  /winx/system32/
C:\WinX\Fonts\                       →  /winx/fonts/
C:\WinX\Config\                      →  /winx/config/
C:\WinX\Logs\                        →  /var/winx/logs/
C:\Users\                            →  /home/
C:\Users\<name>\                     →  /home/<name>/
C:\Users\<name>\AppData\Local\       →  /home/<name>/.winx/appdata/Local/
C:\Users\<name>\AppData\Roaming\     →  /home/<name>/.winx/appdata/Roaming/
C:\Users\<name>\AppData\LocalLow\    →  /home/<name>/.winx/appdata/LocalLow/
C:\Users\<name>\Desktop\             →  /home/<name>/Desktop/
C:\Users\<name>\Documents\          →  /home/<name>/Documents/
C:\Users\<name>\Downloads\          →  /home/<name>/Downloads/
C:\Program Files\                    →  /winx/apps/installed/
C:\Program Files (x86)\             →  /winx/apps/installed-x86/   (post-v1.0)
C:\ProgramData\                      →  /winx/localstate/
C:\Temp\                             →  /tmp/
C:\Windows\                         →  /winx/    (alias de compatibilidad)
C:\Windows\System32\                →  /winx/system32/
──────────────────────────────────────────────────────────────────────────
Objetos especiales NT
──────────────────────────────────────────────────────────────────────────
\SystemRoot\                         →  /winx/        (≡ C:\WinX\)
\SystemRoot\System32\                →  /winx/system32/
\??\C:\                              →  raíz virtual NT
\\.\pipe\<name>                      →  /run/winx/pipes/<name>
\\.\device\<name>                    →  /dev/<name>
\\.\BootDevice                       →  / (Linux root)
\REGISTRY\MACHINE\SYSTEM            →  /var/winx/registry/SYSTEM
\REGISTRY\MACHINE\SOFTWARE          →  /var/winx/registry/SOFTWARE
\REGISTRY\MACHINE\SAM               →  /var/winx/registry/SAM
\REGISTRY\MACHINE\SECURITY          →  /var/winx/registry/SECURITY
\REGISTRY\USER\<sid>                 →  /home/<name>/.winx/ntuser.dat
```

> **Nota sobre `C:\`**: La raíz de C: en WinX es una raíz virtual que solo contiene `WinX\`, `Users\`, `Program Files\`, `ProgramData\` y `Temp\`. **No** expone el árbol Linux raíz. Para acceder al árbol Linux desde NT, se puede usar `L:\` → `/` (drive opcional solo para administradores, desactivado por defecto; ver ADR-0014).

### 7.2 Reglas del Object Manager

El NT Object Manager (parte de `WinX-NT`, Tier 0) mantiene una tabla hash de traducciones NT ↔ POSIX. Las reglas son:

1. **Prioridad de lookup**: tabla de rutas exactas → prefijo más largo → fallback a denegación.
2. **Case sensitivity**: los paths NT son case-insensitive (convertidos a lowercase para lookup). Los paths POSIX son case-sensitive. La conversión se hace al entrar al Object Manager.
3. **Rutas relativas**: resueltas contra el directorio de trabajo del proceso (`PEB.ProcessParameters.CurrentDirectory`), que el Object Manager mapea a su equivalente POSIX.
4. **Symlinks NT**: creados como entradas en la tabla de traducciones (no como symlinks POSIX, para evitar confusión de capas).

---

## 8. Instalación de aplicaciones

### 8.1 Tipos de aplicación y su destino

| Tipo de aplicación | Tier | Destino físico | Path NT |
|---|---|---|---|
| OS base (ISO, no removible) | 1/2/3 | `/winx/system32/` o `/winx/services/` | `C:\WinX\System32\` |
| App del sistema (bundled) | 2/3 | `/winx/apps/system/<appid>/` | `C:\WinX\apps\system\<appid>\` |
| App instalada (global) | 4 | `/winx/apps/installed/<appid-ver>/` | `C:\Program Files\<appid>\` |
| App instalada (usuario) | 4 | `/home/<u>/.winx/apps/<appid-ver>/` | `C:\Users\<u>\LocalApps\<appid>\` |
| App portátil (.wxpkg) | 4 | cualquiera con permisos | igual al contenedor padre |
| Addon Tier 4 | 4 | `/winx/apps/installed/` | `C:\Program Files\` |

### 8.2 Estructura de un paquete instalado

```
/winx/apps/installed/<appid>-<version>/
├── app.wxmanifest          ← metadatos (id, version, entrypoints, perms)
├── bin/                    ← ejecutables
│   └── <appid>.exe
├── lib/                    ← DLLs propias de la app
├── data/                   ← recursos read-only de la app
├── icons/                  ← iconos (seguir spec freedesktop.org icon theme)
├── share/
│   └── locale/             ← cadenas localizadas de la app
└── .hash                   ← SHA-256 del manifiesto firmado (minisign)
```

> **Regla**: ninguna app instalada escribe en su propio directorio de instalación en runtime. Datos de usuario → `AppData/Local/<appid>` o `AppData/Roaming/<appid>`. Datos globales → `/winx/localstate/<appid>`.

### 8.3 Aislamiento (post-v1.0)

Para v2.0 se planea aislamiento por namespace Linux (namespaces de mount + user). Las apps instaladas via Store se ejecutarán con una vista de FS reducida: solo ven `C:\Program Files\<su appid>`, `C:\Users\<usuario>`, `C:\Temp`. No tienen acceso a `C:\WinX\System32` excepto a través de los símbolos de importación resueltos por el loader.

---

## 9. Permisos y seguridad

### 9.1 Propietarios y grupos base

| Ruta | Propietario | Grupo | Modo |
|---|---|---|---|
| `/winx/system32/` | root | winx-system | `755` |
| `/winx/apps/system/` | root | winx-system | `755` |
| `/winx/apps/installed/` | root | winx-apps | `775` |
| `/winx/config/` | root | winx-system | `755` |
| `/winx/localstate/` | root | winx-apps | `1775` |
| `/home/<user>/` | `<user>` | `<user>` | `700` |
| `/home/shared/` | root | winx-users | `1775` |
| `/var/winx/registry/` | root | winx-system | `700` |

### 9.2 Grupos WinX

| Grupo | Descripción |
|---|---|
| `winx-system` | Componentes del OS; solo root puede escribir |
| `winx-apps` | Apps instaladas globalmente |
| `winx-users` | Todos los usuarios con sesión activa |
| `winx-admin` | Administradores del sistema (equivale a sudo + NT Administrators) |
| `winxos-pkg` | El daemon `winxos-pkg` instala como este grupo (no root) |

### 9.3 NT ACLs

Los objetos dentro de `C:\` tienen ACLs NT almacenadas en atributos extendidos del FS (`xattr user.winx.acl`). El NT Security Reference Monitor (SRM, Tier 0) los gestiona. Para accesos POSIX, el SRM proyecta las ACLs NT a bits POSIX (rwx). Para accesos NT, usa las ACLs directas.

---

## 10. Registry

El registry NT vive en `/var/winx/registry/` como hives binarios (formato REGF compatible con Windows y ReactOS):

```
/var/winx/registry/
├── SYSTEM          ← HKLM\SYSTEM (HW, servicios, boot config)
├── SOFTWARE        ← HKLM\SOFTWARE (apps, componentes)
├── SAM             ← HKLM\SAM (cuentas locales; permisos restrictivos)
├── SECURITY        ← HKLM\SECURITY (políticas; solo LSASS)
├── DEFAULT         ← HKU\.DEFAULT (perfil usuario por defecto)
└── <SID>/          ← HKU\<SID> = NTUSER.DAT de cada usuario
                        (symlink a /home/<user>/.winx/ntuser.dat)
```

`winxos-init` monta los hives SYSTEM y SOFTWARE en el arranque. SAM y SECURITY los carga LSASS. NTUSER.DAT se carga en el logon de cada usuario.

---

## 11. Directorios especiales (runtime)

```
/run/winx/
├── aki.sock        ← socket UNIX del AKI Broker (Tier 0)
├── pipes/          ← Named Pipes NT (\\.\pipe\<name>)
├── sessions/       ← sesiones de usuario activas
└── winlogon.pid    ← PID de winlogon

/tmp/               ← tmpfs 2 GiB; vaciado en reboot
                        Equivale a C:\Temp\
```

---

## 12. Tabla de resumen: ¿Dónde va cada cosa?

| Tipo de fichero | Ruta POSIX | Path NT |
|---|---|---|
| DLLs del OS | `/winx/system32/*.dll` | `C:\WinX\System32\` |
| Drivers (.sys) | `/winx/system32/drivers/*.sys` | `C:\WinX\System32\drivers\` |
| Fuentes sistema | `/winx/fonts/` | `C:\WinX\Fonts\` |
| Temas / msstyles | `/winx/config/themes/` | `C:\WinX\Config\themes\` |
| Apps OS bundled | `/winx/apps/system/<appid>/` | `C:\WinX\apps\system\` |
| Apps instaladas | `/winx/apps/installed/<appid-ver>/` | `C:\Program Files\<appid>\` |
| Datos globales de apps | `/winx/localstate/<appid>/` | `C:\ProgramData\<appid>\` |
| Servicios WinX | `/winx/services/` | `C:\WinX\services\` |
| Registry machine | `/var/winx/registry/` | `\REGISTRY\MACHINE\` |
| Registry usuario | `/home/<u>/.winx/ntuser.dat` | `\REGISTRY\USER\<SID>` |
| AppData Local | `/home/<u>/.winx/appdata/Local/` | `%LOCALAPPDATA%` |
| AppData Roaming | `/home/<u>/.winx/appdata/Roaming/` | `%APPDATA%` |
| Documentos usuario | `/home/<u>/Documents/` | `C:\Users\<u>\Documents\` |
| Temporales | `/tmp/` | `C:\Temp\` |
| Logs sistema | `/var/winx/logs/` | `C:\WinX\Logs\` |
| Logs Linux | `/var/log/` | (no expuesto en NT) |
| Named Pipes | `/run/winx/pipes/<name>` | `\\.\pipe\<name>` |
| AKI socket | `/run/winx/aki.sock` | `\\.\pipe\winx-aki` |

---

## 13. Roadmap y pasos siguientes

| Componente | Tier | Fase | Descripción |
|---|---|---|---|
| Object Manager path table (static) | 0 | 4 | Tabla hash inicial con todos los mapeos de §7.1 |
| `WinxGetDisplayName()` + caché locale | 2 | 7 | API de nombres localizados para el Explorer |
| winxos-installer FS setup | 1 | 6 | Particionar, formatear btrfs, crear subvolúmenes, poblar `/winx/` |
| winxos-pkg install layout | 1 | 5 | Instalar .wxpkg en `/winx/apps/installed/<appid-ver>/` |
| AppData NT redirect | 1 | 5 | ntdll SHGetFolderPath → `.winx/appdata/` |
| Aislamiento apps (namespaces) | 0/1 | post-v1.0 | Mount namespaces por app |
| Drive L: (Linux root, admin-only) | 2 | post-v1.0 | Acceso avanzado al árbol POSIX |
| NT ACLs en xattr | 0 | 5 | Almacenamiento y consulta ACLs via SRM |
| fs-names.ini + API locale | 2 | 7 | i18n completo de nombres de directorio |
| Snapshot automático pre-update | 1 | 6 | btrfs snapshot antes de cada actualización del sistema |

---

## Referencias

- [ADR-0011](decisions/ADR-0011-filesystem-virtual-namespace.md) — Decisión de arquitectura FS
- [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) — WinX-NT Object Manager (Tier 0)
- [02_Sistema_Base.md](02_Sistema_Base.md) — winxos-init, ntdll, paths NT
- [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) — WinX Explorer (Tier 2)
- [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md) — winxos-pkg, winxos-update
