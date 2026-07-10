# Spec — Tier 1: Sistema base WinX

> **Estado**: borrador v0.1
> **Tier**: 1
> **Owner**: maintainers Tier 1
> **Cobertura**: 15 componentes (`winxos-init`, `winx-libc`, `ntdll.dll`, `kernel32.dll`, `user32.dll`, `gdi32.dll`, `advapi32.dll`, `ole32.dll`, `csrss.exe`, `lsass.exe`, `services.exe`, `winx-cmd`, `winxos-pkg`, `winxos-update`, `winxos-installer`)
> **Documento arquitectónico de referencia**: [../02_Sistema_Base.md](../02_Sistema_Base.md) — esta spec **no lo sustituye**; lo extiende a nivel de componente con interfaces, ABI, dependencias build-time, privacidad y métricas auditables.

---

## 0. Cómo leer este documento

- Cada sección §N corresponde a un componente individual.
- Todos siguen la **plantilla canónica de spec** definida en [README.md](README.md) §2 (Identidad, Responsabilidades, Interfaces, Dependencias, Configuración, Privacidad, Empaquetado, Tests, Métricas, Gaps, Referencias).
- Las dependencias `Build-Depends-Stage` referencian los stages del devkit en [winx-devkit.md](winx-devkit.md) §3.
- ABI commitment: **estable** (`winxos-pkg`, `ntdll.dll`, `winx-libc` ABI pública) implica que romper esa interfaz requiere ADR + bump major.

---

## 1. `winxos-init` (PID 1)

### 1.1 Identidad

- Nombre: `winxos-init` (kebab) · `WinXInit` (Pascal, UI) · `winx_init` (código).
- Lenguaje: Rust (edición 2021, MSRV 1.79).
- Base: propio (no fork).
- Licencia: MIT.
- Posición: PID 1, equivalente conceptual de NT `smss.exe`. **No** sistema systemd como PID 1.

### 1.2 Responsabilidades

- **Sí**: montar pseudo-fs (`/proc`, `/sys`, `/dev`, `/run`, `/var/winx/registry`), cargar hives NT (`SYSTEM`, `SOFTWARE`), lanzar `lsass.exe` → `services.exe` → `csrss.exe` en orden, supervisar y reiniciar `services.exe` si cae, modo single-user para recovery, reaping de zombies, gestión de señales SIGCHLD/SIGTERM/SIGINT.
- **No**: gestión de servicios de usuario (lo hace `services.exe`), red, GUI, mount de filesystems de datos (los monta `services.exe` vía servicio `Mounter`).

### 1.3 Interfaces públicas

| Interfaz | Tipo | ABI |
|---|---|---|
| `/run/winx/init.sock` (UNIX socket) | IPC con `services.exe` (reload, shutdown) | estable v1 |
| `/sys/kernel/winx/aki_module` (read) | Validar kernel WinX antes de continuar boot (ver [../../kernel/README.md](../../kernel/README.md) §"Identidad WinX vs Linux") | dependiente de patch 0004 |
| `/etc/winx/init.toml` | Config inicial (orden de servicios, paths hives) | estable v1 |
| Signal handlers POSIX | SIGTERM = shutdown ordenado; SIGUSR1 = reload init.toml | estable v1 |
| CLI `winxos-init --recovery` | Arranca en single-user | estable v1 |

### 1.4 Dependencias

- Runtime: `winx-libc`, kernel WinX con `CONFIG_WINX_SYSFS_IDENTITY=y`, AKI cargable como módulo.
- Build: `winx-devkit-userspace` (Stage 1); cargo + winx-rust con triplet `*-winx-linux-gnu`.
- Conflicts: `systemd-sysv`, `openrc`, `runit` (cualquier alternativa de PID 1).

### 1.5 Configuración

- `/etc/winx/init.toml`: orden de servicios, timeouts, paths de hives.
- Env vars: `WINX_INIT_RECOVERY=1`, `WINX_INIT_LOG_LEVEL=info|debug|trace`.

### 1.6 Privacidad y seguridad

