# 06 — Catálogo de Fuentes OSS

> Catálogo completo de proyectos de código abierto utilizados o referenciados por WinX, organizados por tier y arquitectura.

---

## 0. Convención `development` vs `reference`

Cada entrada de este catálogo pertenece a una de dos categorías de uso:

- 🛠️ **`development`** — fuente que vamos a **forkear, parchar o enlazar** durante el desarrollo de WinX. Se **clona** en `repos/<slug>/` mediante los scripts `toolchain/scripts/clone-repos.{ps1,sh}` (que por defecto solo descargan estos).
- 📖 **`reference`** — fuente de **solo consulta**: documentación, especificaciones, repos clean-room para inspirarse, dependencias del sistema host, addons prebuilt, soporte futuro de arquitecturas, etc. **No se clona** salvo que el desarrollador pase `-IncludeReference` / `--include-reference` de forma explícita.

La clasificación canónica vive en [`repos/CLASSIFICATION.md`](../repos/CLASSIFICATION.md) y se materializa en las columnas `category` y `phase` de [`repos/repos_info.csv`](repos/repos_info.csv) y [`repos/repos_report.csv`](repos/repos_report.csv). En las tablas de este documento la columna **Uso** termina con un sufijo:

- `[dev / fase N]` → `category=development`, primera fase del ROADMAP donde se necesita.
- `[ref]` → `category=reference`, no se clona.

Cualquier alta o cambio de categoría requiere PR review explícito (ver `.github/PROJECT-GUIDELINES.md §8.3`).

---

## 1. Tier 0 — Kernel

| Proyecto                | URL                                | Licencia      | Uso                                                     | x86-64 | aarch64 |
| ----------------------- | ---------------------------------- | ------------- | ------------------------------------------------------- | ------ | ------- |
| Linux Kernel 6.18.1 LTS | https://kernel.org                 | GPL 2.0       | Kernel base                                             | ✅      | ✅       |
| ReactOS                 | https://github.com/reactos/reactos | GPL 2.0       | NT subsystem reference (ntoskrnl/ps,mm,io,ob,se,config) | ✅      | ✅       |
| Asahi Linux             | https://asahilinux.org             | GPL 2.0 / MIT | Drivers Apple Silicon (M1/M2/M3)                        | —      | ✅       |
| EDK2 (TianoCore)        | https://github.com/tianocore/edk2  | BSD 2-Clause  | UEFI firmware reference (QEMU virt aarch64)             | ✅      | ✅       |
| MCP Specification       | https://modelcontextprotocol.io    | MIT           | Protocolo AKI ↔ agentes IA                              | ✅      | ✅       |

**Referencias clean-room (no copia)**:
| Repositorio | URL | Uso |
|---|---|---|
| srv03rtm-anika | https://github.com/jnavarroc/srv03rtm-anika | Referencia arquitectónica NT5 |
| windows-nt5 | https://github.com/jnavarroc/windows-nt5 | Referencia base tree NT5 |

---

## 2. Tier 1 — Sistema Base

| Proyecto      | URL                                  | Licencia     | Uso                                                                                            | x86-64 | aarch64 |
| ------------- | ------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------- | ------ | ------- |
| glibc 2.40    | https://sourceware.org/glibc         | LGPL 2.1+    | winx-libc (fork)                                                                               | ✅      | ✅       |
| Wine 11       | https://gitlab.winehq.org/wine/wine  | LGPL 2.1     | DLLs Win32 (kernel32, user32, gdi32, advapi32, ole32, ntdll loader); ARM64EC nativo (ADR-0042) | ✅      | ✅       |
| ReactOS csrss | https://github.com/reactos/reactos   | GPL 2.0      | csrss.exe base                                                                                 | ✅      | ✅       |
| ReactOS cmd   | https://github.com/reactos/reactos   | GPL 2.0      | winx-cmd base                                                                                  | ✅      | ✅       |
| minisign      | https://github.com/jedisct1/minisign | ISC          | Firma de paquetes y releases                                                                   | ✅      | ✅       |
| zstd          | https://github.com/facebook/zstd     | BSD 3-Clause | Compresión `.wxpkg`                                                                            | ✅      | ✅       |
| ratatui       | https://github.com/ratatui/ratatui   | MIT          | TUI del installer                                                                              | ✅      | ✅       |

