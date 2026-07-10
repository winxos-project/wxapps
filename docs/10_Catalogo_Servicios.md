# 10 — Catálogo unificado de servicios, aplicaciones y componentes WinX

> **Propósito**: punto único de verdad con **todos** los componentes del ecosistema WinX (servicios, daemons, librerías, aplicaciones GUI/CLI, SDKs, runtimes, addons e infraestructura externa) clasificados por **tier**, con nombre canónico,
> descripción breve, lenguaje y origen (desarrollo propio o fork upstream + licencia).
> 
> Este documento es **derivado**: cada entrada apunta al documento maestro
> (01–09 + ADRs) donde se describe en profundidad. Si hay discrepancia entre este catálogo y un documento maestro, **el documento maestro prevalece** y este catálogo se actualiza.

## 0. TL;DR

- **5 tiers** internos + **1 grupo externo** (infraestructura VPS).
- Convención de nombres unificada:
  - Binarios / paquetes / rutas: `kebab-case` (`jarwinx-shell`, `winxos-pkg`).
  - Display / UI: `PascalCase` con espacios (`JarWinX Shell`, `WinX Pkg`).
  - Símbolos en código: `snake_case` (Rust) o `camelCase` (TS) según lenguaje.
- Cualquier componente nuevo debe **añadirse a este catálogo en la misma PR**
  que lo introduce en su documento maestro.

## 1. Leyenda

| Columna         | Significado                                                                                |
| --------------- | ------------------------------------------------------------------------------------------ |
| **Componente**  | Nombre canónico (binario / paquete / módulo).                                              |
| **Display**     | Nombre mostrado al usuario en UI / documentación.                                          |
| **Tipo**        | kernel · módulo · daemon · dll · cli · gui · sdk · runtime · `.wxapp` · `.wxpkg` · backend |
| **Lenguaje**    | Lenguaje primario de implementación.                                                       |
| **Origen**      | `propio` (desarrollo WinX) o `fork: <upstream> (<licencia>)`.                              |
| **Estado v1.0** | ✅ incluido · 🟡 planificado · 🔵 propuesta pre-ADR · ❌ excluido.                           |
| **Doc maestro** | Documento donde se detalla.                                                                |

---

## 2. Tier 0 — Kernel y subsistema NT

| Componente    | Display                       | Tipo          | Lenguaje | Origen                                      | Estado | Doc                                                        |
| ------------- | ----------------------------- | ------------- | -------- | ------------------------------------------- | ------ | ---------------------------------------------------------- |
| `linux-fork`  | Linux 6.18.1 LTS (WinX)       | kernel        | C        | fork: Linux 6.18.1 LTS (GPL-2.0)            | ✅      | [01 §1](01_Arquitectura_Kernel.md)                         |
| `hal`         | HAL multi-arch                | módulo kernel | C + ASM  | propio (refs ReactOS HAL, GPL-2.0)          | ✅      | [01 §2](01_Arquitectura_Kernel.md)                         |
| `winx-nt`     | WinX-NT Subsystem             | módulo kernel | C        | fork clean-room: ReactOS ntoskrnl (GPL-2.0) | ✅      | [01 §3](01_Arquitectura_Kernel.md), [ADR-0004](decisions/) |
| `winx-nt-pm`  | NT Process Manager            | submódulo     | C        | propio                                      | ✅      | [01 §3.1](01_Arquitectura_Kernel.md)                       |
| `winx-nt-mm`  | NT Memory Manager             | submódulo     | C        | propio                                      | ✅      | [01 §3.2](01_Arquitectura_Kernel.md)                       |
| `winx-nt-io`  | NT I/O Manager                | submódulo     | C        | propio                                      | ✅      | [01 §3.3](01_Arquitectura_Kernel.md)                       |
| `winx-nt-ob`  | NT Object Manager             | submódulo     | C        | propio                                      | ✅      | [01 §3.4](01_Arquitectura_Kernel.md)                       |
| `winx-nt-rm`  | NT Registry Manager           | submódulo     | C        | propio                                      | ✅      | [01 §3.5](01_Arquitectura_Kernel.md)                       |
| `winx-nt-srm` | NT Security Reference Monitor | submódulo     | C        | propio                                      | ✅      | [01 §3.6](01_Arquitectura_Kernel.md)                       |
| `aki`         | AKI · AI Kernel Interface     | módulo kernel | Rust     | propio (impl. MCP, MIT)                     | ✅      | [01 §4](01_Arquitectura_Kernel.md), [ADR-0005](decisions/) |

---

## 3. Tier 1 — Sistema base (userspace mínimo)

### 3.1 Boot y supervisión

| Componente    | Display                  | Tipo   | Lenguaje | Origen                                                     | Estado | Doc                           |
| ------------- | ------------------------ | ------ | -------- | ---------------------------------------------------------- | ------ | ----------------------------- |
| `winxos-init` | WinX Init (PID 1)        | daemon | Rust     | propio                                                     | ✅      | [02 §2](02_Sistema_Base.md)   |
| `lsass`       | Local Security Authority | daemon | C++      | propio                                                     | ✅      | [02 §2](02_Sistema_Base.md)   |
| `services`    | Service Control Manager  | daemon | Rust     | propio                                                     | ✅      | [02 §9](02_Sistema_Base.md)   |
| `csrss`       | Client/Server Runtime SS | daemon | C++      | fork: Wine wineserver + ReactOS csrss (LGPL-2.1 / GPL-2.0) | ✅      | [02 §2,3](02_Sistema_Base.md) |

### 3.2 Runtime y DLLs Win32

| Componente     | Display                            | Tipo     | Lenguaje | Origen                                    | Estado | Doc                                |
| -------------- | ---------------------------------- | -------- | -------- | ----------------------------------------- | ------ | ---------------------------------- |
| `winx-libc`    | WinX libc                          | librería | C        | fork: glibc 2.40 (LGPL-2.1+)              | ✅      | [02 §4](02_Sistema_Base.md)        |
| `ntdll.dll`    | NTDLL                              | dll      | C + ASM  | fork: Wine + ReactOS (LGPL-2.1 / GPL-2.0) | ✅      | [02 §3](02_Sistema_Base.md)        |
| `kernel32.dll` | Win32 base API                     | dll      | C        | fork: Wine 11 (LGPL-2.1)                  | ✅      | [02 §3](02_Sistema_Base.md)        |
| `user32.dll`   | Win32 UI primitives                | dll      | C        | fork: Wine 11 (LGPL-2.1)                  | ✅      | [02 §3](02_Sistema_Base.md)        |
| `gdi32.dll`    | Win32 GDI                          | dll      | C        | fork: Wine 11 (LGPL-2.1)                  | ✅      | [02 §3](02_Sistema_Base.md)        |
| `advapi32.dll` | Win32 Adv API (registry, SCM, SRM) | dll      | C        | fork: Wine 11 (LGPL-2.1)                  | ✅      | [02 §3](02_Sistema_Base.md)        |
| `ole32.dll`    | COM in-proc                        | dll      | C        | fork: Wine 11 (LGPL-2.1)                  | ✅      | [02 §3](02_Sistema_Base.md)        |
| `uxtheme.dll`  | UxTheme engine                     | dll      | C        | fork: ReactOS uxtheme (GPL-2.0)           | ✅      | [03 §2](03_Desktop_y_Servicios.md) |