- **Telemetría**: cero. Sin endpoints de red.
- **Red saliente**: ninguna.
- **Capacidades Linux**: `CAP_SYS_ADMIN` (mount), `CAP_KILL`, `CAP_SETUID/SETGID`.
- **Modelo de amenazas**: compromiso de PID 1 = total. Mitigaciones: binario PIE, stack-protector, fortify, **sin dlopen dinámico** (todas las dependencias linkadas estáticamente o son libc).

### 1.7 Empaquetado y build

- Formato: parte del rootfs base (NO `.wxpkg`; vive en `/sbin/winxos-init`).
- Reproducible: sí (gate ADR-0007).
- Firma: parte del bundle `winx-tier1-<ver>-<arch>.tar.zst` firmado con `release.key`.
- Multi-arch: x86_64 + aarch64 obligatorio.

### 1.8 Tests

- Unitarios: cargo test (parsing init.toml, reaping, signal handling).
- Integración QEMU: boot full → `winxos-init` lanza `lsass`/`services`/`csrss` en orden esperado.
- Smoke: kill -9 services.exe → reiniciado en <500 ms.
- Recovery: `winxos-init --recovery` deja shell `winx-cmd` accesible.

### 1.9 Métricas de éxito

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Tiempo desde initramfs → `lsass` lanzado | <2 s | <1 s | <500 ms |
| RAM resident `winxos-init` | <8 MB | <5 MB | <3 MB |
| Reinicio de `services.exe` tras crash | <2 s | <1 s | <500 ms |

### 1.10 Gaps

- Hot-reload de init.toml sin reboot: v0.5.
- Plantilla de hooks pre/post boot: v1.0.

### 1.11 Referencias

- [../02_Sistema_Base.md](../02_Sistema_Base.md) §2 (cadena de boot).
- [../../kernel/README.md](../../kernel/README.md) §"Identidad WinX vs Linux".

---

## 2. `winx-libc`

### 2.1 Identidad

- Nombre: `winx-libc` · binario `libc.so.6` instalado en `/usr/winx/lib/`.
- Lenguaje: C.
- Base: fork de **glibc 2.39** (no musl). Justificación en [../02_Sistema_Base.md](../02_Sistema_Base.md) §4.
- Licencia: LGPL-2.1+ (heredada de glibc).
- ABI: **estable** (glibc soname + WinX symver `WINX_1.0`).

### 2.2 Responsabilidades

- C runtime POSIX completo, NSS, locale, dynamic loader (`ld-linux-*.so.2`).
- Symbols extra `WINX_1.0` para integración NT (path mapping helpers `winx_nt_to_posix()`, `winx_posix_to_nt()`).

### 2.3 Interfaces públicas

- glibc upstream ABI completa (sin cambios incompatibles).
- Extras `WINX_1.0` documentados en `winx-libc/include/winx-ext.h`.

### 2.4 Dependencias

- Runtime: kernel WinX (syscalls Linux UAPI).
- Build: `winx-devkit-userspace`, headers kernel WinX 6.18.1, gcc 13, perl, python3, bison.
- Conflicts: `musl`, `bionic`.

### 2.5 Configuración

- `/etc/nsswitch.conf`, `/etc/locale.conf` (estándar glibc).
- `nscd` deshabilitado de fábrica.

### 2.6 Privacidad y seguridad

- Stack protector strong, `--enable-bind-now`, `--enable-stack-protector=strong`.
- Sin red saliente.
- CVE tracking obligatorio (mensual; ver SECURITY.md).

### 2.7 Empaquetado y build

- Parte del rootfs base. También expuesto como `winx-glibc-dev` (Tier 4 — headers + static libs para devkit, ver [winx-devkit.md](winx-devkit.md) §3.2).
- Reproducible: sí.
- Multi-arch: x86_64 + aarch64.

### 2.8 Tests

- glibc testsuite upstream (debe pasar 100% módulos esenciales).
- WinX-specific: tests de `winx_nt_to_posix()` round-trip.

### 2.9 Métricas

| Métrica | v1.0 |
|---|---|
| Tamaño `libc.so.6` x86_64 | <2.5 MB |
| Cobertura testsuite glibc módulos esenciales | 100% |

### 2.10 Gaps

- Bump a glibc 2.40 evaluado en v0.5.

### 2.11 Referencias

