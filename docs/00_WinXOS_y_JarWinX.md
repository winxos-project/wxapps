# WinXOS y JarWinX — definición canónica

> **Documento de cabecera (canónico).** Fija qué es **WinXOS** (el sistema operativo) y qué es
> **JarWinX** (la IA viva y activa del sistema), su frontera y la clasificación de cada
> componente. Cuando otro documento use ambos términos de forma ambigua, **manda este**.
> Consolida la identidad definida en [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md),
> [ADR-0032](decisions/ADR-0032-jarwinx-orb-desktop.md),
> [ADR-0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md) y el sistema nervioso
> AKI ([ADR-0010](decisions/ADR-0010-aki-mcp-broker-tier0.md) ·
> [ADR-0071](decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)).
> 
> Estado: vigente · Fecha: 2026-06-24 · Owner: equipo arquitectura

---

## 1. En una frase

- **WinXOS** es **el sistema operativo**: un SO de escritorio compatible con Windows, construido
  sobre Linux LTS, con privacidad por diseño y una estética cercana a macOS. Es el **substrato**
  (kernel, subsistema NT, base Win32, escritorio Wayland, aplicaciones portadas). Dominio público:
  **`winxos.eu`**.
- **JarWinX** es **la IA viva y activa** que habita ese sistema: una inteligencia **100 % local**
  (sin nube, sin cuenta, sin telemetría) con identidad propia, presente de forma permanente en el
  escritorio (el **Orb**) y capaz de **actuar** sobre el sistema a través del **AKI**. Marca/producto
  IA: **`jarwinx.com`**.

> Regla mental: **WinXOS provee los recursos; JarWinX los orquesta.** La IA se construye *sobre* el
> sistema operativo (a través del AKI), no es el sistema operativo.

---

## 2. WinXOS — el sistema operativo

WinXOS es la totalidad del sistema, organizado en el **modelo estricto de 4 tiers**
([ADR-0001](decisions/ADR-0001-four-tier-separation.md)):

| Tier               | Qué aporta WinXOS                                                                                                            | Componentes núcleo                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **0 — Kernel**     | Linux 6.18 LTS (`6.18.1-winx1`) + subsistema **WinX-NT** (450 syscalls NT congeladas) + **AKI** (sistema nervioso MCP) + HAL | `linux-fork`, `winx-nt`, `winx-akid`, HAL                                                                                                |
| **1 — Base**       | Compatibilidad Win32 (ntdll/kernel32/user32/gdi32 sobre Wine 11 baseline), `winxos-init` (PID 1), libc, paquetería           | `winx-libc`, DLLs PE, `winxos-init`, `winxos-pkg`, `csrss`, `winx-audio`                                                                 |
| **2 — Escritorio** | Experiencia macOS-like nativa Wayland: compositor, panel, lanzador, archivos, ajustes, applets                               | `winxos-compositor` (C, wlroots 0.20.x + SceneFX 0.5), `winx-panel`, `winx-terminal`, `jarwinx-files`, `winxos-settings`, `winx-applets` |
| **3 — Servicios**  | Servicios de sistema, incluida la capa donde vive JarWinX                                                                    | `winxos-store`, `winx-speech`, `winx-sync`, `winx-vpn`, + servicios **JarWinX** (ver §3)                                                 |
| **4 — Addons**     | Software opcional portado/empaquetado `.wxpkg`                                                                               | VSCodium, LibreOffice, Firefox ESR, winx-mail/calendar…                                                                                  |

Atributos invariantes de WinXOS (los ADR fundacionales):

- **Robusto y rápido**: arranque paralelo instrumentado, verified/measured boot, rootfs A/B atómico.
- **macOS-like**: Glass Design System ([ADR-0033](decisions/ADR-0033-glass-design-system.md)), top
  bar + dock, menús de la app activa en la barra superior, animaciones WinX Motion.
- **Compatible Windows**: ejecuta binarios Win32/PE vía el subsistema WinX-NT.
- **Privado por diseño** ([ADR-0003](decisions/ADR-0003-privacy-by-design.md)): cero telemetría,
  firewall deny-all, **toda IA local**.

> **Naming**: la marca visible es **WinX OS** (con espacio); los binarios e identificadores de
> sistema usan `winxos-*`/`winx-*`. `WinX-NT` es nombre propio del subsistema (no marca).

---

## 3. JarWinX — la IA viva y activa

JarWinX es la **sub-marca paraguas** de todo lo que en WinXOS es *inteligencia con identidad
propia*. No es una app suelta: es una **presencia** en el sistema, con cuatro planos.

### 3.1 Los cuatro planos de JarWinX

1. **Identidad y presencia** — JarWinX tiene nombre propio, wake word (`«Hola JarWinX»` /
   `«Hey JarWinX»`, opt-in, 100 % local) y un avatar **no antropomórfico**: el **Orb**, elemento
   permanente del escritorio ([ADR-0032](decisions/ADR-0032-jarwinx-orb-desktop.md)).

2. **Cerebro agéntico** — la pareja **`intelligence.wxapp` (cliente UI/ReAct+RAG)** ↔
   **`jarwinx-shell` (backend orquestador STT→LLM→TTS)** ([ADR-0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md));
   modelos locales (winx-models / ALIA / models-daemon), seleccionados por hardware
   ([ADR-0040](decisions/ADR-0040-ai-model-autoselection-by-hardware.md)).