### 3.3 CLI y herramientas base

| Componente         | Display                         | Tipo         | Lenguaje                                      | Origen                      | Estado | Doc                                                             |
| ------------------ | ------------------------------- | ------------ | --------------------------------------------- | --------------------------- | ------ | --------------------------------------------------------------- |
| `winx-cmd`         | Command Prompt                  | cli          | C++                                           | fork: ReactOS cmd (GPL-2.0) | ✅      | [02 §6](02_Sistema_Base.md)                                     |
| `winxos-pkg`       | Package Manager (cliente Store) | cli          | Rust                                          | propio                      | ✅      | [02 §5](02_Sistema_Base.md)                                     |
| `winxos-update`    | System Update client            | cli + daemon | Rust                                          | propio                      | ✅      | [02 §2](02_Sistema_Base.md), [07 §5](07_WinX_StoreAndUpdate.md) |
| `winxos-installer` | WinX Installer (TUI + GUI web)  | cli/gui      | Rust (ratatui) + React+MUI/TS (sobre winx-jr) | propio                      | ✅      | [02 §7](02_Sistema_Base.md)                                     |

### 3.4 Servicios del SCM (binarios dentro de `services`)

| Servicio       | Display             | Función                           | Estado |
| -------------- | ------------------- | --------------------------------- | ------ |
| `EventLog`     | Event Log           | Registro de eventos NT-style      | ✅      |
| `RpcSs`        | RPC Endpoint Mapper | Soporte RPC inter-procesos        | ✅      |
| `Schedule`     | Task Scheduler      | Tareas programadas                | ✅      |
| `WinXFirewall` | Firewall backend    | Motor nftables; GUI en Tier 3     | ✅      |
| `Themes`       | Theme service       | Carga `.msstyles`                 | ✅      |
| `Audiosrv`     | Audio service       | Bridge a PipeWire                 | ✅      |
| `WinXUpdate`   | System Update       | Envoltorio SCM de `winxos-update` | ✅      |

---

## 4. Tier 2 — Escritorio (GUI esencial)

| Componente          | Display                     | Tipo                          | Lenguaje   | Origen                                           | Estado | Doc                                 |
| ------------------- | --------------------------- | ----------------------------- | ---------- | ------------------------------------------------ | ------ | ----------------------------------- |
| `winxos-compositor` | WinX Compositor             | daemon Wayland                | C          | propio (sobre wlroots 0.20.x + SceneFX 0.5, MIT) | ✅      | [03 §1](03_Desktop_y_Servicios.md)  |
| `winx-shell`        | Open-Shell + WinX Shell     | shell desktop                 | C++        | fork: Open-Shell (MIT)                           | ✅      | [03 §3](03_Desktop_y_Servicios.md)  |
| `winxos-settings`   | WinX Settings               | gui (React+MUI sobre winx-jr) | TypeScript | propio (ADR-0032)                                | ✅      | [03 §4](03_Desktop_y_Servicios.md)  |
| `jarwinx-files`     | JarWinX Files               | gui (React+MUI sobre winx-jr) | TypeScript | propio (ADR-0034)                                | ✅      | [03 §5](03_Desktop_y_Servicios.md)  |
| `winx-terminal`     | WinX Terminal               | gui (React+MUI+xterm.js)      | TypeScript | propio (ADR-0059; retira fork foot)              | ✅      | [03 §6](03_Desktop_y_Servicios.md)  |
| `winx-taskmgr`      | WinX Task Manager           | gui (React+MUI sobre winx-jr) | TypeScript | propio                                           | ✅      | [03 §7](03_Desktop_y_Servicios.md)  |
| `notepad`           | Notepad                     | gui applet                    | C          | fork: ReactOS notepad (GPL-2.0)                  | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `calc`              | Calculator                  | gui applet                    | C          | fork: ReactOS calc (GPL-2.0)                     | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `mspaint`           | Paint                       | gui applet                    | C          | fork: ReactOS mspaint (GPL-2.0)                  | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `regedit`           | Registry Editor             | gui applet                    | C          | fork: ReactOS regedit (GPL-2.0)                  | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `wordpad`           | WordPad                     | gui applet                    | C          | fork: ReactOS wordpad (GPL-2.0)                  | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `winx-charmap`      | Character Map               | gui applet (React+MUI)        | TypeScript | propio (apps/winx-applets/src/charmap)           | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `winx-snipping`     | Snipping Tool               | gui applet (React+MUI)        | TypeScript | propio (apps/winx-applets/src/snipping)          | ✅      | [03 §8](03_Desktop_y_Servicios.md)  |
| `winxos-store-gui`  | WinX Store (GUI)            | gui (React+MUI sobre winx-jr) | TypeScript | propio (ADR-0028)                                | 🟡     | [03 §13](03_Desktop_y_Servicios.md) |
| `winx-firewall-gui` | WinX Privacy Firewall (GUI) | gui (React+MUI sobre winx-jr) | TypeScript | propio                                           | ✅      | [03 §12](03_Desktop_y_Servicios.md) |

### 4.1 Apps nativas del catálogo — nativización (ADR-0078)

> Resultado de [`docs/NATIVIZACION.md`](NATIVIZACION.md) bajo el ADR paraguas
> [ADR-0078](decisions/ADR-0078-catalog-nativization-strategy.md): recrear apps
> upstream como nativas WinXOS (`.wxapp` React+MUI+Glass y/o núcleo **Rust**) para
> ganar integración AKI/MCP + Glass DS y quitar copyleft/Electron del Store. Toda
> app publica tools AKI (MCP-first, P4). Scaffolds en `apps/winx-*`; el **motor**
> (cripto, códecs, core de sync/VPN, servidores) se conserva upstream (§6 NATIVIZACION).