- [../06_Fuentes_OSS.md](../06_Fuentes_OSS.md) (entrada glibc).

---

## 3. `ntdll.dll`

### 3.1 Identidad

- Nombre: `ntdll.dll` (binario PE32+, instalado en `/usr/winx/system32/`).
- Lenguaje: C + ASM (mínimo necesario).
- Base: fork **Wine 11** `dlls/ntdll/` + **ReactOS** `sdk/lib/rtl/`.
- Licencia: LGPL-2.1+ (Wine) / GPL-2.0 (ReactOS) — dual.
- ABI: **estable** desde v1.0; congelada con `kernel/winx-nt/syscalls.def`.

### 3.2 Responsabilidades

- Único puente userspace ↔ kernel WinX-NT. Ningún otro binario hace syscalls NT directamente.
- Loader PE/COFF (`LdrLoadDll`, `LdrGetProcedureAddress`).
- Heap NT (`RtlAllocateHeap`).
- TEB/PEB compatibles Windows 10/11.
- Stubs de syscall por arquitectura (tabla generada de `syscalls.def`).

### 3.3 Interfaces públicas

| Interfaz | ABI |
|---|---|
| `Nt*` syscalls (NTAPI) | **estable** v1 (450 syscalls a v1.0) |
| `Rtl*` runtime library | **estable** v1 |
| `Ldr*` loader | **estable** v1 |
| TEB/PEB layout | **estable** binary-compatible Windows 10/11 |

### 3.4 Dependencias

- Runtime: kernel WinX con tabla syscalls compatible (`syscalls.def` matching).
- Build: `winx-devkit-userspace` + `winx-nt-sdk` (headers).
- Conflicts: cualquier `ntdll.dll` no firmado por WinX.

### 3.5 Configuración

- `\Registry\Machine\System\CurrentControlSet\Control\Session Manager` (loader paths).
- No config en `/etc/`.

### 3.6 Privacidad y seguridad

- ASLR obligatorio, DEP, CFG (Control Flow Guard) cuando arch lo permita.
- Sin red. Sin telemetría.
- Auditoría de cada syscall añadida (PR review obligatorio).

### 3.7 Empaquetado y build

- Parte del rootfs base (`/usr/winx/system32/ntdll.dll`).
- Reproducible: sí, gate crítico.
- Multi-arch: x86_64 PE + aarch64 PE.
- Tabla de syscalls regenerada de `kernel/winx-nt/syscalls.def` en build (no checked-in).

### 3.8 Tests

- Wine conformance tests (`dlls/ntdll/tests/`).
- WinX-specific: round-trip syscall (`NtCreateFile` → kernel → SUCCESS).
- Fuzz: `NtDeviceIoControlFile` con AFL++ semanal.

### 3.9 Métricas

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Syscalls implementadas | 135 (30%) | 270 (60%) | 450 (100%) |
| Wine tests ntdll passing | 70% | 90% | 100% |
| Tamaño `ntdll.dll` x86_64 | <1.5 MB | <1.4 MB | <1.3 MB |

### 3.10 Gaps

- §8.3: `syscalls.def` **bloqueado** para agentes automáticos; cualquier syscall nueva requiere PR humano.
- TEB extension fields (Windows 11 24H2) evaluar v1.x.

### 3.11 Referencias

- [../../kernel/winx-nt/syscalls.def](../../kernel/winx-nt/syscalls.def).
- [../01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) §3 (subsistema NT).

---

## 4. DLLs Win32 base — `kernel32`, `user32`, `gdi32`, `advapi32`, `ole32`

> Agrupadas porque comparten origen (fork Wine 11) y reglas idénticas de empaquetado/firma/test.

### 4.1 Identidad

| DLL | Función |
|---|---|
| `kernel32.dll` | API Win32 base (procesos, archivos, memoria — wraps de NTAPI) |
| `user32.dll` | UI primitives (ventanas, mensajes) |
| `gdi32.dll` | Graphics device interface |
| `advapi32.dll` | Registry + servicios + SRM |
| `ole32.dll` | COM in-proc básico |

