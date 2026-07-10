# 05 — ISO v1.0 MVP, Roadmap y Estrategia Multi-Arquitectura

> Este documento define **qué entra en la primera ISO operativa de WinX**, en qué plazos y cómo se construye para x86-64 y ARM64. La v1.0 es **mínima viable**, no exhaustiva.

---

## 1. Definición de "v1.0 operativa"

WinX v1.0 es una ISO arrancable, instalable y usable como **sistema de escritorio diario** para usuarios técnicos, en dos arquitecturas, con:

- Kernel WinX + WinX-NT estables (Tier 0).
- Userspace base + ntdll + Wine 11 funcional (Tier 1).
- Desktop Wayland + WinX Settings + Explorer + Terminal + Applets (Tier 2).
- JarWinX Shell + winx-models (llama.cpp, API compat Ollama :11434) + modelos Qwen2.5 0.5B/1.5B horneados en la ISO (Tier 3).
- Compatibilidad Win32 verificada para apps **medianas** (LibreOffice, VSCodium, 7-Zip, Notepad++, Firefox ESR, Thunderbird).
- Multi-arquitectura: ISOs separadas x86-64 y aarch64, ambas oficiales.

**Lo que NO es v1.0** (movido a v1.x / v2.0):

- ❌ MS Office, Visual Studio 2022, Adobe Suite, AutoCAD.
- ❌ DirectX 12 completo (sí DX9/10/11 vía DXVK).
- ❌ .NET 8 completo (sí .NET Framework 4.x via Wine Mono).
- ❌ COM/DCOM avanzado.
- ❌ SAPI 5.x completo.
- ❌ WinX Store GUI (React+MUI sobre winx-jr) (sí CLI `winxos-pkg` + Store Server backend operativo según [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)).
- ❌ Ladybird como navegador del Sistema.
- ❌ WDM/KMDF driver wrapper.
- ❌ Wake word "Hola JarWinX" en WinX Speech (sí STT/TTS on-demand; el wake word llega en v1.2, ver [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md)).

---

## 2. Roadmap revisado — 18 meses

> El mapa **fase → versión ISO → checklist UAT** completo vive en [ROADMAP.md](ROADMAP.md) (roadmap único activo). Esta tabla resume el plan temporal.

| Versión     | Mes   | Fase cerradora | Tier    | ISO entregada a QA                                           | Hito de validación                                                                 |
| ----------- | ----- | -------------- | ------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **v0.1**    | 1–3   | Fase 6         | 0+1     | `winx-minimal_0.1.0_{x86_64,aarch64}.iso`                    | Boot a `winx-cmd` (o autologin + bringup banner) en QEMU x86-64 **y** aarch64.     |
| **v0.2**    | 4–6   | Fase 7         | 0+1+2   | `winx-desktop_0.2.0_{x86_64,aarch64}.iso`                    | Compositor wlroots + Settings/Explorer/Terminal/Applets abren ventana sin crash.   |
| **v0.3**    | 7–9   | Fase 8         | 0+1+2+3 | `winx-full_0.3.0_{x86_64,aarch64}.iso`                       | JarWinX Shell + winx-models + Whisper/Piper. WinX-JR `hello.wxapp` ejecuta.        |
| **v0.4**    | 10–12 | Fase 9         | todos   | `winx-full_0.4.0_*` + `.wxpkg` precargados                   | AKI + 20 tools MCP. `winxos-store install` desde repo local + minisign verify.     |
| **v0.5**    | 13–14 | Fase 10        | todos   | mismos + endpoints VPS activos                               | Cliente conecta a `store.winxos.eu` / `update.winxos.eu` producción.               |
| **v0.6**    | 15–16 | Fase 11        | todos   | `winx-*_0.6.0_aarch64.iso` HW-validada                       | ARM64 con FEX-Emu para apps Win32 x86-64. RPi5 + X13s + Apple Silicon best-effort. |
| **v0.7-RC** | 17    | Fase 12        | todos   | `winx-1.0-rc1_*.iso`                                         | Release Candidate. QA completo en HW real. Bug freeze. Repro-build cert 3 runners. |
| **v1.0**    | 18    | Fase 13        | todos   | `winx-1.0_{x86_64,aarch64}-{desktop,workstation,server}.iso` | ISOs firmadas reproducibles. SDK WinX-AF. Documentación final.                     |