| Componente                       | Display         | Tipo                   | Lenguaje   | Origen (convierte)                      | Estado  | Doc                                                           |
| -------------------------------- | --------------- | ---------------------- | ---------- | --------------------------------------- | ------- | ------------------------------------------------------------- |
| `winx-vault`                     | WinX Vault      | gui + núcleo (KDBX)    | Rust + TS  | propio (KeePassXC; quita GPL)           | 🟡 v1.1 | [ADR-0079](decisions/ADR-0079-winx-vault-password-manager.md) |
| `winx-vpn`                       | WinX VPN        | gui + sidecar          | Rust + TS  | propio (GUI WireGuard; quita GPL)       | 🟡 v1.1 | [ADR-0080](decisions/ADR-0080-winx-vpn-wireguard-gui.md)      |
| `winx-api`                       | WinX API Client | gui (`.wxapp`)         | TypeScript | propio (Postman → OSI)                  | 🟡 v1.1 | [ADR-0081](decisions/ADR-0081-winx-api-rest-client.md)        |
| `winx-git`                       | WinX Git        | gui + núcleo (git2)    | Rust + TS  | propio (GUI Git sobre libgit2)          | 🟡 v1.1 | [ADR-0082](decisions/ADR-0082-winx-git-gui.md)                |
| `winx-sync` / `winx-syncd`       | WinX Sync       | gui + daemon           | TS + Rust  | propio (UI Syncthing; core upstream)    | 🟡 v1.1 | [ADR-0083](decisions/ADR-0083-winx-sync-syncthing-ui.md)      |
| `winx-crea`                      | WinX Crea       | gui (Monaco)           | TypeScript | propio (VSCodium-lite, sin Electron)    | 🟡 v1.x | [NATIVIZACION §3.2](NATIVIZACION.md)                          |
| `winx-containers`                | WinX Containers | gui + sidecar          | Rust + TS  | propio (UI podman)                      | 🟡 v1.x | [NATIVIZACION §3.2](NATIVIZACION.md)                          |
| `winx-media`                     | WinX Media      | gui + sidecar (libVLC) | Rust + TS  | propio (reproductor ligero)             | 🟡 v1.x | [NATIVIZACION §3.3](NATIVIZACION.md)                          |
| `winx-metrics`                   | WinX Metrics    | gui + agente           | Rust + TS  | propio (Zabbix; quita AGPL)             | 🟡 v1.x | [NATIVIZACION §3.4](NATIVIZACION.md)                          |
| `winx-crypt`                     | WinX Crypt      | gui + sidecar (LUKS)   | Rust + TS  | propio (cifrado nativo, ADR-0024)       | 🟡 v1.x | [NATIVIZACION §3.4](NATIVIZACION.md)                          |
| `winx-shares`                    | WinX Shares     | gui + sidecar          | Rust + TS  | propio (config Samba)                   | 🟡 v1.x | [NATIVIZACION §3.5](NATIVIZACION.md)                          |
| `winx-cloud` / `winx-cloud-sync` | WinX Cloud      | gui + sidecar          | Rust + TS  | propio (cliente Nextcloud / rclone)     | 🟡 v1.x | [NATIVIZACION §3.5](NATIVIZACION.md)                          |
| `winx-docview`                   | WinX DocView    | gui (pdf.js)           | TypeScript | propio (visor ofimático ligero)         | 🟡 v1.x | [NATIVIZACION §3.1](NATIVIZACION.md)                          |
| `winx-mail`                      | WinX Mail       | gui + núcleo (IMAP)    | Rust + TS  | propio (clase Thunderbird)              | 🟡 v2.0 | [NATIVIZACION §3.1](NATIVIZACION.md)                          |
| `winx-recall`                    | WinX Recall     | gui + núcleo (consent) | Rust + TS  | propio (screenpipe; privacidad)         | 🟡 v2.0 | [NATIVIZACION §3.5](NATIVIZACION.md)                          |
| applets `.wxapp`                 | Applets nativos | gui applets            | TypeScript | propio (de-fork ReactOS notepad/calc/…) | 🟡 v1.x | [ADR-0084](decisions/ADR-0084-reactos-applets-defork.md)      |

---

### 4.2 WinX-Browser — navegador web nativo (ADR-0102)

> Componentes del **navegador web nativo** ([ADR-0102](decisions/ADR-0102-web-browser-engine.md), aceptado 2026-07-10).
> Motor Chromium (Blink+V8) vía CEF, distribuido como componente **compartido** a nivel de sistema (modelo evergreen);
> shell `.wxapp` delgado en Tier 2; superficie CDP mediada por AKI (grupo `browser.*`, K0/K1/K2).
> Tier por componente en la columna Tipo. Todos 🟡 planificados: la promoción a ✅ requiere la
> integración LEP/ZPM (ADR-0091) de la capa de almacenamiento (gate `zero-plaintext`, M3).

| Componente | Display | Tipo | Lenguaje | Origen | Estado | Doc |
| --- | --- | --- | --- | --- | --- | --- |
| `winxos-web-engine` | WinX Web Engine | servicio compartido (Tier 1) | Rust + C++ | fork: Chromium vía CEF (BSD-3-Clause) | 🟡 | [ADR-0102](decisions/ADR-0102-web-browser-engine.md) |
| `winx-browser` | WinX Browser | `.wxapp` (Tier 2) | Rust + React+MUI | propio | 🟡 | [ADR-0102](decisions/ADR-0102-web-browser-engine.md) |
| `@winxos/browser` | WinX Browser (meta/API) | sdk (Tier 2) | TypeScript | propio | 🟡 | [ADR-0102](decisions/ADR-0102-web-browser-engine.md) |
| `winxos-browser-akid` | WinX Browser AKI Adapter | daemon/adaptador (Tier 3) | Rust | propio | 🟡 | [ADR-0102 · D2](decisions/ADR-0102-web-browser-engine.md) |
| `@winxos/glass-chrome` | WinX Browser Glass Chrome | sdk UI (Tier 2) | TypeScript | propio (sobre `@winxos/ui`) | 🟡 | [ADR-0102](decisions/ADR-0102-web-browser-engine.md) |

- **`winxos-web-engine`** (Tier 1, **núcleo**) — motor de render + red + almacenamiento, distribuido y firmado por WinXOS (evergreen, no por el SO ni por terceros). Reutilizable por otros `.wxapp` con contenido web. La capa de almacenamiento se interpone con `winxos-crypto-provider` ([ADR-0091](decisions/archive/ADR-0091_CryptoPolicy_WinXOS.md)): cifrado transparente y ZPM; **prohibido estado sensible en claro**. TLS híbrido post-cuántico (X25519MLKEM768) por defecto.
- **`winx-browser`** (Tier 2) — shell `.wxapp` con UI Glass (pestañas, barra, ajustes), gestor de sesión y recuperación. Cliente del motor compartido. Funciona en modo degradado si AKI no está disponible.
- **`winxos-browser-akid`** (Tier 3) — traduce CDP a tools AKI `browser.*` con consentimiento, allowlist y auditoría. Es la base de D2 en el navegador. Sujeto a K0/K1/K2.

