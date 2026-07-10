# Aspectos Transversales del Sistema

> Este documento cubre aspectos que aplican a todos los tiers: multi-arquitectura, privacidad, sistema de build, IPC, cadena de boot, estado del proyecto y estructura del repositorio.

---

## 1. Multi-arquitectura end-to-end

**x86-64 y aarch64 son arquitecturas primarias con paridad de features** (ADR-0002). No hay arquitectura de segunda clase.

```
Componente ──► build x86_64 ──► winx-x86_64.iso
           └─► build aarch64 ─► winx-aarch64.iso
```

### Triplets oficiales

```
x86_64-winx-linux-gnu
aarch64-winx-linux-gnu
x86_64-winx-pe          # apps Win32 nativas WinX
aarch64-winx-pe         # apps Win32 nativas WinX (ARM)
```

### Reglas de codificación multi-arch

- Sin asunciones de `sizeof(void*)`, endianness ni ABI específica.
- Código ASM: `*/x86_64/` + `*/aarch64/` o justificación documentada.
- Tests deben pasar en ambas arquitecturas antes de merge.
- CI bloquea merge si una arquitectura falla.

### Diferencias arquitectónicas clave

| Aspecto | x86-64 | aarch64 |
| --- | --- | --- |
| Instrucción syscall | `syscall` / `sysret` | `svc #0` / `eret` |
| Registro de paso args | rdi, rsi, rdx, rcx, r8, r9 | x0–x7 |
| Gestor de interrupciones | Local APIC + IOAPIC | GICv3/GICv4 |
| Tabla de páginas | 4-level / 5-level | VMSAv8-64 48-bit VA |
| Large pages | 2 MB | 2 MB / 1 GB |
| Test QEMU | QEMU x86_64-softmmu | QEMU aarch64-softmmu |
| Test hardware real | PC/server Intel/AMD | Apple Silicon, Ampere, AWS Graviton |

> Detalles arquitectura x86-64: [x86-64.md](x86-64.md)
> Detalles arquitectura aarch64: [aarch64.md](aarch64.md)

---

## 2. Privacidad como capa transversal (ADR-0003)

La privacidad no es un componente: es una restricción que aplica a todos los tiers.

```
nftables (deny-all)
         │ solo permite:
         ├─► loopback (lo)
         ├─► DNS-over-HTTPS → Unbound local (puerto 853)
         ├─► store.winxos.eu, update.winxos.eu, cdn.winxos.eu
         │   (solo cuando el usuario inicia la acción)
         └─► hosts whitelisted por el usuario (AKI net.firewall.allow)

AKI audit log ←── toda acción IA queda registrada (append-only, hash-chain)

WINX_TELEMETRY=OFF ←── hardcoded en releases (imposible activar sin recompilar)
```

Reglas inmutables:
- Cero telemetría, analytics, crash reporting remoto.
- Inferencia IA 100% local (winx-models —runtime llama.cpp con API compat Ollama en :11434—, whisper.cpp, espeak-ng/Piper).
- AKI no acepta conexiones TCP/UDP/QUIC: solo UNIX socket.
- Auditoría tcpdump en CI por release: cero bytes egress no autorizados.

---

## 3. Sistema de build (ADR-0007)

| Herramienta | Uso |
| --- | --- |
| GCC 13 | Kernel C (Linux fork, HAL) |
| Clang/LLVM 18 | C++ (WinX-NT; las apps GUI son TypeScript/React+MUI sobre winx-jr), cross-compile aarch64 |
| Rust 1.79+ (edition 2021) | AKI, winxos-init, services.exe, winxos-pkg |
| Zig 0.13 | Parte del toolchain WinX-JR (fork Bun) |
| llvm-mingw | Cross-compile para targets PE (apps Win32 nativas) |
| mkosi | Build reproducible de ISOs (`SOURCE_DATE_EPOCH` fijado) |
| minisign | Firma de paquetes y releases (Ed25519) |
| Bun / WinX-JR | Desarrollo y compilación de apps `.wxapp` |

**Reproducibilidad**: `SOURCE_DATE_EPOCH` fijado; mkosi produce ISOs byte-idénticas en dos runners independientes. Paquetes `.wxpkg` firmados con minisign.

---

## 4. IPC inter-componentes

| Mecanismo | Usado por |
| --- | --- |
| Syscalls NT (via ntdll) | Apps Win32 → WinX-NT kernel |
| LPC (Local Procedure Call) | Apps Win32 → csrss.exe |
| Wayland Protocol | Apps GUI → winxos-compositor |
| UNIX socket MCP | Agentes IA → AKI |
| InterWinX bus | Apps .wxapp ↔ Apps .wxapp (IPC de alto nivel) |
| REST/WebSocket (localhost) | Browser → JarWinX Server → AKI |

> Documentación del bus InterWinX: [docs/08_InterWinX_com.md](../../08_InterWinX_com.md)

---

## 5. Cadena de boot completa