- Lenguaje: C.
- Base: **fork Wine 11** en `subsystems/<dll>/upstream/` (6 DLLs importadas de wine-11.0 @ db11d0fe, 2026-06-02; ver UPSTREAM.txt en cada una).
- Licencia: LGPL-2.1+ (heredada de Wine).
- ABI: **estable** Win32 (compatibilidad binaria con Windows 10/11 para apps soportadas).

### 4.2 Responsabilidades comunes

- Implementar la superficie Win32 documentada por Microsoft, traduciendo a NTAPI vía `ntdll.dll`.
- **No** hacer syscalls Linux directas.

### 4.3 Interfaces

- API Win32 documentada por MSDN (ABI estable).
- Cambios respecto a Wine: eliminadas llamadas a `wineserver` (ahora vía `csrss` LPC); eliminadas referencias a paths Linux-style en datos persistentes.

### 4.4 Dependencias

- Runtime: `ntdll.dll`, `csrss.exe`, `winx-libc`.
- Build: `winx-devkit-userspace` + `winx-nt-sdk` + headers Wine.

### 4.5 Configuración

- Registry (`HKLM\Software\WinX\Win32\*`).

### 4.6 Privacidad y seguridad

- Auditoría tcpdump: cero egress de las DLLs en suite de tests.
- Wine telemetry: deshabilitada (no existe en upstream pero validado).

### 4.7 Empaquetado y build

- Parte del rootfs base.
- Reproducible: sí.
- Multi-arch: x86_64 PE + aarch64 PE.

### 4.8 Tests

- Wine conformance tests por DLL (`dlls/*/tests/`).
- Test matrix de apps Win32 representativas: notepad, calc, regedit, 7-Zip, Notepad++, Firefox ESR, LibreOffice (cobertura crece por versión).

### 4.9 Métricas

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Apps Win32 funcionales | notepad+calc | +50 | LibreOffice / 7-Zip / Firefox ESR / Notepad++ |
| Wine tests passing por DLL | 70% | 85% | 95% |

### 4.10 Gaps

- DirectX, Direct3D, DirectSound → Tier 4 (no Tier 1; addons).
- Política upstream-sync: rebase trimestral de Wine, ver [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md).

### 4.11 Referencias

- [../02_Sistema_Base.md](../02_Sistema_Base.md) §3.

---

## 5. `csrss.exe`

### 5.1 Identidad

- Lenguaje: C++.
- Base: fusión **Wine `wineserver`** + **ReactOS `csrss/csrsrv/`**.
- Licencia: LGPL-2.1+ / GPL-2.0 (dual).
- ABI: LPC interno; **inestable** entre versiones major.

### 5.2 Responsabilidades

- Servidor del subsistema Win32.
- Creación de procesos Win32 (extiende `NtCreateProcess`).
- Gestión consolas (Win32 console API).
- Mensajería de ventanas (con `user32.dll`).
- Notificaciones de shutdown.

### 5.3 Interfaces

- LPC ports (`\BaseNamedObjects\CSRSS_PORT`).
- API privada exportada solo a `kernel32.dll`/`user32.dll`.

### 5.4 Dependencias

- Runtime: `ntdll.dll`, `winx-libc`.
- Build: `winx-devkit-userspace`.

### 5.5 Privacidad y seguridad

- Corre con SID `S-1-5-18` (LocalSystem).
- Sin red.
- Logging vía EventLog.

### 5.6 Tests

- ReactOS csrss test suite portado.
- Smoke: crear/terminar 1000 procesos Win32, sin leaks de handles.

### 5.7 Métricas

| Métrica | v1.0 |
|---|---|
| RAM resident | <30 MB |
| Latencia creación proceso Win32 | <5 ms (host SSD NVMe) |

---

## 6. `lsass.exe`

### 6.1 Identidad

- Lenguaje: C++.
- Base: propio.
- Licencia: MIT.
- ABI: privado.

### 6.2 Responsabilidades

- Local Security Authority NT.
- Autenticación de usuario local (no Active Directory en v1).
- Gestión SAM database (cuentas locales).
- Token de seguridad inicial post-login.
- Audit Subsystem (`SeAuditTrail`).

### 6.3 Interfaces

- LPC port `\LsaAuthenticationPort`.
- SAM hive: `\Registry\Machine\SAM`.

