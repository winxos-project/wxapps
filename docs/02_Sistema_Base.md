# 02 — Tier 1: Sistema Base

> **Tier 1** es el userspace mínimo necesario para que WinX arranque a un shell utilizable. Incluye `ntdll.dll`, las DLLs Win32 base, el subsistema `csrss`, el init propio `winxos-init`, la libc, el shell `cmd` y el gestor de paquetes. Sin este tier el kernel no es usable.

---

## 1. Componentes del Tier 1

| Componente         | Lenguaje   | Base / Fork                          | Función                                  |
| ------------------ | ---------- | ------------------------------------ | ---------------------------------------- |
| `winxos-init`      | Rust       | propio                               | PID 1, equivalente NT-SMSS               |
| `winx-libc`        | C          | fork glibc 2.40                      | C runtime (Wine requiere glibc, no musl) |
| `ntdll.dll`        | C/ASM      | fork Wine + ReactOS                  | Syscall stubs + loader PE                |
| `kernel32.dll`     | C          | fork Wine                            | API Win32 base                           |
| `user32.dll`       | C          | fork Wine                            | UI primitives Win32                      |
| `gdi32.dll`        | C          | fork Wine                            | Graphics device interface                |
| `advapi32.dll`     | C          | fork Wine                            | Registry + servicios + SRM               |
| `ole32.dll`        | C          | fork Wine                            | COM in-proc básico                       |
| `csrss.exe`        | C++        | fork Wine wineserver + ReactOS csrss | Win32 subsystem server                   |
| `lsass.exe`        | C++        | propio                               | Local Security Authority                 |
| `services.exe`     | Rust       | propio                               | Service Control Manager NT               |
| `winx-cmd`         | C++        | fork ReactOS cmd                     | Shell CLI compatible cmd.exe             |
| `winxos-pkg`       | Rust       | propio                               | Package manager `.wxpkg`                 |
| `winxos-update`    | Rust       | propio                               | Update daemon offline-first              |
| `winxos-installer` | Rust + TUI | propio                               | Instalador desde Live ISO                |

---

## 2. Arranque del sistema

### 2.1 Cadena de boot

```
Firmware (UEFI/BIOS)
      │
      ▼
Bootloader (GRUB2 / systemd-boot / U-Boot+EFI)
      │
      ▼
Kernel WinX (Linux 6.18.1 LTS + WinX-NT módulos)
      │
      ▼
initramfs (mkosi-generated)
      │
      ▼
winxos-init  (PID 1, equivalente smss.exe)
      │
      ├──► lsass.exe          (autoridad seguridad)
      ├──► services.exe       (Service Control Manager)
      ├──► csrss.exe          (Win32 subsystem)
      └──► winlogon equiv     (sesión)
              │
              ▼
         winx-shell (Tier 2)
```

### 2.2 winxos-init

PID 1 propio escrito en Rust. **No** se usa systemd como PID 1 (decisión arquitectónica: NT no tiene "units"). systemd queda disponible solo como gestor opcional de servicios Linux clásicos.

Responsabilidades de `winxos-init`:

- Montar `/proc`, `/sys`, `/dev`, `/run`, `/var/winx/registry`.
- Cargar hives de registro NT (`SYSTEM`, `SOFTWARE`).
- Lanzar `lsass.exe`, `services.exe`, `csrss.exe` en este orden.
- Supervisar procesos críticos; reiniciar `services.exe` si cae.
- Modo single-user para recovery.

---

## 3. ntdll y DLLs Win32

### 3.1 ntdll.dll

`ntdll.dll` es el puente exclusivo entre userspace y kernel WinX. Ningún otro componente debe hacer syscalls NT directamente.

```
Wine app ──► kernel32.dll ──► ntdll.dll ──► syscall/svc ──► WinX-NT
```

Estructura del fork:

