# Installation Guide — WinX OS

> Current version: **1.0-rc11** (release candidate — for technical users).
> Always verify the SHA-256 checksum and minisign signature before installing.

## Requirements

- x86-64 CPU (ARM64 coming in later releases; ADR-0002)
- 2 GB RAM minimum (4 GB recommended; local JarWinX AI wants 8 GB+)
- 20 GB disk for installation (the live ISO runs without touching your disk)
- BIOS or UEFI boot (both supported)

## 1. Download and verify

```bash
sha256sum -c winx-1.0-rc11_x86_64-desktop.iso.sha256
minisign -V -m winx-1.0-rc11_x86_64-desktop.iso -p winx.pub
```

> RC builds are signed with development keys. Official v1.0 keys will be
> published at `keys.winxos.eu` and in `SIGNING_KEYS.md`.

## 2. Create the boot USB

```bash
# Linux/macOS (replace sdX with your USB device — WARNING: wipes it)
sudo dd if=winx-1.0-rc11_x86_64-desktop.iso of=/dev/sdX bs=4M status=progress conv=fsync
```

On Windows: Rufus or balenaEtcher in DD-image mode.

### Trying it in VirtualBox

Create a 64-bit Linux VM with 2+ GB RAM and boot from the ISO. WinX detects
VirtualBox automatically (SMBIOS) and applies the required boot parameters —
no manual configuration needed.

## 3. Live mode

Boot from the USB. You will get the WinX desktop (or a login terminal on
hardware without graphics acceleration). Nothing is written to your disk in
live mode.

## 4. Install to disk

From the live session run:

```bash
sudo winx-install
```

The text-mode installer walks you through:

1. **Disk selection** — detected disks and sizes.
2. **Partitioning** — GPT + EFI partition + **btrfs with A/B subvolumes**
   (`@active`/`@staging`/`@rollback`): future updates are atomic with
   automatic rollback if a boot fails.
3. **Disk encryption (optional)** — you can enable **LUKS2** to encrypt the
   system partition; you will be prompted for a passphrase at every boot.
4. **System copy** and **dual GRUB install (BIOS + UEFI)**, so the disk boots
   on both legacy machines and UEFI firmware.
5. **User and hostname**.

Reboot and remove the USB when done.

> **Dual-boot with Windows 11**: supported by design (GRUB entry + dedicated
> partitions), still being validated during the RCs. Back up your data before
> installing next to another OS.

## 5. After installing

- Updates: `winxos-update check` / `winxos-update apply`
- Bad update? The system rolls back automatically on boot failure, or run
  `winxos-update rollback`
- Packages: `winxos-pkg search <name>` / `winxos-pkg install <name>`

## Privacy

WinX sends no telemetry: deny-all egress firewall by default and all AI
(JarWinX) runs 100% locally. Audit it yourself: `tcpdump -i any` on a fresh
install shows no unsolicited traffic.
