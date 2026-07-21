# ADR-0094: Cadena de arranque — bootloader → initramfs → pivot-root (kernel/boot)

- **Estado**: aceptado
- **Tier afectado**: 0/1 (`kernel/boot/`: grub, systemd-boot, initramfs)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0024](ADR-0024-verified-boot-dm-verity.md) (verified/measured boot + dm-verity), [ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md) (btrfs A/B), [ADR-0047](ADR-0047-dual-iso-pipeline.md) (pipeline ISO), [ADR-0049](ADR-0049-live-iso-gui-weston14.md) (boot a GUI)

> Documenta retroactivamente un área construida (`kernel/boot/`) sin ADR canónico propio del
> flujo bootloader→initramfs→pivot (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

Entre GRUB/systemd-boot y el `winxos-init` (PID 1, [ADR-0023](ADR-0023-parallel-boot-instrumentation.md))
hay una fase frágil: cargar el kernel, montar el root (squashfs en live, btrfs A/B instalado),
desbloquear LUKS si aplica y hacer `pivot-root`. Un fallo aquí deja un sistema "muerto" sin
diagnóstico. Esta fase no tenía ADR propio y mezclaba responsabilidades de [ADR-0024](ADR-0024-verified-boot-dm-verity.md)
(verified boot) y [ADR-0049](ADR-0049-live-iso-gui-weston14.md) (boot a GUI).

## Decisión

`kernel/boot/` define la cadena canónica con tres backends de arranque:

- `grub/` — BIOS + EFI; detección SMBIOS para parámetros por hipervisor (p. ej. `noapic` en
  VirtualBox) sin penalizar HW real ni otros hipervisores.
- `systemd-boot/` — entradas EFI (x86_64 / recovery / aarch64).
- `initramfs/` — `init.sh` endurecido: **shell de rescate** en vez de `panic`, espera del root
  + `udevadm settle`, desbloqueo **LUKS** opcional, componente `dm-verity` para el modo verificado.

Reglas:

1. Un fallo de montaje cae a un **shell de rescate** diagnosticable, nunca a kernel panic mudo.
2. El initramfs incluye los módulos DRM de VM/HW para que el arranque llegue a gráfico
   ([ADR-0073](ADR-0073-software-render-gpu-fallback.md)); sin `nomodeset` en VMs.
3. El binding del root-hash a un cmdline/UKI **firmado** es la frontera con la ceremonia de firma
   ([ADR-0045](ADR-0045-reproducible-builds-and-signing.md), §8.3) — fuera del alcance de esta ADR.
4. Scripts validados con `dash -n` + `shellcheck`.

## Consecuencias

- **Positivas**: arranque robusto y diagnosticable; paridad x86_64/aarch64; base lista para
  verified boot ([ADR-0024](ADR-0024-verified-boot-dm-verity.md)) y A/B ([ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md)).
- **Riesgos**: el enforcement real de dm-verity + cmdline firmado depende de la ceremonia de
  firma (custodios humanos, §8.3); el rollback A/B atómico necesita validación en instalación real.

## Verificación

- `init.sh`: `dash -n` + `shellcheck` (commit `05c6b50`).
- Boot a escritorio validado en QEMU/KVM (live squashfs) — [ADR-0049](ADR-0049-live-iso-gui-weston14.md)/[ADR-0073](ADR-0073-software-render-gpu-fallback.md).
- [ ] Rollback btrfs A/B atómico en instalación a disco real ([ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md)).

## Referencias

- `kernel/boot/README.md`, [ADR-0024](ADR-0024-verified-boot-dm-verity.md), [ADR-0023](ADR-0023-parallel-boot-instrumentation.md).