### 6.4 Dependencias

- Runtime: `ntdll.dll`, `winx-libc`, kernel WinX-NT SRM.
- Build: `winx-devkit-userspace`.

### 6.5 Privacidad y seguridad

- **Crítico**: maneja hashes de contraseñas. Memoria mlock'd para evitar swap.
- Sin red en v1 (sin AD/Kerberos).
- ASLR + DEP + CFG.
- Audit log obligatorio de cada autenticación (éxito y fallo).

### 6.6 Tests

- Login local correcto/incorrecto.
- SAM corruption recovery.
- Token integrity tests.

### 6.7 Gaps

- Kerberos / AD client → fuera de scope v1.0 (evaluar v2.0).
- 2FA (TOTP local) → v1.x.

---

## 7. `services.exe`

### 7.1 Identidad

- Lenguaje: Rust.
- Base: propio (no port de Windows SCM).
- Licencia: MIT.
- ABI: estable v1.

### 7.2 Responsabilidades

- Service Control Manager NT.
- Arranque/parada/restart de servicios (Tier 1 obligatorios + Tier 3 opcionales si instalados).
- Dependencias entre servicios.
- Monitorización y auto-restart con backoff.
- Mount de filesystems de datos no críticos.

### 7.3 Interfaces

- LPC port `\RPC Control\ntsvcs`.
- CLI: `winx-sc start|stop|restart|status <service>`.
- Manifests servicio: `/etc/winx/services.d/*.toml`.

### 7.4 Servicios Tier 1 obligatorios

(De [../02_Sistema_Base.md](../02_Sistema_Base.md) §9.)

| Servicio | Función |
|---|---|
| `EventLog` | Registro eventos NT-style |
| `RpcSs` | RPC endpoint mapper |
| `Schedule` | Tareas programadas |
| `WinXFirewall` | nftables backend (GUI Tier 3) |
| `Themes` | UxTheme si Tier 2 instalado |
| `Audiosrv` | PipeWire bridge |
| `WinXUpdate` | Cliente update offline-first (ver §13) |
| `Mounter` | Mount filesystems de datos |

### 7.5 Dependencias

- Runtime: `winxos-init`, `ntdll.dll`, `winx-libc`.
- Build: `winx-devkit-userspace`.

### 7.6 Privacidad y seguridad

- Servicios no pueden añadir red saliente sin permiso explícito en manifest + revisión PR.
- Capabilities granulares por servicio (no `CAP_SYS_ADMIN` por defecto).

### 7.7 Tests

- Start/stop/restart de cada servicio Tier 1.
- Cascadas de dependencias (matar `EventLog` → `WinXFirewall` no debe caer).
- Backoff exponencial validado.

### 7.8 Métricas

| Métrica | v1.0 |
|---|---|
| RAM resident `services.exe` | <20 MB |
| Tiempo arrancar 8 servicios Tier 1 | <2 s |

---

## 8. `winx-cmd`

### 8.1 Identidad

- Lenguaje: C++.
- Base: fork **ReactOS `base/shell/cmd/`**.
- Licencia: GPL-2.0+ (heredada).
- ABI: CLI estable v1; sintaxis batch compatible cmd.exe.

### 8.2 Responsabilidades

- Shell CLI compatible cmd.exe + extensiones modernas (tab completion mejorado, line editing tipo PSReadLine, pipes nativos NT vía `NtCreatePipe`).
- Hook opcional `cmd /?ai "..."` → invoca JarWinX Shell (Tier 3) si está instalado; sin él, mensaje de "feature unavailable".

### 8.3 Interfaces

- CLI batch cmd.exe-compatible.
- Variables `%PATH%`, `%~dp0`, `%ERRORLEVEL%`, etc.
- Pipes NT.

### 8.4 Dependencias

- Runtime: `kernel32.dll`, `user32.dll`, `winx-libc`.
- Build: `winx-devkit-userspace`.
- **No** depende de Tier 2/3.

### 8.5 Privacidad

- Sin red.
- Sin telemetría.

### 8.6 Tests

- Batch script suite (cmd.exe compatibility tests).
- Tab completion smoke.

### 8.7 Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo startup | <50 ms |
| Batch compatibility cmd.exe | >95% scripts típicos |