```
1. FIRMWARE
   UEFI / BIOS / U-Boot detecta el dispositivo de boot

2. BOOTLOADER
   GRUB2 o systemd-boot carga el kernel WinX + initramfs
   (EFI shim para Secure Boot en x86-64)

3. KERNEL WinX (Tier 0)
   HAL inicializa: MMU, interrupciones, timers
   Linux 6.18.1 LTS: scheduler, VFS, red, drivers
   WinX-NT módulos: PM, MM, IO, OB, CM, SE se registran
   [opcional] AKI: modprobe aki → /run/winx/aki.sock disponible

4. INITRAMFS
   Monta /proc, /sys, /dev
   Detecta y monta raíz del sistema
   Carga módulos de drivers adicionales
   Pasa control a winxos-init

5. winxos-init (PID 1) — Tier 1
   Monta /var/winx/registry → carga hives NT (SYSTEM, SOFTWARE)
   Lanza: lsass.exe → services.exe → csrss.exe
   Inicia servicios Tier 1 del SCM

6. SESIÓN DE USUARIO
   Login: TTY (headless) o → Tier 2
   [Si Tier 2] winxos-compositor arranca (Wayland)
   Open-Shell carga (menú inicio + taskbar)

7. SERVICIOS OPCIONALES — Tier 3
   [Si instalados y habilitados]
   jarwinx-shell, winx-speech, winx-jr, jarwinx-serverd

8. APP DE USUARIO — Tier 4 / .wxapp
   App llama Win32 API → ntdll → WinX-NT syscalls
   Si usa IA: @winxos/aki → aki.sock → AKI tools
```

**Tiempo objetivo**: <8 s a escritorio (NVMe x86-64) · <12 s (SSD aarch64).

---

## 6. Estado del proyecto (mayo 2026)

| Fase | Estado | Descripción |
| --- | --- | --- |
| Fase 0: Documentación + scaffold | ✅ | ADR-0001–0026, docs 01–12, scaffolding |
| Fase 1: Infra de build | ✅ | Toolchain, scripts CI, mkosi, fetch scripts |
| Fase 2: Upstream clones | ⬜ | Clonar Linux, Wine, glibc, wlroots, Bun |
| Fase 3: Fork & rebrand Tier 0 | ⬜ | Linux 6.18.1 → WinX Linux, parches |
| Fase 4: Implementación Tier 0 | ⬜ | WinX-NT, AKI 43 tools |
| Fase 5: Tier 1 | ⬜ | ntdll, DLLs Wine, winxos-init, winxos-pkg |
| Fase 6: Primer boot Live ISO | ⬜ | Boot a winx-cmd en QEMU |
| Fase 7: Tier 2 Desktop | ⬜ | Compositor, Settings, JarWinX Files |
| Fase 8: Tier 3 Servicios IA | ⬜ | JarWinX Shell, winx-speech, winx-jr |
| Fase 9: Tier 4 + Store | ⬜ | Paquetes .wxpkg, cliente Store |
| Fase 10: Infra externa | ⬜ | Store Server + Update Server en VPS |
| Fase 11: Paridad ARM64 real | ⬜ | Tests en HW real: Apple Silicon, Ampere |
| Fase 12: RC + ABI freeze | ⬜ | QA completo, reproducible-build cert. |
| Fase 13: v1.0 GA | ⬜ | ISOs firmadas, docs finales, release |

### Hitos de validación

| Hito | Criterio |
| --- | --- |
| v0.1 — Boot básico | Boot a `winx-cmd` en QEMU x86-64 y aarch64 |
| v0.2 — Wine básico | `notepad.exe` y `calc.exe` ejecutan |
| v0.3 — Escritorio | Wayland + Settings + JarWinX Files |
| v0.4 — AKI | 20 tools MCP funcionales; `winxos-pkg` con 20 paquetes |
| v0.5 — IA | JarWinX Shell + winx-models (Qwen2.5); primera `.wxapp` |
| v0.6 — ARM | 3 skins UxTheme; FEX-Emu en aarch64 |
| v0.7 RC | QA completo en HW real; bug freeze |
| v1.0 GA | 7 criterios de release (ver abajo) |

### Criterios de release v1.0 (todos obligatorios)

1. Bootea en ≥3 plataformas x86-64 reales + ≥3 aarch64 reales.
2. Instalable en dual-boot con Windows existente.
3. Ejecuta sin crash las 20 apps del catálogo Tier 4 oficial.
4. 43 tools AKI con cobertura ≥95% en CI.
5. Boot a escritorio <8 s (NVMe x86-64) · <12 s (SSD aarch64).
6. Cero telemetría detectable (tcpdump 24 h).
7. ISO SHA256 + firma minisign, hash reproducible en 2 runners.

---

## 7. Estructura del repositorio

```
winx/
├── kernel/          Tier 0
│   ├── linux-fork/
│   ├── hal/
│   ├── winx-nt/
│   └── aki/
├── subsystems/      Tier 1
│   ├── init/
│   ├── win32/
│   ├── libc/
│   ├── security/
│   ├── services/
│   ├── pkg/
│   └── cmd/
├── apps/            Tier 2 + Tier 3
│   ├── desktop/
│   ├── services/
│   └── sdk/
├── addons/          Tier 4
├── toolchain/       Build tools
├── packages/        Repo .wxpkg local
├── tests/           Tests integración multi-arch
├── docs/            Documentación técnica
└── .github/         CI/CD, instrucciones
```
