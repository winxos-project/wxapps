# FAQ — WinX OS

**Is WinX Windows?** No. It is an independent OS built on Linux that can run
Windows applications (Win32 subsystem with Wine 11 plus native WinX
components). It contains no proprietary Microsoft code.

**Does it phone home?** No. Zero telemetry (ADR-0003), deny-all egress
firewall by default, 100% local AI. Verifiable by design.

**Can I use my Windows files?** You can read NTFS partitions from WinX.
Dual-boot installation next to Windows 11 is being validated.

**What if an update breaks my system?** Nothing permanent: WinX uses btrfs
A/B partitions. If boot fails, it automatically reverts to the previous
version.

**Will my favorite Windows app work?** Check `docs/COMPAT-WIN32.md`. The
v1.0 goal is >3000 verified WineHQ apps.

**ARM64 (Raspberry Pi, Snapdragon)?** In development (Phase 6). The kernel
already builds for aarch64; the ISO comes in later releases.

**Does JarWinX need internet?** No. Models run locally through the
`winx-models` runtime. Everything keeps working offline.

**Can I encrypt the disk?** Yes. The installer offers **optional LUKS2
encryption** of the system partition; you are prompted for a passphrase at
every boot.

**Does the assistant learn on its own?** Not without your permission.
Self-learning is **supervised and opt-in**: nothing is auto-applied, every
improvement requires human approval.

**Is it free software?** Yes: all project code is MIT and dependencies are
OSI-licensed only (ADR-0008). Wine is LGPL 2.1.

**Where do I report a security issue?** See `SECURITY.md` (private issue;
do not disclose details before the fix).