### 8.8 Gaps

- PowerShell NO entra en Tier 1 (puede instalarse como addon Tier 4, opcional).

---

## 9. `winxos-pkg`

### 9.1 Identidad

- Lenguaje: Rust.
- Base: propio.
- Licencia: MIT.
- ABI: **estable v1** (CLI + formato `.wxpkg`).

### 9.2 Responsabilidades

- Instalar, actualizar, remover, verificar paquetes `.wxpkg`.
- Resolver dependencias (`Depends:`, `Build-Depends:`, `Conflicts:`, `Replaces:`).
- Verificación minisign obligatoria (`release.key` para repos oficiales; keys de terceros añadibles).
- **Offline-first**: nunca contacta repos externos sin acción explícita.
- Soporte de transacciones atómicas (rollback si falla post-install).
- Lectura de identidad WinX vía `/sys/kernel/winx/version` para gates de compatibilidad de paquete (gap H5 / patch 0004).

### 9.3 Interfaces públicas

| Interfaz | ABI |
|---|---|
| CLI `winxos-pkg install\|remove\|search\|update\|list\|info\|verify\|repo add\|repo remove` | **estable v1** |
| Formato `.wxpkg` (manifest.toml + content.tar.zst + signature.minisig) | **estable v1** (gap D1 en spec devkit) |
| `/etc/winx/store.conf` | endpoint Store + claves repos | estable v1 |
| `/var/winx/pkg/db` | base de paquetes instalados (SQLite) | privado |
| HTTP cliente contra Store Server (OpenAPI 3.1) | estable v1 (contrato congelado, ver doc 07) |

### 9.4 Dependencias

- Runtime: `winx-libc`, `ntdll.dll` (para paths NT), red opcional (instalación local desde `.wxpkg` no necesita red).
- Build: `winx-devkit-userspace` + crates `serde`, `reqwest`, `minisign`, `rusqlite`, `zstd`, `tar`.
- Conflicts: cualquier package manager Linux (`apt`, `dnf`, `pacman`) instalado en paralelo gestionando `/usr/winx/`.

### 9.5 Configuración

- `/etc/winx/store.conf` (endpoint + claves públicas).
- `/etc/winx/pkg/repos.d/*.toml` (repos terceros).

### 9.6 Privacidad y seguridad

- **Cero telemetría**.
- HTTPS solo a endpoints configurados explícitamente; sin DNS resolvers hardcoded.
- Verificación de firma **antes** de descomprimir (defensa in-depth contra zip-slip / path traversal).
- Sandboxing de hooks post-install vía `bwrap` cuando esté disponible.
- Auditoría tcpdump: cero egress salvo a `store.winxos.eu` (o mirror configurado).

### 9.7 Empaquetado y build

- Parte del rootfs base. Binario `/usr/winx/bin/winxos-pkg`.
- Reproducible: sí.
- Multi-arch: x86_64 + aarch64.

### 9.8 Tests

- Install/remove/upgrade de paquete real.
- Dependency resolution (grafos complejos, ciclos detectados).
- Firma inválida → rechazo.
- Hash mismatch → rechazo.
- Offline mode: install desde `.wxpkg` local sin red.
- Compat gate: paquete con `Requires-WinX: >= 1.0` falla en kernel 0.5.

### 9.9 Métricas

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Paquetes en repo oficial | 10 | 100 | 500 |
| Tiempo install de paquete medio (10 MB) | <5 s | <3 s | <2 s |
| Tiempo resolución dependencias (1000 paquetes instalados) | <500 ms | <300 ms | <200 ms |

### 9.10 Gaps

- D1 spec `.wxpkg` formal (cierra desde [winx-devkit.md](winx-devkit.md) §9).
- F8 soporte `Build-Depends:` y `Build-Depends-Stage:` para self-hosting.
- Delta updates (`.wxpkg.delta`) → v1.x.

### 9.11 Referencias

- [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md) (cliente del Store Server).
- [winx-devkit.md](winx-devkit.md) §5 (campos requeridos por devkit).

---

## 10. `winxos-update`

### 10.1 Identidad

- Lenguaje: Rust.
- Base: propio.
- Licencia: MIT.
- ABI: estable v1.

