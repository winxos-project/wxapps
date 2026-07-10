# Arquitectura aarch64 (ARM64)

> **Plataforma**: Apple Silicon (M1–M4) · Qualcomm Snapdragon X · Ampere Altra · AWS Graviton · Raspberry Pi 4/5 y cualquier CPU AArch64v8.2+ con soporte UEFI.
> **ADR principal**: [ADR-0002](../../decisions/ADR-0002-multi-architecture.md) · [ADR-0046](../../decisions/ADR-0046-virtualbox-cli-iso-testing.md)

---

## 1. Características de la plataforma

| Característica | Valor |
| --- | --- |
| ISA | AArch64 (ARMv8.2-A mínimo, preferido ARMv9) |
| Firmware | UEFI (EDK2/TianoCore o U-Boot con UEFI payload) |
| Secure Boot | Soportado via EFI shim (donde el firmware lo permite) |
| Tabla de páginas | VMSAv8-64 — 48-bit VA (4KB/16KB/64KB granule) |
| Large pages | 2 MB (L2 block) / 1 GB (L1 block) |
| Interfaz syscall | `svc #0` / `eret` |
| Registros de argumentos | x0–x7 |
| Gestor de interrupciones | GICv3 / GICv4 |
| Gestión energía | PSCI (Power State Coordination Interface), ACPI |

---

## 2. Plataformas objetivo

| Plataforma | CPU | Notas |
| --- | --- | --- |
| **Apple Silicon** | M1, M2, M3, M4 | Requiere Asahi Linux HW support como base |
| **Qualcomm Snapdragon X** | Snapdragon X Elite/Plus | PC ARM Windows nativo |
| **Ampere Altra/AltraMax** | ARMv8.5-A | Servidores cloud / bare metal |
| **AWS Graviton 3/4** | ARMv9-A | Instancias EC2 ARM |
| **Raspberry Pi 5** | Cortex-A76 | Testing embebido, comunidad |
| **Raspberry Pi 4** | Cortex-A72 | Mínimo soportado (4 GB RAM recomendado) |
| **Genérico UEFI** | ARMv8.2+ | Cualquier plataforma con UEFI + ACPI |

---

## 3. Arranque en aarch64

```
UEFI / U-Boot (UEFI payload)
    │
    ▼
EFI shim (donde Secure Boot aplica)
    │
    ▼
GRUB2 / systemd-boot (EFI ARM64)
    │ carga kernel + initramfs
    ▼
kernel/hal/aarch64/boot.S
    │ configura TTBR0/TTBR1 (page tables VMSAv8)
    ▼
GIC inicialización (kernel/hal/aarch64/gic.c)
    │
    ▼
Linux kernel WinX (ARM64)
    │
    ▼
WinX-NT módulos (binarios aarch64 nativos)
    │
    ▼
winxos-init (PID 1, binario aarch64)
```

---

## 4. Build para aarch64

```bash
# ISO mínima aarch64
make iso-aarch64-minimal

# ISO completa aarch64
make iso-aarch64-full

# Cross-compile desde WSL2 (host Windows x86-64)
cargo build --target aarch64-unknown-linux-gnu
make ARCH=aarch64 all

# Test en QEMU aarch64 (único método para CI y VMs ARM en host x86-64)
make qemu-test ARCH=aarch64
# o directamente:
qemu-system-aarch64 \
  -M virt -cpu cortex-a76 -m 4G -smp 4 \
  -bios /usr/share/qemu-efi-aarch64/QEMU_EFI.fd \
  -drive file=out/winx-minimal-aarch64.iso,format=raw,if=virtio \
  -nographic
```

> **Nota**: VirtualBox no soporta guest ARM en hosts x86-64. Usar siempre QEMU para aarch64 (ADR-0013).

---

## 5. Apps Win32 x86-64 en aarch64 — FEX-Emu

Para apps sin binario ARM64 nativo:

```
App Win32 x86-64 (binario)
         │
    FEX-Emu (LGPL)    ← emulador JIT x86-64 → ARM64
         │
    Wine ARM64 nativo  ← capa de compatibilidad Win32
         │
    WinX-NT (aarch64)
```

- Overhead: ~30% en CPU-bound, ~10% en I/O-bound.
- FEX-Emu se instala como addon `.wxpkg` (Tier 4).
- Las apps `.wxapp` compiladas con `--target winx-aarch64` corren nativas sin FEX-Emu.

---

## 6. GPU y Wayland en aarch64

| GPU | Driver | API | Plataforma |
| --- | --- | --- | --- |
| Apple GPU (M-series) | `agx` (Asahi/Mesa) | Vulkan 1.3 (Honeykrisp) | Apple Silicon |
| Qualcomm Adreno | `msm` (freedreno) | Vulkan 1.1+ | Snapdragon |
| Mali-G76/G77 (RPi5) | `panfrost` | OpenGL ES 3.1 | RPi 5 |
| VirtIO-GPU (QEMU) | `virtio-gpu` | GLES2 | Tests QEMU |

El backend Vulkan-first de `winxos-compositor` (wlr_vk_renderer) funciona con todos los drivers con soporte Vulkan. El fallback GLES2 cubre plataformas como Raspberry Pi.

---

## 7. Apple Silicon — Consideraciones especiales

WinX en Apple Silicon (M1–M4) se construye sobre el trabajo de **Asahi Linux**:
- Drivers GPU `agx` (Mesa/Honeykrisp) — Vulkan 1.3.
- Drivers hardware específicos (PCIe, USB-C, keyboard, trackpad).
- UEFI via m1n1 + U-Boot.

WinX **no incluye** el fork de m1n1 ni los drivers Asahi en su propio repo; los consume como dependencia de build mediante el sysroot de Asahi Linux.

**Estado en v1.0**: soporte Apple Silicon es objetivo Fase 11 (paridad ARM64 real). v1.0 GA apunta a hardware ARM genérico UEFI primero.

---

## 8. Consideraciones específicas aarch64

### KASLR en ARM64

KASLR habilitado mediante el mecanismo de randomización de `KASLR_PAD` en la tabla de páginas. Mantenido de Linux upstream.

### Big.LITTLE / DynamIQ

El scheduler de Linux (CFS + EEVDF) gestiona la heterogeneidad de cores automáticamente. WinX no añade lógica adicional de scheduling sobre Linux en v1.0.

### Registro NT syscall ABI en ARM64

Los números de syscall NT son **idénticos** a x86-64 (misma tabla en `syscalls.def`). Solo cambia el mecanismo de invocación: `svc #0` en lugar de `syscall`, y los registros de paso x0–x7 en lugar de rdi, rsi, rdx.
