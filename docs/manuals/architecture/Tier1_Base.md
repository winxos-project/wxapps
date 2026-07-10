# Tier 1 — Sistema Base

> **Referencia completa**: [docs/02_Sistema_Base.md](../../02_Sistema_Base.md)
> **ADRs**: [ADR-0021](../../decisions/ADR-0021-libc-glibc-vs-musl.md) · [ADR-0019](../../decisions/ADR-0019-ntdll-fork-strategy.md) · [ADR-0020](../../decisions/ADR-0020-win32-dlls-fork-strategy.md)
> **Código fuente**: `subsystems/`

El Tier 1 es el **userspace mínimo** que convierte un kernel en un sistema utilizable. No requiere GUI. Con Tier 0 + Tier 1 se puede operar en modo servidor, TTY o instalador.

---

## 1. Cadena de arranque del userspace

```
Firmware (UEFI/BIOS/U-Boot)
         │
         ▼
Bootloader (GRUB2 / systemd-boot)
         │
         ▼
Kernel WinX (Linux 6.18.1 LTS + módulos WinX-NT)
         │
         ▼
initramfs  (mkosi; monta raíz, carga drivers esenciales)
         │
         ▼
winxos-init  ──── PID 1 ────────────────────────────────────┐
         │                                                  │
         ├──► Monta /proc, /sys, /dev, /run               │
         ├──► Carga hives NT (SYSTEM, SOFTWARE)            │
         ├──► Lanza lsass.exe    (SRM + autenticación)     │
         ├──► Lanza services.exe (SCM)                     │
         ├──► Lanza csrss.exe    (Win32 subsystem)         │
         └──► Sesión de login (TTY o → Tier 2)             │
                                                           │
         winxos-init supervisa y reinicia procesos críticos ◄┘
```

---

## 2. Componentes

### winxos-init (PID 1)

Escrito en **Rust**. No usa systemd como PID 1.

- Montaje del sistema de archivos virtual.
- Carga de hives de registro desde `/var/winx/registry/`.
- Secuenciación: `lsass` → `services` → `csrss`.
- Supervisión y reinicio de servicios críticos.
- Modo recovery (single-user).

### lsass.exe (Local Security Authority)

Implementación propia. Gestiona autenticación local, emisión de tokens NT, SAM y política LSA.

### services.exe (Service Control Manager)

Escrito en **Rust**. Equivalente al SCM de NT:
- Ciclo de vida de servicios Win32.
- Tipos: `WIN32_OWN_PROCESS`, `WIN32_SHARE_PROCESS`, `KERNEL_DRIVER`.
- Dependencias y orden de arranque.
- API: `StartService`, `StopService`, `QueryServiceStatus`.

### csrss.exe (Client/Server Runtime Subsystem)

Fusión de Wine `wineserver` + ReactOS `csrss/csrsrv/`. Atiende llamadas LPC:
- Creación de procesos Win32.
- Gestión de consolas (Win32 Console API).
- Mensajería de ventanas (con `user32`).
- Notificaciones de shutdown.

### winx-libc (glibc 2.40 fork)

Fork de **glibc 2.40** — musl descartado por compatibilidad Wine y NSS completo (ADR-0019). Cambios WinX:
- Deshabilitada integración `nscd`.
- Path layout adaptado a `/usr/winx/`.
- Compilada `--enable-stack-protector=strong`.

### ntdll.dll + DLLs Win32

`ntdll.dll` es el único puente entre userspace y el kernel. Ninguna otra DLL hace syscalls NT directamente.

```
App Win32 → kernel32.dll → ntdll.dll → syscall/svc → WinX-NT (kernel)
```

| DLL | Base | Función |
| --- | --- | --- |
| `ntdll.dll` | Wine + ReactOS (ADR-0020) | Syscall stubs + PE loader |
| `kernel32.dll` | Wine 11 (ADR-0021) | API Win32 base |
| `user32.dll` | Wine 11 | UI primitives |
| `gdi32.dll` | Wine 11 | Graphics Device Interface |
| `advapi32.dll` | Wine 11 | Registry + SCM + SRM API |
| `ole32.dll` | Wine 11 | COM in-process básico |
| `uxtheme.dll` | ReactOS | Motor de temas `.msstyles` |

### winxos-pkg

Gestor de paquetes offline-first en **Rust**. Formato `.wxpkg`:

```
nombre-version-arch.wxpkg
├── manifest.toml       metadatos + dependencias + scripts
├── content.tar.zst     archivos del paquete
└── signature.minisig   firma minisign Ed25519 del maintainer
```

Verifica firmas en cada instalación. Offline-first: sin contacto de red sin acción del usuario.

### winx-cmd

Shell CLI compatible con `cmd.exe` (NT). Base: ReactOS `base/shell/cmd/`. Con tab completion y editing avanzado. PowerShell es Tier 4 (addon).

---

## 3. Estado v1.0

| Componente | Estado | Qué falta |
| --- | --- | --- |
| `winxos-init` | 🟡 Arquitectura definida | Implementación Rust completa |
| `lsass.exe` | 🟡 Arquitectura definida | SAM, LSA Policy, autenticación |
| `services.exe` | 🟡 Arquitectura definida | SCM completo, dependencias |
| `csrss.exe` | 🟡 Arquitectura definida | LPC, consolas, shutdown |
| `winx-libc` | ❌ No iniciado | Fork glibc 2.40, parches WinX |
| `ntdll.dll` | ❌ No iniciado | Fork Wine, stubs a WinX-NT |
| `kernel32` + DLLs | ❌ No iniciado | Fork Wine 11 |
| `winxos-pkg` | 🟡 Formato definido | Implementación Rust |
| `winx-cmd` | ❌ No iniciado | Fork ReactOS cmd |
| `winxos-update` | 🟡 Arquitectura definida | Daemon offline-first |
| `winxos-installer` | 🟡 Arquitectura definida | TUI ratatui + modo GUI web (React+MUI sobre winx-jr) |