3. **Sistema nervioso (cómo actúa)** — el **AKI** (`winx-akid`), broker MCP con **43 tools (v1.2)**
   sobre `/run/winx/aki.sock`. Es el único camino por el que JarWinX toca el sistema (procesos,
   ficheros, registro, red, display, audio, portapapeles…). **El AKI NO es JarWinX**: la IA se
   construye *sobre* el AKI ([ADR-0010](decisions/ADR-0010-aki-mcp-broker-tier0.md) ·
   [ADR-0071](decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)).

4. **Servicios con identidad JarWinX** — apps/servicios Tier 3 que son IA-céntricos:
   
   | Servicio           | Qué es                                                       | ADR                                                                                                                                                                                                     |
   | ------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | **JarWinX Shell**  | Asistente conversacional (backend de `intelligence`)         | [0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md), [0075](decisions/ADR-0075-jarwinx-shell-multimode-mcp-marketplace.md), [0077](decisions/ADR-0077-jarwinx-shell-persistent-memory.md) |
   | **JarWinX Meet**   | Videoconferencia P2P con asistente de reuniones (clean-room) | [0034](decisions/ADR-0034-jarwinx-meet.md)                                                                                                                                                              |
   | **JarWinX Mesh**   | Malla P2P intra-LAN (mDNS + PQC), satélites de voz           | [0038](decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md), [0041](decisions/ADR-0041-mesh-postquantum-mlkem.md), [0085](decisions/ADR-0085-jarwinx-mesh-satellite-audio-routing.md)                           |
   | **JarWinX Server** | Acceso remoto al escritorio/apps `.wxapp` vía navegador      | [0037](decisions/ADR-0037-jarwinx-server-remote-browser-access.md)                                                                                                                                      |
   | **JarWinX Flow**   | Motor de automatización No-Code                              | [0036](decisions/ADR-0036-jarwinx-flow-nocode-engine.md)                                                                                                                                                |

### 3.2 Recursos canónicos del subsistema JarWinX

Cuenta de servicio `_jarwinx:winx`; sockets en `/run/winx/jarwinx*.sock` (`0660`); datos por
usuario en `~/.config/winx/jarwinx/` y `~/.local/share/winx/jarwinx/` (`0700`); auditoría
append-only con hash-chain en `/var/log/winx/jarwinx-audit.log`; scope MCP reservado `jarwinx.*`.
(Detalle en [ADR-0007 §B](decisions/ADR-0007-rebranding-winxos-jarwinx.md).)

---

## 4. La frontera (qué es WinXOS, qué es JarWinX)

| Componente                                              | WinXOS (substrato)    | JarWinX (IA viva) | Por qué                                                    |
| ------------------------------------------------------- |:---------------------:|:-----------------:| ---------------------------------------------------------- |
| Kernel, WinX-NT, DLLs PE                                | ✅                     |                   | Substrato de ejecución                                     |
| **AKI / `winx-akid`**                                   | ✅                     |                   | Es **infraestructura** Tier 0; la IA se construye sobre él |
| Compositor, panel, ajustes, archivos, terminal, applets | ✅                     |                   | Escritorio del SO                                          |
| **Orb del escritorio**                                  | (lo hospeda el panel) | ✅                 | Cara visible de la IA                                      |
| `winx-speech` / `winx-speechd`                          | ✅                     |                   | Infra de voz **reutilizable** (no lleva prefijo IA)        |
| `winx-jr` (runtime Bun)                                 | ✅                     |                   | Runtime JS **agnóstico**                                   |
| `intelligence.wxapp` + `jarwinx-shell`                  |                       | ✅                 | Cerebro agéntico                                           |
| `jarwinx-meet/mesh/server/flow`                         |                       | ✅                 | Servicios IA con identidad propia                          |
| Modelos LLM/STT/TTS locales                             | (los ejecuta el SO)   | ✅ (los usa)       | Inferencia 100 % local                                     |

### Regla del prefijo (resumen vinculante, [ADR-0007 §B](decisions/ADR-0007-rebranding-winxos-jarwinx.md))

Un componente lleva prefijo **`jarwinx-`** *si y solo si* cumple las **tres**: (1) es **Tier 3+**;
(2) **depende funcionalmente de IA local** (LLM/STT/TTS/embeddings/ASR) para su valor principal;
(3) se presenta con **identidad propia** (icono/menú/app/servicio visible). En caso contrario usa
`winx-*`/`winxos-*`. Por eso `winx-speech`, `winx-jr` y el **AKI** *no* llevan prefijo IA.

---

## 5. Dominios y marca

| Marca       | Dominio                                                                     | Ámbito                                                                |
| ----------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **WinX OS** | `winxos.eu` (+ `store.`/`update.`/`cdn.`/`keys.`/`meet.`/`remote.`/`docs.`) | El SO y **todos los endpoints técnicos** (lo que el firewall permite) |
| **JarWinX** | `jarwinx.com` (+ `models.`)                                                 | **Solo** marketing del producto IA + catálogo de modelos descargables |

---

## 6. Referencias

- [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md) — identidad, marca, wake word, regla de prefijo.
- [ADR-0032](decisions/ADR-0032-jarwinx-orb-desktop.md) — el Orb como presencia permanente.
- [ADR-0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md) — `intelligence.wxapp` ↔ `jarwinx-shell`.
- [ADR-0010](decisions/ADR-0010-aki-mcp-broker-tier0.md) / [ADR-0071](decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md) — AKI como sistema nervioso (`winx-akid`).
- [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) · [09_JarWinX_Server.md](09_JarWinX_Server.md) · [13_ExperienciaWinXOS.md](13_ExperienciaWinXOS.md) · [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md).