---

## 3. Tier 2 — Desktop

| Proyecto        | URL                                               | Licencia | Uso                                                                                     | x86-64 | aarch64 |
| --------------- | ------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- | ------ | ------- |
| wlroots         | https://gitlab.freedesktop.org/wlroots/wlroots    | MIT      | winxos-compositor (librería, no fork)                                                   | ✅      | ✅       |
| Wayland         | https://gitlab.freedesktop.org/wayland/wayland    | MIT      | Protocolo display                                                                       | ✅      | ✅       |
| XWayland        | https://gitlab.freedesktop.org/xorg/xserver       | MIT      | Compat X11 legacy                                                                       | ✅      | ✅       |
| Mesa3D          | https://gitlab.freedesktop.org/mesa/mesa          | MIT/X11  | OpenGL/Vulkan/EGL                                                                       | ✅      | ✅       |
| Files Community | https://github.com/files-community/files          | MIT      | Referencia de diseño UX (JarWinX Files es greenfield React+MUI sobre winx-jr, ADR-0034) | ✅      | ✅       |
| Open-Shell      | https://github.com/Open-Shell/Open-Shell-Menu     | MIT      | Menú inicio + taskbar                                                                   | ✅      | ✅       |
| foot            | https://codeberg.org/dnkl/foot                    | MIT      | retirado: winx-terminal usa xterm.js (ADR-0059)                                         | ✅      | ✅       |
| ReactOS taskmgr | https://github.com/reactos/reactos                | GPL 2.0  | WinX Task Manager base                                                                  | ✅      | ✅       |
| WPE WebKit      | https://github.com/WebKit/WebKit                  | LGPL 2.1 | Render WebView para apps Tier 2/3 React+MUI sobre `winx-jr` (ADR-0032)                  | ✅      | ✅       |
| GTK4            | https://gitlab.gnome.org/GNOME/gtk                | LGPL 2.1 | Firewall GUI, addons                                                                    | ✅      | ✅       |
| PipeWire        | https://gitlab.freedesktop.org/pipewire/pipewire  | MIT      | Audio stack                                                                             | ✅      | ✅       |
| DXVK            | https://github.com/doitsujin/dxvk                 | zlib     | DirectX 9/10/11 → Vulkan                                                                | ✅      | ✅       |
| VKD3D-Proton    | https://github.com/HansKristian-Work/vkd3d-proton | LGPL     | DirectX 12 → Vulkan                                                                     | ✅      | ✅       |
| Tantivy         | https://github.com/quickwit-oss/tantivy           | MIT      | Búsqueda Explorer                                                                       | ✅      | ✅       |

### 3.1 GPU drivers (Tier 2 dependencias)

| Driver        | Hardware        | Licencia      | x86-64 | aarch64  |
| ------------- | --------------- | ------------- | ------ | -------- |
| i915          | Intel iGPU      | GPL 2.0       | ✅      | —        |
| amdgpu        | AMD GPU         | GPL 2.0 / MIT | ✅      | ✅ (raro) |
| nouveau + NVK | NVIDIA          | MIT           | ✅      | —        |
| Mesa Asahi    | Apple M1/M2/M3  | MIT           | —      | ✅        |
| Panfrost      | Mali (ARM)      | MIT           | —      | ✅        |
| V3D           | Broadcom (RPi5) | MIT           | —      | ✅        |

---

## 4. Tier 3 — Servicios

### 4.1 IA y LLM

| Proyecto  | URL                                    | Licencia | Uso                | x86-64 | aarch64 |
| --------- | -------------------------------------- | -------- | ------------------ | ------ | ------- |
| llama.cpp | https://github.com/ggerganov/llama.cpp | MIT      | Motor real del runtime **winx-models** (servidor LLM local `winx-llama-server`) | ✅      | ✅       |
| Ollama (API) | https://github.com/ollama/ollama    | MIT      | Solo referencia de API: winx-models expone un shim compatible en `:11434` (no se empaqueta el servidor Ollama) | ✅      | ✅       |
| OpenCode  | https://github.com/anomalyco/opencode  | MIT      | JarWinX Shell base | ✅      | ✅       |

### 4.2 Voz