**Grupo AKI `browser.*`** (nuevo — provisto por `winxos-browser-akid`; alta efectiva en el catálogo AKI en M4, acción derivada de ADR-0102)

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `browser.read_dom` | K0 | `winxos-browser-akid` | Árbol DOM/accesibilidad de la pestaña activa |
| `browser.snapshot` | K0 | `winxos-browser-akid` | Captura/estado de la pestaña (título, URL, screenshot) |
| `browser.tab.list` | K0 | `winxos-browser-akid` | Enumera pestañas activas y su estado |
| `browser.navigate` | K1 | `winxos-browser-akid` | Navega a una URL (sujeto a allowlist) |
| `browser.click` | K1 | `winxos-browser-akid` | Acciona un elemento identificado |
| `browser.fill` | K1 | `winxos-browser-akid` | Escribe en un campo no sensible |
| `browser.submit` | K2 | `winxos-browser-akid` | Envía formularios / acciones irreversibles; requiere consentimiento |

> **Seguridad (D2 ↔ almacenamiento):** leer la web (K0) ≠ interactuar (K1) ≠ acciones irreversibles (K2). Toda acción K1+ queda auditada. El puente CDP nunca se expone crudo ni a red: solo a través de AKI.

---

## 5. Tier 3 — Servicios opcionales (daemons opt-in)

| Componente          | Display                      | Tipo                | Lenguaje              | Origen                                           | Estado                | Doc                                                                                                   |
| ------------------- | ---------------------------- | ------------------- | --------------------- | ------------------------------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------- |
| `jarwinx-shell`     | JarWinX Shell                | daemon + cli        | TS + Rust             | fork: opencode (MIT)                             | ✅                     | [03 §9](03_Desktop_y_Servicios.md)                                                                    |
| `winx-models`       | WinX Models (runtime LLM)    | daemon + cli        | C/C++ + Python        | fork: llama.cpp (MIT) + shim propio              | ✅                     | [03 §9](03_Desktop_y_Servicios.md)                                                                    |
| `winx-speech`       | WinX Speech                  | daemon (STT/TTS)    | Rust                  | propio (deps: whisper.cpp, eSpeak-ng out-of-box, Piper opcional) | ✅     | [03 §10](03_Desktop_y_Servicios.md)                                                                   |
| `winx-jr`           | WinX JS Runtime              | runtime             | Rust + Zig + C++      | fork: Bun (MIT) + JavaScriptCore (LGPL-2.1, dyn) | ✅                     | [03 §11](03_Desktop_y_Servicios.md), [ADR-0006](decisions/)                                           |
| `jarwinx-meetd`     | JarWinX Meet (daemon)        | daemon              | Rust                  | propio (clean-room ref. project-raven, MIT)      | 🟡 v1.2               | [03 §14](03_Desktop_y_Servicios.md), [ADR-0010](decisions/)                                           |
| `jarwinx-meet`      | JarWinX Meet (UI)            | `.wxapp`            | React + MUI           | propio                                           | 🟡 v1.2               | [03 §14](03_Desktop_y_Servicios.md)                                                                   |
| `jarwinx-meshd`     | JarWinX Mesh                 | daemon (mTLS+Noise) | Rust                  | propio                                           | 🔵 v1.3               | [08](08_InterWinX_com.md)                                                                             |
| `jarwinx-mesh-cli`  | JarWinX Mesh CLI             | cli                 | Rust                  | propio                                           | 🔵 v1.3               | [08 §10](08_InterWinX_com.md)                                                                         |
| `jarwinx-flowd`     | JarWinX Flow (daemon)        | daemon              | Rust                  | propio                                           | 🔵 v1.1 → 1.0 en v1.5 | [04 §2.7](04_Aplicaciones_Addons.md), [ADR-0036](decisions/ADR-0036-jarwinx-flow-nocode-engine.md)    |
| `jarwinx-flow-ui`   | JarWinX Flow (UI)            | `.wxapp`            | React + MUI + @xyflow | propio                                           | 🔵 v1.1               | [04 §2.7](04_Aplicaciones_Addons.md), [ADR-0036](decisions/ADR-0036-jarwinx-flow-nocode-engine.md)    |
| `jarwinx-serverd`   | JarWinX Server (daemon HTTP) | daemon              | Rust (Axum)           | propio                                           | 🔵 v1.3               | [09](09_JarWinX_Server.md), [ADR-0037](decisions/ADR-0037-jarwinx-server-remote-browser-access.md)    |
| `jarwinx-web-shell` | JarWinX Web Shell            | `.wxapp` web        | React + MUI           | propio                                           | 🔵 v1.3               | [09 §4](09_JarWinX_Server.md), [ADR-0037](decisions/ADR-0037-jarwinx-server-remote-browser-access.md) |

---

### 5.1 Tier 3 — Servicios de Criptografía y Comunicaciones Seguras (ADR-0091)

> Nuevos servicios registrados per **ADR-0091** (Layered Encryption Policy — LEP v1.0).
> Cumplen el requisito de **registro previo** al inicio de desarrollo. Naming alineado
> con el scope `@winxos/*` (migración en curso) y la familia `winxos-*`.

| Componente                 | Display                | Tipo                        | Lenguaje          | Origen                                    | Estado | Doc                                                   |
| -------------------------- | ---------------------- | --------------------------- | ----------------- | ----------------------------------------- | ------ | ----------------------------------------------------- |
| `winxos-veracrypt-service` | WinX VeraCrypt Service | daemon + módulo kernel      | C + Rust          | fork: VeraCrypt 1.26.29 (Apache-2.0)      | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |
| `@winxos/signal-protocol`  | WinX Signal Protocol   | sdk (librería)              | Rust + TypeScript | fork: libsignal (AGPLv3 → wrapper MIT)    | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |
| `@winxos/simplex-adapter`  | WinX SimpleX Adapter   | sdk (librería)              | TypeScript + Rust | fork: SimpleX Chat (AGPLv3 → wrapper MIT) | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |
| `winxos-crypto-provider`   | WinX Crypto Provider   | sdk (librería, transversal) | Rust              | propio (interfaz crypto-agility, MIT)     | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |

- **`winxos-veracrypt-service`** (Tier 1/2) — integra VeraCrypt 1.26.29 como motor de cifrado de volúmenes; expone `vault.volume.*`. Incluye `veracrypt-daemon.service`, `winx-vault-bridge.so`, plugin de `jarwinx-files` (VCVolumeProvider + VCMountDialog) y módulo kernel `veracrypt.ko`. Cifra `$HOME` en el **ZPM Nivel 2**; cascadas AES+Serpent+Twofish y volúmenes ocultos.
- **`@winxos/signal-protocol`** (Tier 3) — wrapper de `libsignal`; PQXDH (ML-KEM-1024 + X25519) + Triple Ratchet SPQR (~40 B/msg). Bindings Node.js + WASM; `ALIAProviderAdapter`; Sealed Sender.
- **`@winxos/simplex-adapter`** (Tier 3) — mensajería sin identificadores (SimpleX), enlaces de un solo uso, Tor opcional. Complementa a Signal para anonimato del remitente.
- **`winxos-crypto-provider`** (Tier 0–4, transversal) — librería central de **crypto-agility**; implementa `WinXCryptoProvider` y lee `/etc/winxos/crypto-policy.json`. **Ningún componente llama a librerías crypto directamente.** Primarios: ML-KEM-1024, ML-DSA-87, AES-256-GCM, Argon2id.