### 10.2 Responsabilidades

- Daemon offline-first que verifica disponibilidad de actualizaciones de Tier 0/1 (kernel + sistema base) consultando el **System Update Server** (`update.winxos.eu`, doc 07).
- Descarga + verificación minisign de updates.
- Aplicación atómica (A/B partitioning o snapshot btrfs).
- Rollback ante fallo de boot tras update.
- **No** maneja paquetes de aplicaciones (eso es `winxos-pkg`).

### 10.3 Interfaces

- Servicio systemd-style gestionado por `services.exe` (servicio `WinXUpdate`).
- CLI: `winxos-update check|download|apply|rollback`.
- `/etc/winx/update.conf` (endpoint + cadencia chequeo + canal stable/beta).

### 10.4 Dependencias

- Runtime: `winx-libc`, red opcional, partición A/B o btrfs.
- Build: `winx-devkit-userspace` + crates similar a `winxos-pkg`.

### 10.5 Privacidad

- **Cero telemetría**.
- Solicitudes anónimas (sin HWID, sin UUID hardware).
- Solo hace requests al endpoint configurado.
- Modo manual: `winxos-update --no-auto-check` deshabilita chequeo periódico.

### 10.6 Tests

- Update aplicado con éxito → reboot OK.
- Update aplicado con kernel roto → auto-rollback en <60 s.
- Firma inválida → rechazo.
- Endpoint down → fallback silencioso (no loop de retries).

### 10.7 Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo descarga update kernel (50 MB, 100 Mbps) | <5 s |
| Tiempo aplicación atómica (A/B) | <30 s |
| Detección de fallo de boot post-update | <60 s |

### 10.8 Gaps

- Delta updates Tier 0 (rsync-style) → v1.x.
- Canales `lts` / `rolling` / `experimental` configurables → v1.0.

### 10.9 Referencias

- [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).

---

## 11. `winxos-installer`

### 11.1 Identidad

- Lenguaje: Rust + TUI (`ratatui`) / opcional modo GUI web (React+MUI sobre `winx-jr`).
- Base: propio.
- Licencia: MIT.

### 11.2 Responsabilidades

- Ejecutarse desde Live ISO.
- Modo TUI (sin GUI) — siempre disponible.
- Modo GUI (React+MUI sobre `winx-jr`) — si Tier 2 está disponible en Live ISO.
- Particionado (asistido o manual: GPT, LUKS opcional, btrfs/ext4).
- Selección de tiers a instalar (Desktop sí/no, Servicios JarWinX sí/no, devkit sí/no).
- Creación usuario + contraseña **sin cuenta cloud**.
- Config inicial firewall (deny-all).
- Instalación + GRUB.
- Dual-boot Windows: preserva ESP, añade entry GRUB.

### 11.3 Interfaces

- CLI `winxos-installer` (TUI por defecto), `--gui` para modo React+MUI/web.
- Profile auto-install: `/etc/winx/installer/profile.toml` (kickstart-like).

### 11.4 Dependencias

- Runtime (Live ISO): `winx-libc`, `winxos-pkg` (para descomprimir paquetes en target), `parted`/`btrfs-progs`/`cryptsetup`/`mkfs.fat`, GRUB tools.
- Build: `winx-devkit-userspace`.
- GUI mode: `winx-jr` runtime + WPE WebKit.

### 11.5 Configuración

- `profile.toml` para instalaciones automatizadas (OEM, deploys masivos).

### 11.6 Privacidad

- **Cero telemetría durante instalación**.
- No envía datos de hardware al Store (cero HWID).
- Sin cuenta cloud requerida.

### 11.7 Tests

- Install fresh GPT UEFI x86_64 + aarch64.
- Install dual-boot con Windows existente.
- Install con LUKS.
- Install auto vía `profile.toml`.
- Install desde Live ISO QEMU + VBox (ADR-0013).

### 11.8 Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo instalación completa Tier 0+1 (SSD NVMe) | <5 min |
| Tiempo arranque Live ISO → installer UI | <10 s |

### 11.9 Gaps

- Soporte ZFS root → v1.x.
- Encryption con Secure Boot + TPM 2.0 → v1.x.