| Proyecto                                                           | URL                                     | Licencia | Uso                                                                                                                                                                                                        | x86-64 | aarch64 |
| ------------------------------------------------------------------ | --------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| whisper.cpp                                                        | https://github.com/ggml-org/whisper.cpp | MIT      | STT engine                                                                                                                                                                                                 | ✅      | ✅       |
| Piper TTS                                                          | https://github.com/OHF-Voice/piper1-gpl | MIT      | TTS neural local; **referencia** del motor TTS propio `winx-tts` (runtime + formato de modelo VITS/ONNX, fonemización)                                                                                     | ✅      | ✅       |
| Coqui TTS (fork [jnavarroc/TTS](https://github.com/jnavarroc/TTS)) | https://github.com/jnavarroc/TTS        | MPL 2.0  | **Referencia** para `winx-tts` (motor TTS neural propio en Rust): arquitecturas VITS/Glow-TTS/Tacotron2, vocoders, fonemización y voice cloning. Python — **no se empaqueta**, solo guía de diseño `[ref]` | ✅      | ✅       |
| eSpeak-ng                                                          | https://github.com/espeak-ng/espeak-ng  | GPL 3.0  | TTS formante fallback; fonemizador de referencia para `winx-tts`                                                                                                                                           | ✅      | ✅       |
| SDL2                                                               | https://github.com/libsdl-org/SDL       | zlib     | Captura audio cross-platform                                                                                                                                                                               | ✅      | ✅       |

> **Estrategia TTS propia (`winx-tts`)**: WinX desarrolla su **propio motor TTS
> neural en Rust** (parte de `winx-speech`, Tier 3) en lugar de depender del binario
> Piper como caja negra. **Piper** (MIT — runtime y formato de modelo VITS/ONNX) y el
> **fork Coqui `jnavarroc/TTS`** (MPL 2.0 — arquitecturas, vocoders y entrenamiento)
> son las **fuentes de referencia** para escribir ese código; ninguna se empaqueta en
> la ISO. Inferencia local (ONNX Runtime `ort` / `tract` / `candle`), fonemización
> propia o vía eSpeak-ng, salida por PipeWire; voces como `.wxpkg` opcionales. Ver
> propuesta en [WinXOS-Apps-Analysis.md](WinXOS-Apps-Analysis.md).

### 4.3 JavaScript Runtime

| Proyecto                | URL                            | Licencia | Uso                                 | x86-64 | aarch64 |
| ----------------------- | ------------------------------ | -------- | ----------------------------------- | ------ | ------- |
| Bun                     | https://github.com/oven-sh/bun | MIT      | WinX-JR base                        | ✅      | ✅       |
| JavaScriptCore (WebKit) | https://webkit.org             | LGPL 2.1 | Engine JS de Bun (linkage dinámico) | ✅      | ✅       |

### 4.4 Red y seguridad

| Proyecto | URL                                   | Licencia | Uso                  | x86-64 | aarch64 |
| -------- | ------------------------------------- | -------- | -------------------- | ------ | ------- |
| nftables | https://wiki.nftables.org             | GPL 2.0  | Firewall backend     | ✅      | ✅       |
| Unbound  | https://github.com/NLnetLabs/unbound  | BSD      | DNS-over-HTTPS local | ✅      | ✅       |
| ClamAV   | https://github.com/Cisco-Talos/clamav | GPL 2.0  | Antivirus opcional   | ✅      | ✅       |

### 4.5 Meeting / JarWinX Meet (v1.2+)

| Proyecto                      | URL                                                                            | Licencia         | Uso                                                      | x86-64 | aarch64 |
| ----------------------------- | ------------------------------------------------------------------------------ | ---------------- | -------------------------------------------------------- | ------ | ------- |
| PipeWire `module-echo-cancel` | https://gitlab.freedesktop.org/pipewire/pipewire                               | MIT              | AEC WebRTC AEC3 backend                                  | ✅      | ✅       |
| WebRTC AEC3                   | https://webrtc.googlesource.com/src/+/refs/heads/main/modules/audio_processing | BSD 3-Clause     | Engine cancelacion eco (mismo origen que Chrome y Raven) | ✅      | ✅       |
| rusqlite                      | https://github.com/rusqlite/rusqlite                                           | MIT              | Persistencia sesiones (bindings SQLite)                  | ✅      | ✅       |
| bge-small / all-MiniLM (GGUF) | https://huggingface.co/BAAI/bge-small-en-v1.5                                  | MIT              | Embeddings RAG locales                                   | ✅      | ✅       |
| Candle / llama.cpp embeddings | https://github.com/huggingface/candle                                          | MIT / Apache 2.0 | Runtime de embeddings (alternativas)                     | ✅      | ✅       |

**Referencia clean-room** (inspiracion arquitectonica, sin copia de codigo):

| Proyecto      | URL                                               | Licencia | Uso                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| project-raven | https://github.com/Laxcorp-Research/project-raven | MIT      | Referencia arquitectonica de asistente de reuniones (Electron). WinX reimplementa el patron sin Deepgram/Anthropic/OpenAI y sobre `winx-jr` + `winx-speech` + `jarwinx-shell`. Ver [ADR-0034](decisions/ADR-0034-jarwinx-meet.md). |

---

## 5. Tier 4 — Addons (catálogo oficial)

| Proyecto                                 | URL                                         | Licencia       | x86-64 | aarch64 |
| ---------------------------------------- | ------------------------------------------- | -------------- | ------ | ------- |
| VSCodium                                 | https://github.com/VSCodium/vscodium        | MIT            | ✅      | ✅       |
| LibreOffice                              | https://git-bundles.libreoffice.org         | MPL 2.0 / LGPL | ✅      | ✅       |
| MarkText                                 | https://github.com/marktext/marktext        | MIT            | ✅      | ✅       |
| PowerToys (upstream para JarWinX Tweaks) | https://github.com/microsoft/PowerToys      | MIT            | ✅      | ⚠️ FEX  |
| Wireshark                                | https://github.com/wireshark/wireshark      | GPL 2.0        | ✅      | ✅       |
| Zabbix Agent                             | https://github.com/zabbix/zabbix            | GPL 2.0        | ✅      | ✅       |
| Firefox ESR                              | https://hg.mozilla.org/releases/mozilla-esr | MPL 2.0        | ✅      | ✅       |
| GIMP                                     | https://gitlab.gnome.org/GNOME/gimp         | GPL 3.0        | ✅      | ✅       |
| Inkscape                                 | https://gitlab.com/inkscape/inkscape        | GPL 3.0        | ✅      | ✅       |
| Krita                                    | https://invent.kde.org/graphics/krita       | GPL 3.0        | ✅      | ✅       |
| OBS Studio                               | https://github.com/obsproject/obs-studio    | GPL 2.0        | ✅      | ✅       |
| VLC                                      | https://code.videolan.org/videolan/vlc      | GPL 2.0 / LGPL | ✅      | ✅       |
| Thunderbird                              | https://hg.mozilla.org/comm-esr             | MPL 2.0        | ✅      | ✅       |
| KeePassXC                                | https://github.com/keepassxreboot/keepassxc | GPL 2.0+       | ✅      | ✅       |
| Syncthing                                | https://github.com/syncthing/syncthing      | MPL 2.0        | ✅      | ✅       |
| PowerShell Core 7                        | https://github.com/PowerShell/PowerShell    | MIT            | ✅      | ✅       |
| Git                                      | https://git-scm.com                         | GPL 2.0        | ✅      | ✅       |
| OpenSSH                                  | https://www.openssh.com                     | BSD            | ✅      | ✅       |
| OpenCode Agents                          | https://github.com/anomalyco/opencode       | MIT            | ✅      | ✅       |

---

## 6. Multi-arquitectura (cross-compile y emulación)

| Proyecto      | URL                                    | Licencia         | Uso                                      |
| ------------- | -------------------------------------- | ---------------- | ---------------------------------------- |
| llvm-mingw    | https://github.com/mstorsjo/llvm-mingw | LLVM/MIT         | Toolchain PE/COFF para Win32 nativo WinX |
| LLVM/Clang 18 | https://llvm.org                       | Apache 2.0 LLVM  | Cross-compiler multi-target              |
| GCC 13        | https://gcc.gnu.org                    | GPL 3.0          | Cross-compiler GNU                       |
| Rust 1.79+    | https://github.com/rust-lang/rust      | MIT / Apache 2.0 | Cross via `rustup target add`            |
| Zig 0.13      | https://github.com/ziglang/zig         | MIT              | Cross-compile nativo multi-target        |
| FEX-Emu       | https://github.com/FEX-Emu/FEX         | MIT              | Emulación x86-64 → aarch64               |
| box64         | https://github.com/ptitSeb/box64       | MIT              | Emulación x86-64 → aarch64 (alternativa) |
| QEMU          | https://gitlab.com/qemu-project/qemu   | GPL 2.0          | Virtualización + emulación cross-arch    |

---

## 7. Build, packaging y CI

| Proyecto      | URL                                                     | Licencia     | Uso                                    |
| ------------- | ------------------------------------------------------- | ------------ | -------------------------------------- |
| mkosi         | https://github.com/systemd/mkosi                        | LGPL 2.1     | Image builder ISOs WinX (reproducible) |
| buildroot     | https://buildroot.org                                   | GPL 2.0      | Alternativa/herramienta bootstrap      |
| CMake         | https://cmake.org                                       | BSD 3-Clause | Build system C/C++                     |
| Meson         | https://mesonbuild.com                                  | Apache 2.0   | Build system userspace                 |
| Ninja         | https://ninja-build.org                                 | Apache 2.0   | Backend de build                       |
| diffoscope    | https://salsa.debian.org/reproducible-builds/diffoscope | GPL 3.0      | Verificación reproducible builds       |
| Gitea         | https://github.com/go-gitea/gitea                       | MIT          | Forge self-hosted                      |
| Woodpecker CI | https://github.com/woodpecker-ci/woodpecker             | Apache 2.0   | CI alternativa                         |

---

## 8. Bootloaders

| Proyecto     | URL                                | Licencia | Arch                           |
| ------------ | ---------------------------------- | -------- | ------------------------------ |
| GRUB2        | https://www.gnu.org/software/grub  | GPL 3.0  | x86-64 BIOS+UEFI, aarch64 UEFI |
| systemd-boot | https://github.com/systemd/systemd | LGPL 2.1 | x86-64 UEFI, aarch64 UEFI      |
| U-Boot       | https://www.denx.de/wiki/U-Boot    | GPL 2.0  | aarch64 (RPi, embedded)        |
| m1n1         | https://github.com/AsahiLinux/m1n1 | MIT      | aarch64 Apple Silicon          |

---

## 9. Licencias resumen

| Familia        | Componentes representativos                                | Compatibilidad WinX               |
| -------------- | ---------------------------------------------------------- | --------------------------------- |
| GPL 2.0        | Linux, ReactOS, Wireshark, nftables                        | ✅ base del proyecto               |
| GPL 3.0        | eSpeak-ng, GCC, GIMP                                       | ✅ apps; no contaminación a kernel |
| LGPL 2.1       | Wine, JavaScriptCore, Qt5, glibc                           | ✅ enlazado dinámico               |
| LGPL 2.1       | WPE WebKit (JavaScriptCore)                                | ✅ enlazado dinámico               |
| MIT            | Bun, llama.cpp (motor de winx-models), whisper.cpp, Piper, ReactOS partes | ✅                                 |
| BSD 2/3-Clause | Unbound, EDK2, zstd                                        | ✅                                 |
| MPL 2.0        | LibreOffice, Firefox, Syncthing, Coqui TTS (ref)           | ✅                                 |
| zlib           | DXVK, SDL2                                                 | ✅                                 |
| Apache 2.0     | LLVM, Ninja, Meson                                         | ✅                                 |

Toda dependencia WinX es **OSI-approved**. No se incluye código propietario ni licencias no-OSI (p.ej. NPSL de Nmap) en ninguna ISO oficial.

---

## 10. Infraestructura externa — Store Server + System Update Server

> Estos componentes **no forman parte de la ISO WinX**. Se ejecutan en VPS Ubuntu 24.04 LTS y exponen las APIs descritas en [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md). Mismas reglas de privacidad y licenciamiento se aplican.

| Proyecto                | URL                                     | Licencia                                         | Uso                                         | Rol            |
| ----------------------- | --------------------------------------- | ------------------------------------------------ | ------------------------------------------- | -------------- |
| Ubuntu Server 24.04 LTS | https://ubuntu.com/server               | varias (GPL/MIT/BSD)                             | SO host del VPS                             | Base           |
| Rust + tokio            | https://tokio.rs                        | MIT / Apache 2.0                                 | Runtime async de las APIs                   | API            |
| Axum                    | https://github.com/tokio-rs/axum        | MIT                                              | Framework HTTP de Store/Update API          | API            |
| sqlx                    | https://github.com/launchbadge/sqlx     | MIT / Apache 2.0                                 | Acceso PostgreSQL tipado                    | API            |
| serde / serde_json      | https://serde.rs                        | MIT / Apache 2.0                                 | (De)serialización de manifests              | API            |
| utoipa                  | https://github.com/juhaku/utoipa        | MIT / Apache 2.0                                 | Generación OpenAPI 3.1                      | API            |
| PostgreSQL 16           | https://www.postgresql.org              | PostgreSQL License                               | Metadata Store + Update (schemas separados) | DB             |
| MinIO                   | https://github.com/minio/minio          | AGPL 3.0                                         | Object storage S3-compat para artefactos    | Storage        |
| Nginx                   | https://nginx.org                       | BSD 2-Clause                                     | TLS, rate-limit, cache, CDN edge            | Proxy          |
| Caddy                   | https://caddyserver.com                 | Apache 2.0                                       | Alternativa con ACME automático             | Proxy          |
| Tantivy                 | https://github.com/quickwit-oss/tantivy | MIT                                              | Search index del catalogo                   | API            |
| Redis                   | https://redis.io                        | RSAL/SSPL (opcional, sustituible por Valkey BSD) | Cache de queries                            | API            |
| Valkey                  | https://github.com/valkey-io/valkey     | BSD 3-Clause                                     | Cache (preferido sobre Redis post-2024)     | API            |
| Prometheus              | https://prometheus.io                   | Apache 2.0                                       | Métricas                                    | Observabilidad |
| Grafana                 | https://grafana.com/oss/grafana         | AGPL 3.0                                         | Dashboards on-VPS                           | Observabilidad |
| Loki                    | https://github.com/grafana/loki         | AGPL 3.0                                         | Logs agregados                              | Observabilidad |
| restic                  | https://restic.net                      | BSD 2-Clause                                     | Backups cifrados externos                   | Ops            |
| certbot                 | https://certbot.eff.org                 | Apache 2.0                                       | Let's Encrypt ACME                          | Ops            |
| Podman                  | https://podman.io                       | Apache 2.0                                       | Aislamiento de servicios (alt. Docker)      | Ops            |
| systemd                 | https://github.com/systemd/systemd      | LGPL 2.1                                         | Supervisión de daemons                      | Ops            |
| fail2ban                | https://github.com/fail2ban/fail2ban    | GPL 2.0                                          | Anti brute-force SSH/HTTP                   | Sec            |
| ufw / nftables          | https://launchpad.net/ufw               | GPL 3.0                                          | Firewall host                               | Sec            |
| trivy                   | https://github.com/aquasecurity/trivy   | Apache 2.0                                       | Scan CVE de artefactos                      | Sec            |
| grype                   | https://github.com/anchore/grype        | Apache 2.0                                       | Scan CVE alternativo                        | Sec            |
| spdx-tools              | https://github.com/spdx/tools-golang    | Apache 2.0                                       | Generación SBOM SPDX                        | Sec            |
| minisign                | https://github.com/jedisct1/minisign    | ISC                                              | Firma offline de manifests y artefactos     | Sec            |

Notas de licenciamiento:

- MinIO y Grafana/Loki son **AGPL 3.0**: aceptable porque corren como servicios independientes en el VPS y no se enlazan al binario del cliente WinX. Cualquier modificacion al código de estos servicios se publica como repo separado bajo AGPL.
- Si AGPL es un blocker para terceros que quieran self-hostear: existen alternativas (SeaweedFS para MinIO, VictoriaMetrics para Loki).
- Redis post-2024 cambió a RSAL/SSPL (no OSI). Preferir **Valkey** (fork BSD mantenido por LF).

---

**Documentos relacionados**: [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) · [02_Sistema_Base.md](02_Sistema_Base.md) · [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) · [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) · [05_ISO_v1_MVP.md](05_ISO_v1_MVP.md) · [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md) · [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) · [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md)