---

### 5.2 Win32-Compat — Theming, puente IA, cripto-FS y sandbox (ADR-0101)

> Componentes de la **capa de diferenciación Win32** ([ADR-0101](Win32-Compat/ADR-0101-win32-compat-differentiation-layer.md)).
> Se montan sobre el substrato (Wine 11 + ejecutivo WinX-NT, [ADR-0086](decisions/ADR-0086-winx-nt-executive-architecture.md)); no lo reimplementan.
> Tier por componente en la columna correspondiente. Todos 🟡 planificados (D3 bloqueado por §8.3 de ADR-0091).

| Componente | Display | Tipo | Lenguaje | Origen | Estado | Doc |
| --- | --- | --- | --- | --- | --- | --- |
| `winxos-win32-decorator` | WinX Win32 Decorator | daemon (SSD, Tier 2) | C + Rust | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `@winxos/uxtheme-shim` | WinX UxTheme Shim | dll/sdk (Tier 1/2) | C | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `winxos-dpi-bridge` | WinX DPI Bridge | servicio (Tier 2) | Rust | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `winxos-uia-bridge` | WinX UIA Bridge | daemon (Tier 1) | Rust | propio | 🟢 D2 (daemon+mock+gate K*; backends AT-SPI/Win32 pendientes) | [ADR-0101 · D2](Win32-Compat/D2_AI_Accessibility_Bridge.md) |
| `@winxos/uia-adapter` | WinX UIA Adapter | sdk (Tier 1/3) | TypeScript + Rust | propio | 🟡 D2 | [ADR-0101 · D2](Win32-Compat/D2_AI_Accessibility_Bridge.md) |
| `winxos-win32-fs-crypto` | WinX Win32 FS Crypto | servicio (Tier 1) | Rust | propio | 🟡 §8.3 (D3) | [ADR-0101 · D3](Win32-Compat/D3_Transparent_Crypto_ZPM.md) |
| `winxos-capability-broker` | WinX Capability Broker | servicio (Tier 0/1) | Rust | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |
| `winxos-win32-sandbox` | WinX Win32 Sandbox | servicio (Tier 1) | Rust | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |
| `@winxos/capability-profile` | WinX Capability Profile | sdk (Tier 1) | TypeScript | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |

- **`winxos-uia-bridge`** (Tier 1, **núcleo**) — implementa el lado servidor UIA/MSAA del subsistema Win32 y lo expone a AKI. Es la base de D2; pilota apps Win32 arbitrarias sin que estas tengan integración. Sujeto a K0/K1/K2.
- **`winxos-win32-fs-crypto`** (Tier 1) — interpone `WinXCryptoProvider` ([ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md)) en la capa FS del subsistema (mapeo `C:\`); cifrado transparente y ZPM para apps legacy. **No se desarrolla hasta §8.3.**
- **`winxos-capability-broker`** + **`winxos-win32-sandbox`** (Tier 0/1) — doble confinamiento: filtro de syscalls NT en el ejecutivo + namespaces/seccomp en kernel. Una app pilotada por D2 sigue confinada por D4.

---

## 6. Tier 4 — Addons (paquetes `.wxpkg` del Store)

### 6.1 Incluidos en catálogo oficial

| Componente        | Display         | Tipo     | Lenguaje       | Origen                          | x86_64 | aarch64    | Doc                                  |
| ----------------- | --------------- | -------- | -------------- | ------------------------------- | ------ | ---------- | ------------------------------------ |
| `vscodium`        | VSCodium        | `.wxpkg` | TS + Electron  | fork: VSCodium (MIT)            | ✅      | ✅          | [04 §2.1](04_Aplicaciones_Addons.md) |
| `libreoffice`     | LibreOffice     | `.wxpkg` | C++ + Python   | upstream (MPL-2.0 / LGPL)       | ✅      | ✅          | [04 §2.2](04_Aplicaciones_Addons.md) |
| `jarwinx-tweaks`  | JarWinX Tweaks  | `.wxpkg` | C++ + Rust     | fork: Microsoft PowerToys (MIT) | ✅      | 🟡 FEX-Emu | [04 §2.3](04_Aplicaciones_Addons.md) |
| `opencode-agents` | OpenCode Agents | `.wxpkg` | TS             | fork: opencode (MIT)            | ✅      | ✅          | [04 §2.4](04_Aplicaciones_Addons.md) |
| `firefox-esr`     | Firefox ESR     | `.wxpkg` | C++ (Gecko)    | upstream (MPL-2.0)              | ✅      | ✅          | [04 §2.5](04_Aplicaciones_Addons.md) |
| `marktext`        | MarkText        | `.wxpkg` | Vue + Electron | upstream (MIT)                  | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `gimp`            | GIMP            | `.wxpkg` | C              | upstream (GPL-3.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `inkscape`        | Inkscape        | `.wxpkg` | C++            | upstream (GPL-3.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `krita`           | Krita           | `.wxpkg` | C++            | upstream (GPL-3.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `obs-studio`      | OBS Studio      | `.wxpkg` | C++            | upstream (GPL-2.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `vlc`             | VLC             | `.wxpkg` | C              | upstream (GPL-2.0 / LGPL)       | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `thunderbird`     | Thunderbird     | `.wxpkg` | C++ (Gecko)    | upstream (MPL-2.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `keepassxc`       | KeePassXC       | `.wxpkg` | C++            | upstream (GPL-2.0+)             | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `syncthing`       | Syncthing       | `.wxpkg` | Go             | upstream (MPL-2.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `powershell`      | PowerShell 7    | `.wxpkg` | C# (.NET)      | upstream (MIT)                  | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `git`             | Git             | `.wxpkg` | C              | upstream (GPL-2.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `openssh`         | OpenSSH         | `.wxpkg` | C              | upstream (BSD)                  | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |
| `wireshark`       | Wireshark       | `.wxpkg` | C              | upstream (GPL-2.0)              | ✅      | ✅          | [04 §2.6](04_Aplicaciones_Addons.md) |
| `zabbix-agent`    | Zabbix Agent    | `.wxpkg` | C              | upstream (GPL-2.0)              | ✅      | ✅          | [04 §1](04_Aplicaciones_Addons.md)   |

### 6.2 Apps `.wxapp` ejemplo (sobre WinX-JR)

| Componente               | Display           | Tipo     | Lenguaje    | Estado  | Doc                                 |
| ------------------------ | ----------------- | -------- | ----------- | ------- | ----------------------------------- |
| `winx-notes`             | WinX Notes        | `.wxapp` | React + MUI | 🟡 v1.1 | [03 §11](03_Desktop_y_Servicios.md) |
| `winx-clipboard-manager` | Clipboard Manager | `.wxapp` | React + MUI | 🟡 v1.1 | [03 §11](03_Desktop_y_Servicios.md) |
| `winx-quick-launcher`    | Quick Launcher    | `.wxapp` | React + MUI | 🟡 v1.1 | [03 §11](03_Desktop_y_Servicios.md) |

### 6.3 Excluidos del catálogo oficial (referencia)

| Componente | Motivo de exclusión              | Alternativa WinX                  |
| ---------- | -------------------------------- | --------------------------------- |
| `nmap`     | Licencia NPSL (no OSI-approved)  | Instalación manual fuera de Store |
| `n8n`      | Sustainable Use License (no OSI) | `jarwinx-flow` (Tier 3, MIT)      |

---

## 7. SDKs y librerías compartidas

| Componente           | Display                          | Tipo     | Lenguaje   | Origen                     | Estado  | Doc                                   |
| -------------------- | -------------------------------- | -------- | ---------- | -------------------------- | ------- | ------------------------------------- |
| `@winxos/desktop`    | Desktop SDK                      | sdk (TS) | TypeScript | propio                     | ✅       | [03 §11](03_Desktop_y_Servicios.md)   |
| `@winxos/aki`        | AKI client SDK                   | sdk (TS) | TypeScript | propio                     | ✅       | [03 §11](03_Desktop_y_Servicios.md)   |
| `@winxos/ui`         | UI primitives (MUI extensions)   | sdk (TS) | TypeScript | propio (sobre MUI v6, MIT) | ✅       | [03 §11.2](03_Desktop_y_Servicios.md) |
| `@winxos/web-bridge` | Web bridge (dual native/browser) | sdk (TS) | TypeScript | propio                     | 🔵 v1.3 | [09 §7](09_JarWinX_Server.md)         |
| `winx-af`            | WinX App Framework               | sdk meta | TypeScript | propio                     | ✅       | [03 §11](03_Desktop_y_Servicios.md)   |

---

### 7.1 SDKs — Extensiones ADR-0091 (criptografía)

| Componente                | Display              | Tipo          | Lenguaje          | Origen                        | Estado | Doc                                                   |
| ------------------------- | -------------------- | ------------- | ----------------- | ----------------------------- | ------ | ----------------------------------------------------- |
| `winxos-crypto-provider`  | WinX Crypto Provider | sdk           | Rust              | propio (MIT)                  | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |
| `@winxos/signal-protocol` | Signal Protocol SDK  | sdk (TS+Rust) | Rust + TypeScript | fork: libsignal (wrapper MIT) | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |
| `@winxos/simplex-adapter` | SimpleX Adapter SDK  | sdk (TS+Rust) | TypeScript + Rust | fork: SimpleX (wrapper MIT)   | 🟡     | [ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md) |

### 7.2 Catálogo AKI — extensión v1.4 (ADR-0091)

> El **core AKI (43 tools v1.2) está congelado (§8.3)** y NO se modifica (ADR-0008/0089).
> **Firma §8.3 de diseño (2026-06-27, [revisión](security/aki-crypto-tools-8.3-review.md))**:
> `crypto.*` (9) + `vault.volume.*` (5) → **grupos aditivos semver-minor** → **catálogo AKI v1.4 (+14)**;
> `messaging.*` (8) → **superficie IPC de `jarwinx-shell`** (`tools.list`/`tools.call`, ADR-0092 §2.3),
> **fuera** del catálogo. El alta efectiva en `syscalls.def`/OpenAPI sigue requiriendo el check §8.3 de
> implementación (diff explícito). Detalle en [ROADMAP-SEGURIDAD.md](ROADMAP-SEGURIDAD.md).

**Grupo `crypto.*`** (nuevo — 9 tools)

| Tool                      | Nivel | Proveedor                | Descripción                        |
| ------------------------- | ----- | ------------------------ | ---------------------------------- |
| `crypto.generate_keypair` | K1    | `winxos-crypto-provider` | Genera par ML-KEM-1024 o ML-DSA-87 |
| `crypto.encrypt_file`     | K1    | `winxos-crypto-provider` | Cifra archivo AES-256-GCM          |
| `crypto.decrypt_file`     | K1    | `winxos-crypto-provider` | Descifra archivo WinXOS            |
| `crypto.sign`             | K1    | `winxos-crypto-provider` | Firma ML-DSA-87                    |
| `crypto.verify`           | K1    | `winxos-crypto-provider` | Verifica firma ML-DSA              |
| `crypto.derive_key`       | K2    | `winxos-crypto-provider` | Argon2id (m=65536, t=3, p=4)       |
| `crypto.rotate_keys`      | K2    | `winxos-crypto-provider` | Rotación de sesión/prekeys         |
| `crypto.audit_policy`     | K2    | `winxos-crypto-provider` | Auditoría de cumplimiento LEP      |
| `crypto.update_policy`    | K2    | `winxos-crypto-provider` | Actualiza `crypto-policy.json`     |

**Grupo `vault.volume.*`** (extensión de `vault.*` — 5 tools)

| Tool                           | Nivel | Proveedor                  | Descripción                              |
| ------------------------------ | ----- | -------------------------- | ---------------------------------------- |
| `vault.volume.create`          | K2    | `winxos-veracrypt-service` | Crea volumen VeraCrypt (AES-256/cascada) |
| `vault.volume.mount`           | K1    | `winxos-veracrypt-service` | Monta volumen existente                  |
| `vault.volume.unmount`         | K1    | `winxos-veracrypt-service` | Desmonta de forma segura (zeroize)       |
| `vault.volume.status`          | K1    | `winxos-veracrypt-service` | Estado y algoritmo activo                |
| `vault.volume.change_password` | K2    | `winxos-veracrypt-service` | Cambio de contraseña + rederivación      |

**Grupo `messaging.*`** (nuevo — 8 tools)

| Tool                          | Nivel | Proveedor                 | Descripción                     |
| ----------------------------- | ----- | ------------------------- | ------------------------------- |
| `messaging.send_encrypted`    | K1    | `@winxos/signal-protocol` | Envío E2EE (PQXDH + SPQR)       |
| `messaging.establish_session` | K1    | `@winxos/signal-protocol` | Handshake PQXDH                 |
| `messaging.verify_identity`   | K1    | `@winxos/signal-protocol` | Verifica Safety Number          |
| `messaging.simplex_create`    | K1    | `@winxos/simplex-adapter` | Canal SimpleX anónimo           |
| `messaging.simplex_invite`    | K1    | `@winxos/simplex-adapter` | Invitación de un solo uso       |
| `messaging.rotate_prekeys`    | K2    | `@winxos/signal-protocol` | Rotación de prekeys             |
| `messaging.tor_enable`        | K2    | `@winxos/simplex-adapter` | Tor en canal SimpleX            |
| `messaging.audit_sessions`    | K2    | `@winxos/signal-protocol` | Auditar sesiones / estado PQXDH |

---

### 7.3 Catálogo AKI — extensión v1.5 (ADR-0101)

> Grupos `uia.*` (lectura, K0) y `app.control.*` (acción, K1/K2), provistos por `winxos-uia-bridge`.
> **+8 tools → catálogo AKI v1.5.** El core AKI (43 tools v1.2) y la extensión crypto v1.4 no se tocan.
> El alta efectiva en `syscalls.def`/OpenAPI requiere el check de implementación §8.3 (diff explícito), igual que la familia crypto.

**Grupo `uia.*`** (nuevo — 4 tools, lectura)

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `uia.tree.snapshot` | K0 | `winxos-uia-bridge` | Árbol de elementos UIA/MSAA de una ventana |
| `uia.element.read` | K0 | `winxos-uia-bridge` | Valor/estado de un elemento concreto |
| `uia.table.extract` | K0 | `winxos-uia-bridge` | Extrae control Grid/Table como datos estructurados |
| `uia.window.list` | K0 | `winxos-uia-bridge` | Enumera ventanas/apps activas y su estado |

**Grupo `app.control.*`** (nuevo — 4 tools, acción)

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `app.control.invoke` | K1 | `winxos-uia-bridge` | Acciona un control (botón/menú) en foreground |
| `app.control.set_value` | K1 | `winxos-uia-bridge` | Escribe en un campo |
| `app.control.select` | K1 | `winxos-uia-bridge` | Selección en listas/combos |
| `app.window.manage` | K2 | `winxos-uia-bridge` | Focus/mover/cerrar; secuencias autónomas / background |

> **Seguridad (D2 ↔ D4):** leer la UI (K0) ≠ pilotarla (K1) ≠ secuencias autónomas/background (K2). La capacidad del agente (K*) y el perfil de la app pilotada (`winxos-capability-broker`, D4) son ortogonales: ambas deben permitir la acción. Toda acción K1+ queda auditada.

---

### 7.4 Catálogo AKI — memoria persistente `memory.*` (ADR-0077)

> Grupo `memory.*` (3 tools), provisto por `winx-akid` (userspace, ADR-0071) sobre un
> almacén local **cifrado en reposo** (`~/.config/jarwinx/memory.db`, esquema compatible
> con mem0). **100 % local, cero red** (ADR-0003). El core AKI (43 tools v1.2) no se toca;
> son tools **aditivas** fuera del catálogo congelado. **§8.3 aprobada (2026-07-02)**; alta efectiva = diff a `syscalls.def`/OpenAPI.

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `memory.read` | L1 (K0) | `winx-akid` | Recuperar contexto/memoria relevante (scoring léxico local) |
| `memory.write` | L2 (K0) | `winx-akid` | Persistir un hecho/preferencia (dedupe mem0-style) |
| `memory.forget` | L3 (K0) | `winx-akid` | Borrar por `id` o por `user_id` (derecho al olvido) |

> **Cifrado (ADR-0077 §Verificación):** sobre `WXM1` = magic ‖ salt ‖ nonce ‖ MAC ‖
> ciphertext; clave derivada del secreto de login (`WINX_AKI_MEMORY_KEY`, nunca en claro),
> keystream CTR HMAC-SHA-256 + encrypt-then-MAC. El fichero es ilegible sin la clave. El
> backend **sqlcipher** de producción sustituirá el sobre sin cambiar el contrato.

### 7.5 AKI Hooks System (ADR-0076)

> `winx-akid` interpone una cadena de **hooks pre/post** alrededor de cada invocación
> (trait `AkiHook`). Builtin confiables: **path-jail** (pre — rechaza `fs.write`/`fs.remove`
> fuera del sandbox declarado, `WINX_AKI_FSJAIL`, bloquea traversal) y **event-emit** (post
> — publica eventos de tools con efecto al bus `@winxos/interwinx`). Presupuesto de tiempo
> por hook + bypass de emergencia `WINX_AKI_HOOKS=off`. Los hooks externos exigen manifest
> firmado (minisign, ADR-0045); el cargador es **fail-closed**. **§8.3 aprobada (2026-07-02)**.

---

## 8. Infraestructura externa (no es tier WinX)

Vive en repos hermanos (`winx-store-server`, `winx-update-server`), desplegada
en VPS Ubuntu. Las APIs son contratos congelados v1 (OpenAPI 3.1).

| Componente           | Display                   | Tipo         | Lenguaje           | Origen                           | Estado  | Doc                                |
| -------------------- | ------------------------- | ------------ | ------------------ | -------------------------------- | ------- | ---------------------------------- |
| `winx-store-server`  | WinX Store Server         | backend HTTP | Rust (Axum + sqlx) | propio                           | 🟡 v1.0 | [07 §4](07_WinX_StoreAndUpdate.md) |
| `winx-update-server` | WinX System Update Server | backend HTTP | Rust (Axum + sqlx) | propio                           | 🟡 v1.0 | [07 §5](07_WinX_StoreAndUpdate.md) |
| PostgreSQL 16        | DBMS                      | infra        | SQL                | upstream (PostgreSQL License)    | ✅       | [07 §6](07_WinX_StoreAndUpdate.md) |
| MinIO                | Object storage            | infra        | Go                 | upstream (AGPL-3.0, server-side) | ✅       | [07 §6](07_WinX_StoreAndUpdate.md) |
| Nginx                | Reverse proxy / TLS       | infra        | C                  | upstream (BSD-2)                 | ✅       | [07 §6](07_WinX_StoreAndUpdate.md) |

---

## 9. Toolchain y CI (referencia)

| Herramienta              | Uso                              | Origen                                          |
| ------------------------ | -------------------------------- | ----------------------------------------------- |
| `mkosi`                  | Generación de ISOs reproducibles | upstream (LGPL-2.1)                             |
| `llvm-mingw`             | Cross-compile a `*-winx-pe`      | upstream (MIT/Apache-2.0)                       |
| Rust + cargo (MSRV 1.79) | Toolchain Rust                   | upstream (MIT/Apache-2.0)                       |
| Zig 0.13                 | Compilación Bun/winx-jr          | upstream (MIT)                                  |
| QEMU + KVM/HVF           | Tests cross-arch                 | upstream (GPL-2.0)                              |
| VirtualBox CLI           | Acceptance tests ISO x86_64      | upstream (GPL-3.0) — ver [ADR-0013](decisions/) |
| `diffoscope`             | Verificación reproducible builds | upstream (GPL-3.0+)                             |
| Gitea                    | Forge interna                    | upstream (MIT)                                  |

---

## 10. Resumen por tier (conteo)

| Tier          | Componentes principales                                 | Estado v1.0 |
| ------------- | ------------------------------------------------------- | ----------- |
| 0 — Kernel    | 10 (kernel + 6 subsistemas NT + HAL + AKI + linux-fork) | ✅ todos     |
| 1 — Base      | 12 binarios/DLLs + 7 servicios SCM                      | ✅ todos     |
| 2 — Desktop   | 15 (compositor, shell, settings, applets)               | ✅ todos     |
| 3 — Servicios | 3 ✅ + 8 🔵 propuestas + **4 🟡 ADR-0091** (crypto)      | 3 en v1.0   |
| 4 — Addons    | 19 oficiales + 3 `.wxapp` ejemplo                       | ≥10 en v1.0 |
| Infra externa | 2 backends + stack PostgreSQL/MinIO/Nginx               | ✅ todos     |

> **ADR-0091 (v1.1):** +4 componentes crypto (`winxos-veracrypt-service`,
> `@winxos/signal-protocol`, `@winxos/simplex-adapter`, `winxos-crypto-provider`)
> y **+22 tools AKI** (`crypto.*` 9 · `vault.volume.*` 5 · `messaging.*` 8 → catálogo AKI v1.4).
> Todos 🟡 planificados, pendientes de revisión de seguridad §8.3 antes de desarrollo.

> **ADR-0101 (v1.2):** +9 componentes Win32-Compat (`winxos-win32-decorator`, `@winxos/uxtheme-shim`,
> `winxos-dpi-bridge`, `winxos-uia-bridge`, `@winxos/uia-adapter`, `winxos-win32-fs-crypto`,
> `winxos-capability-broker`, `winxos-win32-sandbox`, `@winxos/capability-profile`) en Tier 1/2,
> y **+8 tools AKI** (`uia.*` 4 · `app.control.*` 4 → catálogo AKI v1.5). Todos 🟡; D3 (`winxos-win32-fs-crypto`)
> bloqueado por §8.3 de ADR-0091. Habilitados por los hitos M2/M3 (ver `Win32-Compat/`).

> **ADR-0102 (v1.4):** +5 componentes WinX-Browser (`winxos-web-engine` [Tier 1],
> `winx-browser`, `@winxos/browser`, `@winxos/glass-chrome` [Tier 2], `winxos-browser-akid` [Tier 3])
> y el grupo AKI **`browser.*`** (3 K0 · 3 K1 · 1 K2 → catálogo AKI v1.6). Todos 🟡 planificados;
> la promoción a ✅ está condicionada a la integración LEP/ZPM (ADR-0091) de la capa de
> almacenamiento del motor (gate `zero-plaintext`, M3). Alta AKI efectiva en M4.

---

## 11. Mantenimiento del catálogo

- **Owner**: @core-team (revisión obligatoria de cualquier PR que toque este archivo).
- **Cuándo actualizar**: en la misma PR que añade, renombra o reclasifica un componente.
- **Validación CI**: un script `tools/check-catalog.py` (planificado) verifica
  que cada componente listado existe en algún documento maestro y viceversa.

### 11.1 Historial de versiones

| Versión | Fecha      | ADR      | Cambio                                                                                                                                                                                                                                                                                       |
| ------- | ---------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v1.4    | 2026-07-10 | ADR-0102 | Alta de **WinX-Browser**: +5 componentes (`winxos-web-engine` [Tier 1], `winx-browser`, `@winxos/browser`, `@winxos/glass-chrome` [Tier 2], `winxos-browser-akid` [Tier 3]) y grupo AKI `browser.*` (3 K0 · 3 K1 · 1 K2 → catálogo AKI v1.6, alta efectiva en M4). Motor Chromium vía CEF compartido a nivel de sistema (evergreen). Promoción a ✅ condicionada al gate `zero-plaintext` (ADR-0091, M3). |
| v1.3    | 2026-07-07 | —        | Alta de **`winx-models`** (runtime LLM local, Tier 3: llama.cpp + shim API compatible con Ollama en `http://127.0.0.1:11434`; modelos Qwen2.5 0.5B/1.5B horneados en la ISO). Estado AKI: **43/43 tools reales** (antes 12/43); cierre de `reg.*` y `speech.*` (ya no ENOSYS). |
| v1.2    | 2026-06-30 | ADR-0101 | Alta de la capa Win32-Compat (D1–D4): +9 componentes (`winxos-win32-decorator`, `@winxos/uxtheme-shim`, `winxos-dpi-bridge`, `winxos-uia-bridge`, `@winxos/uia-adapter`, `winxos-win32-fs-crypto`, `winxos-capability-broker`, `winxos-win32-sandbox`, `@winxos/capability-profile`); grupos AKI `uia.*` (4, K0) · `app.control.*` (4, K1/K2) → catálogo AKI v1.5. D3 bloqueado por §8.3. |
| v1.1    | 2026-06-27 | ADR-0091 | Merge del patch crypto: +`winxos-veracrypt-service`, `@winxos/signal-protocol`, `@winxos/simplex-adapter`, `winxos-crypto-provider`; grupos AKI `crypto.*` (9) · `vault.volume.*` (5) · `messaging.*` (8) → AKI v1.4. **Naming corregido** `@winxos/*` → `@winxos/*` (ADR-0091 §corrección). |
| v1.0    | 2026-06-24 | —        | Versión inicial del catálogo unificado.                                                                                                                                                                                                                                                      |

---

## 12. Referencias

- [01 — Arquitectura del Kernel](01_Arquitectura_Kernel.md)
- [02 — Sistema Base](02_Sistema_Base.md)
- [03 — Desktop y Servicios](03_Desktop_y_Servicios.md)
- [04 — Aplicaciones y Addons](04_Aplicaciones_Addons.md)
- [05 — ISO v1 MVP](05_ISO_v1_MVP.md)
- [06 — Fuentes OSS](06_Fuentes_OSS.md)
- [07 — Store y Update Servers](07_WinX_StoreAndUpdate.md)
- [08 — Inter-WinX (JarWinX Mesh)](08_InterWinX_com.md)
- [09 — JarWinX Server (browser remoto)](09_JarWinX_Server.md)
- [11 — Upstream Sync Policy](11_UpstreamSyncPolicy.md)
- ADRs: [`docs/decisions/`](decisions/)

---

**Anterior**: [09_JarWinX_Server.md](09_JarWinX_Server.md) · **Siguiente**: [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md)