---

## 12. Cross-cutting: contratos entre componentes Tier 1

### 12.1 Orden de boot

`winxos-init` → `lsass.exe` → `services.exe` → `csrss.exe` → `winlogon equiv` → Tier 2 si presente.

### 12.2 Identidad del kernel

Todos los componentes Tier 1 que necesiten preguntar "¿corro sobre kernel WinX?" leen `/sys/kernel/winx/version` (gap H5, patch 0004 del kernel). Prohibido parsear `/proc/version`.

### 12.3 Path mapping NT ↔ POSIX

Definido en [../02_Sistema_Base.md](../02_Sistema_Base.md) §8. Único lugar autorizado para implementarlo: `ntdll.dll` (helpers `RtlDosPathNameToNtPathName_U` + extras WinX). El resto de componentes lo usa via syscall, **no** reimplementa.

### 12.4 Logging

Todos los componentes Tier 1 emiten log a través de servicio `EventLog` (NT-style) por defecto. Fallback a `stderr` solo en modo recovery / pre-EventLog.

### 12.5 Firma y reproducibilidad

Todos los binarios Tier 1 incluidos en el bundle `winx-tier1-<ver>-<arch>.tar.zst` (ver [../HOSTS.md](../HOSTS.md) §5) **deben** dar hash bit-a-bit idéntico entre Perfil A/E y Perfil F una vez self-hosting esté maduro.

### 12.6 §8.3 — bloqueado para agente automático

- `kernel/winx-nt/syscalls.def` (afecta `ntdll.dll` y todos sus consumidores).
- Política de privacidad de cualquier componente (`lsass`, `winxos-update`).
- Endpoint default de `winxos-pkg` / `winxos-update` (apuntan a infra externa).
- Formato `.wxpkg` (cambios incompatibles).

---

## 13. Métricas globales del tier

(De [../02_Sistema_Base.md](../02_Sistema_Base.md) §10, replicadas aquí para owner-ship spec.)

| Métrica | v0.1 | v0.5 | v1.0 |
|---|---|---|---|
| Boot a `winx-cmd` (SSD NVMe) | <30 s | <12 s | <6 s |
| RAM idle Tier 1 completo | <200 MB | <150 MB | <120 MB |
| Apps Win32 sencillas funcionales | notepad, calc | +50 apps | LibreOffice, 7-Zip, Firefox ESR |
| Paquetes `.wxpkg` en repo oficial | 10 | 100 | 500 |
| Cobertura ntdll syscalls | 30% | 60% | 100% (450 syscalls) |

---

## 14. Roadmap de la propia spec

| Versión spec | Cambios | Trigger |
|---|---|---|
| v0.1 | Borrador inicial (este documento) | hoy |
| v0.2 | Añadir owner por componente + cross-link a issues GitHub | crear repos |
| v0.3 | Sección "ABI compatibility matrix" por componente | preparar v1.0 |
| v1.0 | Congelar ABI estable de `winxos-pkg`, `ntdll`, `winx-libc` | release WinX v1.0 |

---

## 15. Gaps específicos de esta spec

| # | Acción | Trigger |
|---|---|---|
| S1.1 | Cerrar D1 (formato `.wxpkg` formal) — requerido por §9 | Bloquea v0.5 |
| S1.2 | Documentar protocolo LPC `csrss` (§5) con IDL | Antes de Tier 2 |
| S1.3 | Manifest schema servicios `services.d/*.toml` (§7) | Antes de Tier 3 |
| S1.4 | Política de hooks `winxos-pkg` sandboxed (§9.6) | Antes v1.0 |
| S1.5 | Spec de `profile.toml` instalador (§11) | Antes v1.0 |
| S1.6 | Definir esquema audit log de `lsass` (§6) | Antes v1.0 |

Se trasladan a [../PENDIENTES.md](../ROADMAP.md) sección Tier 1 cuando exista.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Documentos relacionados**: [../02_Sistema_Base.md](../02_Sistema_Base.md), [README.md](README.md), [winx-devkit.md](winx-devkit.md), [../HOSTS.md](../HOSTS.md), [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md), [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md), [../PENDIENTES.md](../ROADMAP.md)