### 2.1 Criterios de release v1.0

1. Bootea en al menos 3 plataformas x86-64 reales + 3 aarch64 reales.
2. Instala correctamente en dual-boot con Windows existente.
3. Ejecuta sin crash las 20 apps del catálogo Tier 4 oficial.
4. 43 tools MCP catalogadas (v1.2); 12 implementadas reales / 31 ENOSYS; objetivo cobertura ≥95% en CI.
5. Boot a desktop <8 s en NVMe x86-64, <12 s en SSD aarch64.
6. Cero telemetría detectable (auditoría tráfico tcpdump 24h sin alertas).
7. Hash SHA256 + firma minisign verificable de cada ISO.

---

## 3. Estrategia multi-arquitectura

### 3.1 Triplets canónicos

```
x86_64-winx-linux-gnu     # toolchain principal x64
aarch64-winx-linux-gnu    # toolchain principal ARM64
x86_64-winx-pe            # apps Win32 nativas x64
aarch64-winx-pe           # apps Win32 nativas ARM64 (via llvm-mingw)
```

### 3.2 Toolchain cross

| Herramienta   | Cross-compile method                                 | Validación                           |
| ------------- | ---------------------------------------------------- | ------------------------------------ |
| GCC 13        | `--target=aarch64-winx-linux-gnu` + sysroot          | gcc-multilib + gcc-aarch64-linux-gnu |
| Clang/LLVM 18 | `-target aarch64-winx-linux-gnu` (nativo)            | LLVM multi-target builtin            |
| Rust 1.79+    | `rustup target add aarch64-unknown-linux-gnu`        | cargo-cross                          |
| Zig 0.13      | `zig build -Dtarget=aarch64-linux-gnu` (nativo)      | Zig multi-target builtin             |
| llvm-mingw    | targets `x86_64-w64-mingw32` y `aarch64-w64-mingw32` | apps PE WinX                         |

### 3.3 Bootloaders por arquitectura

| Arch    | Plataforma                | Bootloader                     | Notas                 |
| ------- | ------------------------- | ------------------------------ | --------------------- |
| x86-64  | UEFI                      | systemd-boot (default) o GRUB2 | shim para Secure Boot |
| x86-64  | BIOS legacy               | GRUB2                          | soporte heredado      |
| aarch64 | UEFI (Ampere, Snapdragon) | systemd-boot o GRUB2           | nativo UEFI ARM       |
| aarch64 | Apple Silicon             | m1n1 + U-Boot + GRUB2          | cadena Asahi          |
| aarch64 | Raspberry Pi 5            | U-Boot + EFI shim              | dev/educativo         |
| aarch64 | QEMU virt                 | EDK2 + GRUB2                   | CI/CD                 |

### 3.4 Apps Win32 en ARM64

| Tipo de app Win32       | Solución en ARM64              |
| ----------------------- | ------------------------------ |
| App nativa ARM64 (rara) | Wine ARM64 nativo              |
| App x86-64 mayoritaria  | **FEX-Emu** + Wine ARM64       |
| App x86 32-bit legacy   | **box64** o FEX en modo 32-bit |

