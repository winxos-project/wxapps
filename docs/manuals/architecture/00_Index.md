# Arquitectura WinX — Índice

> Este directorio contiene la documentación de arquitectura de WinX OS, dividida por capas del sistema (tiers) y aspectos transversales.
>
> **Regla de precedencia**: los ADRs en `docs/decisions/` tienen prioridad sobre cualquier descripción en estos documentos. En caso de contradicción, el ADR prevalece.

---

## Documentos de arquitectura

| Documento | Contenido |
| --- | --- |
| [Arquitectura_WinX_OS.md](Arquitectura_WinX_OS.md) | Documento maestro — visión completa del sistema |
| [Tier0_Kernel.md](Tier0_Kernel.md) | Tier 0: HAL, Linux fork, WinX-NT, AKI |
| [Tier1_Base.md](Tier1_Base.md) | Tier 1: winxos-init, DLLs Win32, winx-libc, winxos-pkg, winx-cmd |
| [Tier2_Desktop.md](Tier2_Desktop.md) | Tier 2: compositor, Settings, JarWinX Files, winx-terminal, applets |
| [Tier3_Servicios.md](Tier3_Servicios.md) | Tier 3: JarWinX Shell, winx-speech, WinX-JR, JarWinX Server, JarWinX Meet |
| [Tier4_Addons.md](Tier4_Addons.md) | Tier 4: paquetes .wxpkg, catálogo oficial |
| [Transversal.md](Transversal.md) | Multi-arch, privacidad, build, IPC, cadena de boot, estado del proyecto |
| [x86-64.md](x86-64.md) | Especificaciones de la arquitectura x86-64 (Intel/AMD) |
| [aarch64.md](aarch64.md) | Especificaciones de la arquitectura aarch64 (ARM64) |

---

## Diagrama de capas

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  HARDWARE:  x86-64 (Intel/AMD)  ·  aarch64 (Apple Silicon, Ampere…)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 0 — KERNEL (Ring 0)
  ┌─────────────────────────────────────────────────────────────┐
  │  HAL  (hal/x86_64 · hal/aarch64)                           │
  │  Linux 6.18.1 LTS fork — scheduler, VFS, drivers, IPC        │
  │  WinX-NT — PM · MM · IO · OB · CM · SE/SRM                 │
  │  AKI (`winx-akid`, daemon userspace, ADR-0071) — MCP Broker, 43 tools              │
  └─────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 1 — SISTEMA BASE (Ring 3, sin GUI)
  ┌─────────────────────────────────────────────────────────────┐
  │  winxos-init (PID 1) · lsass · services.exe · csrss          │
  │  winx-libc (glibc 2.40 fork)                               │
  │  ntdll.dll · kernel32 · user32 · gdi32 · advapi32          │
  │  winx-cmd · winxos-pkg · winxos-update · winxos-installer        │
  └─────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 2 — DESKTOP (Wayland, esencial)
  ┌─────────────────────────────────────────────────────────────┐
  │  winxos-compositor (greenfield C / wlroots 0.20.x + SceneFX 0.5)    │
  │  winx-uxtheme · Open-Shell (menú inicio + taskbar)         │
  │  WinX Settings · JarWinX Files · winx-terminal               │
  │  WinX Task Manager · applets (notepad, calc, regedit…)     │
  └─────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 3 — SERVICIOS (daemons opcionales, no bloquean boot)
  ┌─────────────────────────────────────────────────────────────┐
  │  jarwinx-shell · winx-speech (whisper.cpp + Piper)           │
  │  winx-jr (WinX-JR, Bun fork) — runtime .wxapp             │
  │  jarwinx-serverd (JarWinX Server, acceso web remoto)           │
  │  jarwinx-meetd · jarwinx-mesh · winx-firewall-gui              │
  └─────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  TIER 4 — ADDONS (.wxpkg instalables, fuera de ISO base)
  ┌─────────────────────────────────────────────────────────────┐
  │  VSCodium · LibreOffice · Firefox ESR · GIMP · Krita       │
  │  JarWinX Tweaks · OBS Studio · VLC · Thunderbird …           │
  └─────────────────────────────────────────────────────────────┘
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

**Regla de oro**: `Tier N` puede depender de tiers `0..N-1`. Jamás al revés.

---

## ADRs de referencia por tier

| Tier | ADRs principales |
| --- | --- |
| Transversal | [ADR-0001](../../decisions/ADR-0001-four-tier-separation.md) · [ADR-0002](../../decisions/ADR-0002-multi-architecture.md) · [ADR-0003](../../decisions/ADR-0003-privacy-by-design.md) · [ADR-0045](../../decisions/ADR-0045-reproducible-builds-and-signing.md) · [ADR-0004](../../decisions/ADR-0004-license-and-osi-only-dependencies.md) |
| Tier 0 | [ADR-0009](../../decisions/ADR-0009-linux-base-and-winx-nt.md) · [ADR-0010](../../decisions/ADR-0010-aki-mcp-broker-tier0.md) · [ADR-0021](../../decisions/ADR-0021-libc-glibc-vs-musl.md) |
| Tier 1 | [ADR-0019](../../decisions/ADR-0019-ntdll-fork-strategy.md) · [ADR-0020](../../decisions/ADR-0020-win32-dlls-fork-strategy.md) |
| Tier 2 | [ADR-0026](../../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md) · [ADR-0027](../../decisions/ADR-0027-winx-motion-graphics-language.md) · [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md) |
| Tier 3 | [ADR-0035](../../decisions/ADR-0035-bun-as-winx-jr-runtime.md) · [ADR-0034](../../decisions/ADR-0034-jarwinx-meet.md) · [ADR-0007](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md) · [ADR-0038](../../decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md) · [ADR-0036](../../decisions/ADR-0036-jarwinx-flow-nocode-engine.md) · [ADR-0037](../../decisions/ADR-0037-jarwinx-server-remote-browser-access.md) |
| Tier 4 | [ADR-0044](../../decisions/ADR-0044-store-and-update-server.md) |
| Build / ISO | [ADR-0047](../../decisions/ADR-0047-dual-iso-pipeline.md) |
| Filesystem | [ADR-0011](../../decisions/ADR-0011-filesystem-virtual-namespace.md) |
| Naming | [ADR-0007](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md) |