- Loader PE/COFF: base Wine, con `LdrLoadDll` adaptado a paths WinX (`\SystemRoot\System32`).
- Syscall stubs por arquitectura: tabla generada de `kernel/winx-nt/syscalls.def`.
- Heap: heap NT propio (no `malloc` glibc) para apps Win32.
- TEB/PEB layout idéntico a Windows 10/11 (para apps que parsean estos blocks).

### 3.2 DLLs Win32 base

Fork **estricto** de Wine 11 mantenido en `subsystems/<dll>/upstream/` — ntdll, kernel32, user32, gdi32, advapi32, msvcrt, importados de wine-11.0 @ db11d0fe (ADR-0042; ~~Wine 9.x~~ obsoleto). Cambios respecto a Wine upstream:

- Eliminadas llamadas a Wine server: todo va via `ntdll.dll` → WinX-NT.
- Telemetría WineHQ deshabilitada (no existía, pero auditado).
- Paths Linux-style (`/etc/winx/...`) sustituidos por paths NT (`\??\C:\...`).

**Política de upstream**: parches portables se envían a Wine; parches WinX-specific se mantienen en el fork.

### 3.3 csrss.exe

Servidor del subsistema Win32. Atiende llamadas LPC desde apps Win32 para:

- Creación de procesos Win32 (extiende a `NtCreateProcess`).
- Gestión de consolas (Win32 console API).
- Mensajería ventanas (con `user32`).
- Notificaciones de shutdown.

Base: fusión de Wine `wineserver` + ReactOS `csrss/csrsrv/`.

---

## 4. winx-libc

Fork de **glibc 2.40** (no musl). Justificación:

- Wine y muchas apps Win32 dependen de comportamiento glibc-specific.
- musl no implementa NSS completo, lo que rompe lookups de usuarios SID↔UID.
- glibc tiene mejor soporte aarch64 + Apple Silicon vía Asahi.

Cambios WinX en glibc:

- Deshabilitada la integración con `nscd` (no usado).
- Compilada `--enable-stack-protector=strong --disable-werror`.
- Path layout adaptado a `/usr/winx/`.

---

## 5. Package Manager — winxos-pkg

Gestor de paquetes propio escrito en Rust. **Offline-first**: nunca contacta repos externos sin acción explícita del usuario.

### 5.1 Formato `.wxpkg`

```
ejemplo-1.2.3-x86_64.wxpkg
├── manifest.toml      # metadatos + dependencias + scripts
├── content.tar.zst    # archivos (instalados en /usr/winx/pkg/<name>/)
└── signature.minisig  # firma minisign del maintainer
```

Ejemplo `manifest.toml`:

```toml
name = "libreoffice"
version = "24.8.2"
arch = "x86_64"           # x86_64 | aarch64 | noarch
license = "MPL-2.0"
depends = ["winx-base >= 1.0", "gtk4 >= 4.14"]
provides = ["document-suite"]
mcp-tools = ["docs.write_document"]   # opcional, integración AKI

[install]
post = "scripts/post-install.sh"
```

### 5.2 Repositorios

- Repo oficial WinX: **WinX Store Server** en `https://store.winxos.eu` (backend descrito en [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)).
- Endpoint configurable en `/etc/winx/store.conf` para mirrors o instancias privadas.
- Repos terceros añadibles vía `winxos-pkg repo add <url> <key.pub>`.
- Verificación obligatoria de firma minisign por paquete y por `index.json` del canal.

### 5.3 Operaciones

```
winxos-pkg install <name>
winxos-pkg remove <name>
winxos-pkg search <query>
winxos-pkg update [--offline]
winxos-pkg list
winxos-pkg info <name>
winxos-pkg verify <file.wxpkg>
```

---

## 6. winx-cmd

Shell CLI compatible con `cmd.exe` (NT) + extensiones modernas. Base: ReactOS `base/shell/cmd/`.

Características:

- Sintaxis completa cmd.exe (batch, `for /f`, variables `%~dp0`).
- Tab completion mejorado.
- Editing de línea avanzado (estilo PSReadLine).
- Pipes nativos NT (`NtCreatePipe`).
- Integración JarWinX Shell opcional: `cmd /?ai "haz X"` invoca el asistente Tier 3.