**FEX-Emu** (https://fex-emu.com, LGPL) es la solución principal: emulador binario x86-64 → ARM64 con caché JIT. Overhead típico ~30% en cargas CPU-bound, ~10% en cargas I/O.

### 3.5 GPU por arquitectura

| Arch    | GPU            | Driver                 | DXVK/VKD3D     |
| ------- | -------------- | ---------------------- | -------------- |
| x86-64  | Intel          | i915 + Mesa            | ✅              |
| x86-64  | AMD            | amdgpu + Mesa          | ✅              |
| x86-64  | NVIDIA         | nouveau + NVK          | ⚠️ alpha       |
| aarch64 | Apple M1/M2/M3 | asahi DRM + Mesa Asahi | ⚠️ DX limitado |
| aarch64 | Mali           | Panfrost               | ⚠️ alpha       |
| aarch64 | Broadcom VC6   | V3D                    | ⚠️ alpha       |

---

## 4. Especificación de la ISO

### 4.1 Imágenes oficiales

```
winx-v1.0-x86_64.iso     ≈ 2.5 GB
winx-v1.0-aarch64.iso    ≈ 2.5 GB
```

Variantes:

Perfiles **publicados** en v1.0 (naming canónico, ver [ROADMAP-FINAL (archivado)](../archivo/roadmaps/ROADMAP-FINAL-2026-06-04.md) §3):

- `*-desktop.iso` (~2.5 GB): Tier 0+1+2, desktop GUI sin servicios IA. Edición de escritorio.
- `*-workstation.iso` (~4.5 GB): Tier 0+1+2+3 + addons base. Edición completa con servicios JarWinX locales.
- `*-server.iso` (~1.5 GB): Tier 0+1 + Tier 3 headless, **sin compositor**. Edición servidor.

Perfiles **internos de build** (no se publican, bases de construcción):

- `minimal` (~800 MB): solo Tier 0+1, base mínima para CI/boot smoke. **Disponible desde v0.1 (Fase 6).**
- `full`: Tier 0+1+2+3 completo, base intermedia de la que deriva `workstation`.

> Cada variante se firma y entrega independientemente. QA puede recibir sólo un perfil para una fase temprana y agregar los demás en fases posteriores. Ver [ROADMAP-FINAL (archivado)](../archivo/roadmaps/ROADMAP-FINAL-2026-06-04.md) §3 para el mapeo canónico de perfiles.

### 4.2 Contenido garantizado de `*-desktop.iso`

```
ISO root
├── EFI/                         # ESP UEFI multi-arch
├── boot/                        # GRUB2 / systemd-boot
├── kernel/                      # vmlinuz + initramfs WinX
├── live/                        # Live system squashfs
│   └── filesystem.squashfs
└── packages/                    # .wxpkg precargados
    ├── winx-base.wxpkg
    ├── winx-desktop.wxpkg
    ├── wine-11.wxpkg
    ├── jarwinx-shell.wxpkg        (opcional Live)
    └── winx-speech.wxpkg        (opcional Live)
```

### 4.3 Live mode

La ISO arranca a desktop completo sin instalar. Permite probar el sistema antes de instalar. Live mode incluye `winxos-installer` (TUI + GUI).

### 4.4 Verificación

Por cada release:

```
winx-v1.0-x86_64.iso
winx-v1.0-x86_64.iso.sha256
winx-v1.0-x86_64.iso.minisig
SIGNING_KEYS.md          # cadena de confianza
SOURCE_DATE_EPOCH        # para builds reproducibles
```

---

## 5. CI/CD

### 5.1 Infraestructura

| Componente                | Tecnología                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| Forge                     | Gitea self-hosted                                                                        |
| CI                        | Gitea Actions + Woodpecker como backup                                                   |
| Runners                   | QEMU x86-64 nativo + QEMU aarch64 (TCG/KVM nested)                                       |
| HW real                   | 1× workstation x86-64 + 1× Ampere Altra dev + 1× Apple M2 (via Asahi)                    |
| ISO acceptance (dev host) | **VirtualBox CLI (`VBoxManage`)** en Windows 11 x86_64 (ver ADR-0013); QEMU para aarch64 |
| Artefactos                | Gitea Packages + mirror Backblaze B2                                                     |

### 5.2 Pipeline por commit

```
[lint] → [build x86-64] ─┐
                          ├─► [test QEMU x86-64] ──► [vbox-test x86-64*] ─┐
[lint] → [build aarch64] ─┤                                                ├─► [release artifact]
                          └─► [test QEMU aarch64] ──────────────────────── ┘

  * vbox-test corre en runners Windows 11 (acceptance). El resto del CI usa QEMU.
```

### 5.3 QA por release

- 24h stress test en cada arch.
- Auditoría de tráfico (tcpdump + análisis con JarWinX Shell).
- Boot test en 6+ máquinas físicas.
- Verificación reproducible-build (mismo hash desde dos máquinas independientes).
- **Acceptance VirtualBox**: `make vbox-test ARCH=x86_64 ISO=<release.iso>` debe
  retornar exit 0 con `serial.log` no vacío y `screenshot.png` generado, sobre
  cada ISO firmada del release (`winx-minimal`, `winx-desktop`, `winx-full`).
  Para `aarch64`: equivalente con `make qemu-test ARCH=aarch64` (VirtualBox no
  soporta guests ARM en hosts x86_64; ver [ADR-0046](decisions/ADR-0046-virtualbox-cli-iso-testing.md)).

---

## 6. Riesgos y mitigaciones

| Riesgo                                               | Probabilidad | Impacto | Mitigación                                                         |
| ---------------------------------------------------- | ------------ | ------- | ------------------------------------------------------------------ |
| FEX-Emu insuficientemente maduro para apps complejas | Media        | Alto    | Recortar app list ARM64 v1.0 a apps nativas + Win32 simples        |
| Ampere/Snapdragon UEFI incompatible                  | Baja         | Medio   | Foco principal en Asahi (M-series) + RPi5 dev                      |
| Wine 11 mantiene incompatibilidades NT5              | Media        | Medio   | Fork `winx-wine` desde día 1                                       |
| glibc rompe binarios Win32                           | Baja         | Alto    | Test exhaustivo + lock de versión por release                      |
| Reproducible builds fallan entre máquinas            | Media        | Medio   | mkosi + SOURCE_DATE_EPOCH + diffoscope en CI                       |
| LGPL JavaScriptCore re-linking                       | Baja         | Alto    | WebKit-JSC como `.wxpkg` separado, enlace dinámico                 |
| Scope creep retrasa v1.0                             | Alta         | Alto    | Bug freeze estricto a partir de v0.7-RC; defer-list explícita      |
| NVK/Mesa Asahi inestables                            | Alta         | Medio   | Documentar GPUs soportadas claramente; fallback software rendering |
| Coste de mantenimiento dual-arch                     | Alta         | Medio   | CI/CD obligatorio en ambas arch desde v0.1                         |

---

## 7. Métricas globales v1.0

| Métrica                                             | Objetivo v1.0   |
| --------------------------------------------------- | --------------- |
| Apps Win32 compatibles WineHQ-DB                    | >3000           |
| Apps `.wxapp` en Store                              | >50             |
| Paquetes `.wxpkg` totales en repo oficial           | >500            |
| Tools MCP estables                                  | 40              |
| Boot kernel→desktop (NVMe x86-64)                   | <8 s            |
| Boot kernel→desktop (SSD aarch64)                   | <12 s           |
| RAM idle desktop completo                           | <300 MB         |
| RAM JarWinX Shell + Llama 3 8B                      | <6 GB           |
| Overhead Wine vs nativo                             | <15%            |
| Telemetría enviada (medida tcpdump 24h)             | 0 bytes         |
| Reproducibilidad builds (2 máquinas independientes) | 100% hash match |

---

## 8. Post v1.0

Roadmap v1.x → v2.0 (sin compromiso de fechas):

| Release | Foco                                                                                                                                                                                                                                                                 |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v1.1    | +20 addons, WinX Store GUI, mejoras JarWinX Shell agentic                                                                                                                                                                                                            |
| v1.2    | SAPI 5.x compat completo, accesibilidad NVDA, wake word, **JarWinX Meet** (meeting assistant local, reimplementacion clean-room de project-raven — ver [ADR-0034](decisions/ADR-0034-jarwinx-meet.md) y [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md)) |
| v1.3    | .NET 8 sobre WinX, .wxapp marketplace                                                                                                                                                                                                                                |
| v1.5    | MS Office 2019 funcional (Wine + COM avanzado)                                                                                                                                                                                                                       |
| v1.7    | Visual Studio 2022 funcional                                                                                                                                                                                                                                         |
| v2.0    | DirectX 12 completo, Adobe Suite, gaming Steam/Proton                                                                                                                                                                                                                |
| v2.x    | WDM/KMDF driver wrapper para drivers Windows exclusivos                                                                                                                                                                                                              |

---

**Documentos relacionados**: [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) · [02_Sistema_Base.md](02_Sistema_Base.md) · [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) · [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) · [06_Fuentes_OSS.md](06_Fuentes_OSS.md) · [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) · [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md)
