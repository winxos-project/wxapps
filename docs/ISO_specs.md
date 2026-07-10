# ISO_specs.md — Especificaciones de ISOs WinX

Este documento describe las variantes oficiales de imágenes ISO de WinX, sus objetivos, público y el conjunto mínimo de componentes que debe incluir cada una. Todas las ISOs cumplen los principios de privacidad, reproducibilidad y multi-arquitectura (x86-64 y ARM64).

---

## 1. WinX Basic

**Objetivo:** Entorno mínimo, sin GUI, solo consola y herramientas esenciales. Ideal para servidores, automatización, o usuarios avanzados que desean personalizar desde cero.

**Incluye:**
- Kernel WinX + WinX-NT (Tier 0)
- Userspace base (Tier 1): ntdll, kernel32, user32, winxos-init, winx-libc, csrss, cmd, winxos-pkg, winxos-update, winxos-installer (solo TUI)
- Servicios SCM básicos: EventLog, RpcSs, Schedule, WinXFirewall (backend), Themes, Audiosrv, WinXUpdate
- Herramientas CLI: PowerShell 7, Git, OpenSSH, Syncthing, Zabbix Agent
- Sin entorno gráfico, sin apps GUI

---

## 2. WinX Desktop

**Objetivo:** Experiencia de escritorio completa, lista para uso general, con GUI, apps esenciales, IA local y navegador.

**Incluye:**
- Todo lo de Basic
- Desktop (Tier 2): WinX Compositor (Wayland), WinX Shell, WinX Settings, JarWinX Files, winx-terminal, Task Manager, applets (Notepad, Calc, Paint, Regedit, WordPad, Character Map, Snipping Tool)
- WinX Store GUI, WinX Privacy Firewall GUI
- Servicios Tier 3: JarWinX Shell, winx-models (runtime LLM llama.cpp + modelos Qwen2.5 0.5B/1.5B horneados), WinX Speech, WinX-JR (JS Runtime)
- Firefox ESR como navegador
- LibreOffice, MarkText, Thunderbird, KeePassXC, VLC, GIMP, Inkscape, Krita, OBS Studio
- JarWinX Tweaks, OpenCode Agents

---

## 3. WinX Workstation

**Objetivo:** Estación de trabajo avanzada, incluye TODO el catálogo oficial de aplicaciones y servicios WinX, orientada a usuarios profesionales, creativos y desarrolladores.

**Incluye:**
- Todo lo de Desktop
- TODOS los addons Tier 4 del catálogo oficial: VSCodium, LibreOffice, MarkText, JarWinX Tweaks, OpenCode Agents, Wireshark, Zabbix Agent, Firefox ESR, GIMP, Inkscape, Krita, OBS Studio, VLC, Thunderbird, KeePassXC, Syncthing, PowerShell 7, Git, OpenSSH
- Apps .wxapp de ejemplo: WinX Notes, Clipboard Manager, Quick Launcher
- Servicios Tier 3 avanzados: JarWinX Meet, JarWinX Flow, JarWinX Mesh, JarWinX Server (según disponibilidad)
- SDKs y librerías de desarrollo WinX

---

## 4. WinX Server

**Objetivo:** Uso en servidores, cloud, virtualización y despliegues headless. Sin GUI, optimizado para rendimiento y seguridad.

**Incluye:**
- Kernel WinX + WinX-NT (Tier 0)
- Userspace base (Tier 1) + servicios SCM
- Herramientas CLI: PowerShell 7, Git, OpenSSH, Syncthing, Zabbix Agent
- winxos-pkg, winxos-update, winxos-installer (TUI)
- Sin entorno gráfico, sin apps GUI, sin servicios IA
- Opcional: herramientas de monitorización y backup

---

**Notas:**
- Todas las ISOs pueden instalar paquetes adicionales vía WinX Store (`winxos-pkg`).
- La ISO Workstation es la más completa y sirve como referencia para validación de compatibilidad.
- Las variantes Desktop y Workstation pueden coexistir en el mismo host mediante instalaciones personalizadas.
- **Nombres de fichero ISO**: en pipelines de CI y en el roadmap de desarrollo ([05_ISO_v1_MVP.md](05_ISO_v1_MVP.md)) se usan los slugs kebab `basic`, `desktop`, `workstation`, `server` como sufijo, p.ej. `winx-1.0_x86_64-desktop.iso`. Las builds de desarrollo previas a v1.0 usan `minimal`, `desktop`, `full` como nombres internos de milestone. Ver [ADR-0047](decisions/ADR-0047-dual-iso-pipeline.md).