**No** se incluye PowerShell en Tier 1. PowerShell Core puede instalarse como addon Tier 4.

---

## 7. Installer

`winxos-installer` se ejecuta desde Live ISO. Dos modos:

| Modo | Tecnología                                                                  |
| ---- | --------------------------------------------------------------------------- |
| TUI  | ratatui (Rust) — funciona sin GUI                                           |
| GUI  | React+MUI sobre winx-jr — invocado cuando el Tier 2 está disponible en Live |

Pasos:

1. Selección de idioma + teclado.
2. Particionado (asistido o manual).
3. Selección de tier opcional a instalar (Desktop sí/no, Servicios IA sí/no).
4. Creación de usuario + contraseña (sin cuenta cloud).
5. Configuración inicial firewall (deny-all por defecto).
6. Instalación + GRUB.
7. Reboot.

Soporta instalación dual-boot con Windows existente (preserva ESP, añade entry GRUB).

---

## 8. Filesystem layout

```
/                          # raíz Linux clásica (ext4 o btrfs)
├── boot/                  # kernel + initramfs + GRUB
├── etc/winx/              # configuración WinX (no etc/ tradicional)
├── usr/winx/              # binarios + libs WinX
│   ├── bin/               # cmd, winxos-pkg, ...
│   ├── lib/               # winx-libc, libs
│   ├── system32/          # DLLs Win32 (kernel32, user32, ntdll, ...)
│   └── pkg/<name>/        # paquetes .wxpkg instalados
├── var/winx/
│   ├── registry/          # hives NT
│   ├── log/               # syslog WinX + audit AKI
│   └── pkg/               # cache .wxpkg
├── run/winx/              # sockets + state
└── home/<user>/           # perfiles usuario
    └── .winx/             # equivalente AppData
```

Path mapping NT ↔ POSIX:
| NT | POSIX |
|---|---|
| `\SystemRoot\System32\` | `/usr/winx/system32/` |
| `\??\C:\` | `/` |
| `\??\C:\Users\<u>\` | `/home/<u>/` |
| `\??\C:\ProgramData\` | `/var/winx/programdata/` |

---

## 9. Servicios mínimos del SCM

`services.exe` (Service Control Manager) arranca estos servicios de Tier 1 obligatorios:

| Servicio       | Función                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| `EventLog`     | Registro de eventos NT-style                                                                                |
| `RpcSs`        | RPC endpoint mapper                                                                                         |
| `Schedule`     | Tareas programadas (cron equivalente)                                                                       |
| `WinXFirewall` | nftables backend (Tier 1 incluye motor; GUI es Tier 3)                                                      |
| `Themes`       | UxTheme (si Tier 2 instalado)                                                                               |
| `Audiosrv`     | PipeWire bridge                                                                                             |
| `WinXUpdate`   | Daemon de actualizaciones offline-first (cliente de [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)) |

Servicios Tier 3 (JarWinX Shell, Speech, JS Runtime, JarWinX Meet) **no** arrancan en Tier 1; se activan solo si están instalados.

---

## 10. Métricas de éxito Tier 1

| Métrica                           | v0.1          | v0.5     | v1.0                            |
| --------------------------------- | ------------- | -------- | ------------------------------- |
| Boot a `winx-cmd` (SSD NVMe)      | <30 s         | <12 s    | <6 s                            |
| RAM idle Tier 1 completo          | <200 MB       | <150 MB  | <120 MB                         |
| Apps Win32 sencillas funcionales  | notepad, calc | +50 apps | LibreOffice, 7-Zip, Firefox ESR |
| Paquetes `.wxpkg` en repo oficial | 10            | 100      | 500                             |
| Cobertura ntdll syscalls          | 30%           | 60%      | 100% (450 syscalls)             |

---

**Siguientes tiers**: [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) — GUI esencial (Tier 2) + Servicios IA, Speech, JS Runtime (Tier 3).
