# Estructura WinX SRC — Scaffolding del Repositorio

> Este documento define la **estructura definitiva** de directorios y ficheros del repositorio WinX. Cualquier contribución (humana o automatizada) debe respetar este layout. El árbol está organizado por **tiers** y es coherente con [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) a [06_Fuentes_OSS.md](06_Fuentes_OSS.md).

---

## 1. Vista general

```
winx/
├── kernel/               ← Tier 0
├── subsystems/           ← Tier 1
├── apps/                 ← Tier 2 + Tier 3
├── addons/               ← Tier 4 (manifests + scripts, no upstream completo)
├── toolchain/            ← cross-compile, mkosi, scripts
├── packages/             ← repo local .wxpkg
├── tests/                ← tests integración multi-arch
├── docs/                 ← documentación técnica
│   ├── 01_Arquitectura_Kernel.md
│   ├── 02_Sistema_Base.md
│   ├── 03_Desktop_y_Servicios.md
│   ├── 04_Aplicaciones_Addons.md
│   ├── 05_ISO_v1_MVP.md
│   ├── 06_Fuentes_OSS.md
│   ├── 07_WinX_StoreAndUpdate.md
│   ├── 08_InterWinX_com.md
│   ├── 09_JarWinX_Server.md
│   ├── 10_Catalogo_Servicios.md   ← catálogo canónico (fuente de verdad de nombres)
│   ├── 11_UpstreamSyncPolicy.md
│   ├── Estructura_WinX_SRC.md
│   ├── decisions/        ← 53 ADRs
│   ├── specs/            ← specs por tier y componente
│   ├── manuals/          ← manuales (architecture, user, apps, developer, aki)
│   └── analysis/         ← análisis e inventarios
├── .github/              ← CI/CD + PROJECT-GUIDELINES
├── LICENSE               ← MIT + créditos third-party
└── README.md
```

---

## 2. Tier 0 — `kernel/`

```
kernel/
├── README.md
├── Makefile                              # entrypoint kernel build
├── Kconfig.winx                          # config WinX-specific
│
├── linux-fork/                           # Linux 6.18.1 LTS + parches WinX
│   ├── arch/x86/winx/                    # parches arch x86_64
│   ├── arch/arm64/winx/                  # parches arch aarch64
│   ├── drivers/winx/                     # drivers integración (aki bridge)
│   └── patches/                          # .patch files aplicados sobre upstream
│       ├── 0001-winx-nt-syscall-table.patch
│       ├── 0002-winx-aki-module-hook.patch
│       └── ...
│
├── winx-nt/                              # subsistema NT
│   ├── Makefile
│   ├── include/winx-nt/
│   │   ├── ntdef.h                       # tipos NT (HANDLE, NTSTATUS, ...)
│   │   ├── ntobjs.h                      # object types
│   │   ├── ntioapi.h                     # IRP, device objects
│   │   └── ntsyscalls.h                  # syscall numbers (compartido userspace)
│   ├── syscalls.def                      # ⚠ ABI freeze v1.0 — fuente de verdad
│   ├── ps/                               # Process Manager
│   │   ├── process.c
│   │   ├── thread.c
│   │   ├── job.c
│   │   └── session.c
│   ├── mm/                               # Memory Manager
│   │   ├── section.c
│   │   ├── workingset.c
│   │   ├── vad.c
│   │   └── largepages.c
│   ├── io/                               # I/O Manager
│   │   ├── irp.c
│   │   ├── device.c
│   │   ├── file.c
│   │   └── irql.c
│   ├── ob/                               # Object Manager
│   │   ├── namespace.c
│   │   ├── handle.c
│   │   └── types.c
│   ├── config/                           # Registry Manager (hives regf)
│   │   ├── regf.c
│   │   ├── hive.c
│   │   └── parser.c
│   ├── se/                               # Security Reference Monitor
│   │   ├── sid.c
│   │   ├── acl.c
│   │   ├── token.c
│   │   └── posix_bridge.c                # mapeo SID↔UID/GID
│   ├── ex/                               # Executive callbacks, atom tables
│   │   ├── atom.c
│   │   ├── callback.c
│   │   └── mutex.c
│   └── tests/                            # gtest unit tests
│       ├── test_ps.cpp
│       ├── test_mm.cpp
│       ├── test_io.cpp
│       └── ...
│
├── aki/                                  # AI Kernel Interface (Rust)
│   ├── Cargo.toml
│   ├── src/
│   │   ├── lib.rs                        # módulo kernel cargable
│   │   ├── broker.rs                     # MCP Broker Ring 0/3
│   │   ├── dispatch.rs                   # tool dispatch
│   │   ├── audit.rs                      # log append-only
│   │   ├── perms.rs                      # modelo de permisos
│   │   ├── ipc/
│   │   │   ├── socket.rs                 # UNIX socket /run/winx/aki.sock
│   │   │   └── proto.rs                  # protocolo MCP
│   │   └── tools/                        # implementación 43 tools v1.2
│   │       ├── process.rs
│   │       ├── fs.rs
│   │       ├── reg.rs
│   │       ├── net.rs
│   │       ├── svc.rs
│   │       ├── pkg.rs
│   │       ├── display.rs
│   │       ├── audio.rs
│   │       ├── power.rs
│   │       ├── speech.rs
│   │       └── shell.rs
│   └── tests/
│       ├── test_dispatch.rs
│       └── test_perms.rs
│
├── hal/                                  # Hardware Abstraction Layer
│   ├── common/
│   │   ├── hal.h
│   │   └── arch.h
│   ├── x86_64/
│   │   ├── Makefile
│   │   ├── boot.S
│   │   ├── apic.c
│   │   ├── msr.c
│   │   ├── syscall.S
│   │   └── pgtable.c
│   └── aarch64/
│       ├── Makefile
│       ├── boot.S
│       ├── gic.c
│       ├── sysreg.c
│       ├── svc.S
│       └── pgtable.c
│
└── boot/                                 # initramfs + bootloader configs
    ├── grub/
    │   ├── grub.cfg.x86_64
    │   └── grub.cfg.aarch64
    ├── systemd-boot/
    │   └── loader.conf
    └── initramfs/
        ├── init.sh                       # arranca winxos-init (PID 1)
        └── modules.list
```

---

## 3. Tier 1 — `subsystems/`

```
subsystems/
├── README.md
│
├── winxos-init/                            # PID 1, Rust
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs                       # entrypoint PID 1
│   │   ├── mount.rs                      # monta /proc, /sys, /dev, /run, registry
│   │   ├── registry_load.rs              # carga hives NT
│   │   ├── service_start.rs              # arranca lsass, services, csrss
│   │   └── recovery.rs                   # modo single-user
│   └── tests/
│
├── winx-libc/                            # fork glibc 2.40
│   ├── README.md
│   ├── upstream/                         # submódulo git glibc 2.40
│   ├── patches/
│   │   ├── 0001-winx-paths.patch
│   │   ├── 0002-winx-nscd-disable.patch
│   │   └── 0003-aarch64-asahi-tls.patch
│   └── build.sh
│
├── ntdll/                                # ntdll.dll WinX (fork Wine + ReactOS)
│   ├── Makefile
│   ├── include/ntdll/
│   ├── loader/                           # LdrLoadDll, PE loader
│   │   ├── pe_loader.c
│   │   ├── reloc.c
│   │   └── tls.c
│   ├── heap/                             # NT heap
│   │   └── rtl_heap.c
│   ├── syscalls/
│   │   ├── x86_64/syscall_stubs.S        # `syscall` instruction
│   │   ├── aarch64/syscall_stubs.S       # `svc #0`
│   │   └── stubs_gen.py                  # genera desde syscalls.def
│   ├── rtl/                              # RTL helpers (RtlAllocateHeap, etc.)
│   ├── teb/                              # TEB/PEB layout
│   │   ├── teb_x86_64.c
│   │   └── teb_aarch64.c
│   └── tests/
│
├── win32/                                # DLLs Win32 (fork Wine 11, ADR-0042)
│   ├── kernel32/
│   ├── user32/
│   ├── gdi32/
│   ├── advapi32/
│   ├── ole32/
│   ├── comctl32/
│   ├── shell32/
│   ├── shlwapi/
│   ├── ws2_32/
│   ├── crypt32/
│   ├── uxtheme/                          # motor temas .msstyles
│   ├── wow64/                            # WOW64 thunks
│   └── patches/                          # parches WinX vs Wine upstream
│
├── csrss/                                # Win32 subsystem server
│   ├── Makefile
│   ├── src/
│   │   ├── main.cpp
│   │   ├── win32subsystem.cpp
│   │   ├── lpc.cpp
│   │   ├── console.cpp
│   │   └── shutdown.cpp
│   └── tests/
│
├── lsass/                                # Local Security Authority
│   ├── Makefile
│   ├── src/
│   │   ├── main.cpp
│   │   ├── auth.cpp
│   │   ├── token.cpp
│   │   └── policy.cpp
│   └── tests/
│
├── services/                             # Service Control Manager NT (Rust)
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs                       # services.exe
│   │   ├── scm.rs
│   │   ├── unit.rs                       # equivalente NT service entry
│   │   ├── deps.rs                       # dependencias entre servicios
│   │   └── builtin/                      # servicios obligatorios Tier 1
│   │       ├── eventlog.rs
│   │       ├── rpcss.rs
│   │       ├── schedule.rs
│   │       ├── winx_firewall.rs
│   │       ├── themes.rs
│   │       ├── audiosrv.rs
│   │       └── winx_update.rs
│   └── tests/
│
├── winx-cmd/                             # shell cmd.exe compatible
│   ├── Makefile
│   ├── src/                              # base ReactOS cmd
│   ├── ai/                               # /?ai integration
│   └── tests/
│
├── winxos-pkg/                             # package manager .wxpkg (Rust)
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs
│   │   ├── manifest.rs                   # parser manifest.toml
│   │   ├── archive.rs                    # tar.zst
│   │   ├── sign.rs                       # minisign verify
│   │   ├── repo.rs                       # repos terceros
│   │   ├── install.rs
│   │   ├── remove.rs
│   │   ├── search.rs
│   │   ├── update.rs
│   │   └── verify.rs
│   ├── manifest.schema.json
│   └── tests/
│
├── winxos-update/                          # update daemon offline-first (Rust)
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs
│   │   ├── poll.rs
│   │   ├── apply.rs
│   │   └── rollback.rs
│   └── tests/
│
└── winxos-installer/                       # installer Live ISO (Rust)
    ├── Cargo.toml
    ├── src/
    │   ├── main.rs
    │   ├── tui/                          # ratatui
    │   ├── gui/                          # cliente web React+MUI/TS servido por winx-jr (ADR-0032)
    │   ├── partition.rs
    │   ├── grub.rs
    │   ├── user.rs
    │   └── firewall_init.rs
    └── assets/
        ├── locale/
        │   ├── es_ES.po
        │   └── en_US.po
        └── keymaps/
```

---

## 4. Tier 2 + Tier 3 — `apps/`

```
apps/
├── README.md
│
│── # === TIER 2 — DESKTOP ===
│
├── winxos-compositor/                      # compositor Wayland (fork wlroots)
│   ├── Makefile
│   ├── src/
│   │   ├── main.c
│   │   ├── output.c
│   │   ├── input.c
│   │   ├── xwayland_glue.c
│   │   ├── nt_window_manager.c           # semántica ventana NT
│   │   └── hidpi.c
│   ├── protocols/                        # extensiones wayland-protocols custom
│   └── tests/
│
├── winx-uxtheme/                         # motor temas .msstyles (Tier 2 client)
│   ├── Makefile
│   ├── src/
│   ├── skins/
│   │   ├── winx-classic/
│   │   ├── winx-modern/
│   │   └── winx-dark/
│   ├── sdk/                              # winx-theme-sdk
│   │   ├── README.md
│   │   ├── template/
│   │   └── tools/msstyles_validator
│   └── tests/
│
├── open-shell/                           # fork Open-Shell
│   ├── upstream/                         # submódulo
│   ├── patches/
│   └── winx-integration/
│       ├── pkg_search.c
│       ├── notifications.c
│       └── ai_hotkey.c
│
├── winxos-settings/                        # ⭐ FLAGSHIP (React 18 + MUI v6 + TS strict sobre winx-jr, ADR-0032)
│   ├── package.json
│   ├── tsconfig.json
│   ├── biome.json
│   ├── manifest.toml                      # manifiesto .wxapp
│   ├── src/
│   │   ├── main.tsx                       # bootstrap React
│   │   ├── app.tsx                        # shell (router + theme + window chrome)
│   │   ├── sections.tsx                   # registro de secciones (React.lazy)
│   │   └── sections/                      # cada sección = módulo React perezoso
│   │       ├── Apariencia.tsx
│   │       ├── Pantalla.tsx
│   │       ├── Sistema.tsx
│   │       ├── Red.tsx
│   │       ├── Privacidad.tsx
│   │       ├── JarWinX.tsx
│   │       ├── Usuarios.tsx
│   │       ├── Servicios.tsx
│   │       ├── Almacenamiento.tsx
│   │       ├── Energia.tsx
│   │       └── TweakCenter.tsx
│   ├── host/                              # binding nativo (Rust) opcional para ops privilegiadas
│   │   ├── Cargo.toml
│   │   └── src/
│   ├── assets/
│   │   ├── i18n/
│   │   │   ├── es_ES.json
│   │   │   └── en_US.json
│   │   └── icons/
│   └── tests/
│
├── jarwinx-files/                           # explorador greenfield React+MUI/TS (ADR-0034)
│   ├── package.json
│   ├── tsconfig.json
│   ├── manifest.toml
│   ├── src/
│   │   ├── main.tsx
│   │   ├── app.tsx                        # window chrome (close/min/max siempre visibles)
│   │   ├── views/                         # Icons, Details, Tiles, Columns (componentes MUI)
│   │   ├── contextmenu/                   # Menu+MenuItem MUI; clic derecho universal
│   │   ├── tooltips/                      # Tooltip MUI on-hover en iconos/botones-icono
│   │   └── search/                        # search bar + paleta Ctrl+Shift+P
│   ├── host/                              # binding nativo (Rust): @winxos/fs, NT paths, Tantivy
│   │   ├── Cargo.toml
│   │   └── src/
│   └── tests/
│
├── winx-terminal/                         # React+MUI+xterm.js (ADR-0059, retira fork foot)
│   ├── upstream/
│   ├── patches/
│   └── winx-integration/
│       ├── wayland_renderer.c
│       └── jarwinx_shell_panel.c
│
├── winx-taskmgr/                         # fork ReactOS taskmgr + IA tab
│   ├── upstream/
│   ├── patches/
│   └── winx-ia/
│       └── models_panel.cpp             # panel winx-models (API compat Ollama :11434)
│
├── winx-applets/                         # applets esenciales
│   ├── notepad/                          # ReactOS base
│   ├── calc/
│   ├── mspaint/
│   ├── regedit/
│   ├── wordpad/
│   ├── winx-charmap/                     # propio
│   └── winx-snipping/                    # propio
│
│── # === TIER 3 — SERVICIOS ===
│
├── jarwinx-shell/                           # fork opencode (JarWinX Shell)
│   ├── upstream/
│   ├── patches/
│   ├── src/
│   │   ├── main.ts
│   │   ├── models_client.ts             # cliente API compat Ollama de winx-models (:11434)
│   │   ├── aki_client.ts                 # conecta a /run/winx/aki.sock
│   │   ├── conversation.ts
│   │   ├── tool_executor.ts
│   │   └── voice_bridge.ts               # opcional, si winx-speech instalado
│   ├── prompts/                          # system prompts
│   └── tests/
│
├── winx-models/                          # runtime LLM local (backend de jarwinx-shell)
│   ├── winx-llama-server/                # servidor estático llama.cpp (loopback :11435)
│   ├── shim/                             # shim API compatible Ollama en 127.0.0.1:11434
│   ├── cli/                              # winx-models list/pull/default
│   ├── models/                           # Qwen2.5 0.5B/1.5B (Apache-2.0) horneados en la ISO
│   └── tests/
│
├── winx-speech/                          # STT + TTS
│   ├── Makefile
│   ├── daemon/                           # winx-speechd (C++)
│   │   ├── src/
│   │   │   ├── main.cpp
│   │   │   ├── pipewire_capture.cpp
│   │   │   ├── whisper_engine.cpp
│   │   │   ├── piper_engine.cpp
│   │   │   ├── espeak_fallback.cpp
│   │   │   └── ipc_socket.cpp            # /run/winx/speech.sock
│   │   └── tests/
│   ├── engines/
│   │   ├── whisper.cpp/                  # submódulo ggml-org/whisper.cpp
│   │   └── piper/                        # submódulo OHF-Voice/piper1-gpl
│   ├── models/                           # script descarga (no commit binarios)
│   │   ├── download_models.sh
│   │   └── manifest.toml
│   ├── sapi-compat/                      # ⏳ v1.x, no v1.0
│   │   └── README.md
│   └── tools/                            # MCP tools speech.tts / speech.stt
│
├── winx-jr/                              # WinX JS Runtime (fork Bun)
│   ├── upstream/                         # submódulo oven-sh/bun
│   ├── patches/
│   │   ├── 0001-winx-nt-ffi.patch
│   │   ├── 0002-winx-targets.patch       # target=winx-x86_64 / winx-aarch64
│   │   └── 0003-jsc-dynamic-link.patch
│   ├── winx-bindings/
│   │   ├── desktop/                      # @winxos/desktop
│   │   ├── registry/                     # @winxos/registry
│   │   ├── aki/                          # @winxos/aki (MCP client)
│   │   ├── speech/                       # @winxos/speech
│   │   ├── pkg/                          # @winxos/pkg
│   │   └── web-bridge/                   # @winxos/web-bridge (dual native/browser, v1.3)
│   ├── sdk/                              # winx-app-framework
│   │   ├── templates/
│   │   │   ├── winx-app/                 # bun create winx-app
│   │   │   ├── winx-applet/
│   │   │   └── winx-mcp-tool/
│   │   ├── cli/                          # winx-af CLI
│   │   └── docs/
│   └── tests/
│
├── winx-firewall-gui/                    # GUI nftables (GTK4 + Rust) — catálogo §4
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs
│   │   ├── gtk_ui.rs
│   │   ├── nftables_backend.rs           # habla con servicio SCM `WinXFirewall`
│   │   ├── per_process.rs                # cgroup → nftables mark
│   │   └── ai_explain.rs                 # jarwinx-shell explain firewall
│   └── tests/
│
├── winxos-store-gui/                       # cliente Store React+MUI/TS sobre winx-jr — catálogo §4
│   ├── package.json
│   ├── tsconfig.json
│   ├── manifest.toml
│   ├── src/
│   │   ├── main.tsx
│   │   ├── app.tsx                        # window chrome (close siempre presente)
│   │   ├── RepoBrowser.tsx
│   │   ├── Installer.tsx
│   │   └── SignatureVerify.tsx
│   ├── host/                              # binding nativo (Rust): apt, minisign, pkg DB
│   │   ├── Cargo.toml
│   │   └── src/
│   └── tests/
│
├── jarwinx-mesh/                           # ⏳ v1.x — federación Inter-WinX (Tier 3, opt-in)
│   ├── README.md                         # ver 08_InterWinX_com.md y futuro ADR
│   ├── Cargo.toml                        # daemon Rust (jarwinx-meshd)
│   ├── src/
│   │   ├── main.rs                       # bootstrap, supervisión, signals
│   │   ├── transport.rs                  # TCP/QUIC :4744, mTLS 1.3 + Noise XX
│   │   ├── handshake.rs                  # wxmesh/1 handshake CBOR JSON-RPC 2.0
│   │   ├── identity.rs                   # Ed25519 node identity, key rotation
│   │   ├── peer_store.rs                 # peers conocidos, trust state
│   │   ├── discovery.rs                  # mDNS (LAN) + manual + invite tokens
│   │   ├── cap_engine.rs                 # capability-based ACL, deny-all
│   │   ├── mcp_proxy.rs                  # proxy → /run/winx/aki.sock (Tier 0)
│   │   ├── audit.rs                      # append-only /var/log/winx/mesh-audit.log
│   │   └── revocation.rs                 # CRL de peers/identidades
│   ├── caps/                             # definición de capabilities federables
│   │   └── default-deny.toml
│   ├── cli/                              # jarwinx-mesh-cli (pair, list, revoke, status)
│   │   └── src/main.rs
│   └── tests/
│
├── jarwinx-flow/                              # ⏳ v1.1 — motor no-code (Tier 3, ADR-0027)
│   ├── README.md
│   ├── daemon/                            # jarwinx-flowd (Rust)
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── main.rs
│   │       ├── engine.rs                  # ejecución de flows
│   │       ├── triggers.rs                # cron, webhook, fs-watch
│   │       ├── nodes/                     # catálogo de nodos
│   │       └── ipc_socket.rs              # /run/winx/flow.sock
│   ├── ui/                                # jarwinx-flow-ui (.wxapp)
│   │   ├── package.json
│   │   └── src/                           # React + MUI + @xyflow
│   └── tests/
│
├── jarwinx-server/                            # ⏳ v1.3 — acceso remoto vía navegador (Tier 3, ADR-0028)
│   ├── README.md
│   ├── daemon/                            # jarwinx-serverd (Rust + Axum)
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── main.rs
│   │       ├── http.rs                    # TLS 1.3, HTTP/2
│   │       ├── auth.rs                    # token + WebAuthn
│   │       ├── ws_bridge.rs               # WebSocket ↔ AKI
│   │       ├── apps_bridge.rs             # .wxapp → web
│   │       └── ipc_socket.rs              # /run/winx/jarwinx-server.sock
│   ├── web-shell/                         # jarwinx-web-shell (.wxapp web)
│   │   ├── package.json
│   │   └── src/                           # React + MUI + @winxos/web-bridge
│   └── tests/
│
└── jarwinx-meet/                              # ⏳ v1.2 — meeting assistant (Tier 3, JarWinX Meet)
    ├── README.md                          # referencia clean-room: project-raven (MIT)
    ├── daemon/                            # jarwinx-meetd (Rust)
    │   ├── Cargo.toml
    │   └── src/
    │       ├── main.rs
    │       ├── pipewire_capture.rs         # sistema + microfono
    │       ├── aec_pipewire.rs             # module-echo-cancel (WebRTC AEC3)
    │       ├── speech_client.rs            # IPC con /run/winx/speech.sock
    │       ├── ai_client.rs                # IPC con jarwinx-shell
    │       ├── session_store.rs            # rusqlite
    │       └── ipc_socket.rs               # /run/winx/meet.sock
    ├── ui/                                # .wxapp sobre winx-jr
    │   ├── package.json
    │   └── src/
    │       ├── overlay.tsx                 # wlr-layer-shell stealth overlay
    │       ├── dashboard.tsx
    │       ├── settings.tsx
    │       └── onboarding.tsx
    ├── rag/                               # embeddings locales + indexado
    │   ├── embedder.rs                    # Candle o llama.cpp
    │   └── vector_store.rs                # sqlite-vss o hnsw-rs
    ├── modes/                             # perfiles IA (TOML)
    │   ├── meeting.toml
    │   ├── interview.toml
    │   └── sales.toml
    ├── mcp-tools/                         # jarwinx-meet-mcp
    │   └── src/                           # meet.transcript_get / session_summarize / mode_set
    ├── models/                            # scripts de descarga (no commit binarios)
    │   └── download_embeddings.sh
    └── tests/
```

---

## 5. Tier 4 — `addons/`

> **Importante**: `addons/` contiene únicamente manifests `.wxpkg` y scripts de build/empaquetado para terceros. El código upstream se mantiene como submódulo o se descarga en build-time.

```
addons/
├── README.md
├── catalog.toml                          # lista oficial v1.0
│
├── vscodium/
│   ├── manifest.toml
│   ├── build.sh
│   ├── patches/                          # disable telemetry, etc.
│   └── winx-mcp-extension/               # extensión VSCode para AKI
│       ├── package.json
│       └── src/extension.ts
│
├── libreoffice/
│   ├── manifest.toml
│   ├── build.sh
│   └── mcp-tools/                        # docs.write_document, etc.
│
├── marktext/
│   ├── manifest.toml
│   └── build.sh
│
├── jarwinx-tweaks/                           # fork PowerToys, marca JarWinX Tweaks
│   ├── manifest.toml
│   ├── build.sh
│   └── patches/
│
├── opencode-agents/
│   ├── manifest.toml
│   └── build.sh
│
├── wireshark/
│   └── manifest.toml
│
├── zabbix-agent/
│   └── manifest.toml
│
├── firefox-esr/
│   ├── manifest.toml
│   └── patches/                          # widevine off, telemetry off
│
├── gimp/
│   └── manifest.toml
│
├── inkscape/
│   └── manifest.toml
│
├── krita/
│   └── manifest.toml
│
├── obs-studio/
│   └── manifest.toml
│
├── vlc/
│   └── manifest.toml
│
├── thunderbird/
│   ├── manifest.toml
│   └── patches/
│
├── keepassxc/
│   └── manifest.toml
│
├── syncthing/
│   └── manifest.toml
│
├── powershell-core/
│   └── manifest.toml
│
├── git/
│   └── manifest.toml
│
├── openssh/
│   └── manifest.toml
│
└── wxapp-examples/                       # apps .wxapp de referencia
    ├── winx-settings-extensions/
    ├── winx-notes/
    ├── winx-clipboard-manager/
    └── winx-quick-launcher/
```

---

## 6. `toolchain/`

```
toolchain/
├── README.md
│
├── crosscompile/
│   ├── x86_64-winx-linux-gnu/
│   │   ├── setup.sh
│   │   └── sysroot/                      # generado, no commit
│   ├── aarch64-winx-linux-gnu/
│   │   ├── setup.sh
│   │   └── sysroot/
│   ├── x86_64-winx-pe/                   # llvm-mingw
│   │   └── setup.sh
│   └── aarch64-winx-pe/
│       └── setup.sh
│
├── mkosi/                                # configs ISO builder
│   ├── mkosi.defaults
│   ├── mkosi.x86_64.conf
│   ├── mkosi.aarch64.conf
│   ├── variants/
│   │   ├── minimal.conf
│   │   ├── desktop.conf
│   │   └── ai.conf
│   ├── mkosi.skeleton/                   # archivos preinstalados en ISO
│   └── mkosi.postinst                    # scripts post-instalación
│
├── grub/
│   ├── theme-winx/                       # tema GRUB visual
│   └── scripts/
│
├── reproducible-build/
│   ├── SOURCE_DATE_EPOCH                 # fijado por release
│   ├── diffoscope.sh
│   └── verify.sh
│
├── signing/
│   ├── README.md                         # cómo verificar minisign
│   ├── public-keys/
│   └── sign-release.sh                   # firma ISO + paquetes
│
├── scripts/
│   ├── bootstrap.sh                      # bootstrap completo desde host limpio
│   ├── bootstrap.ps1                     # idem en Windows 11 (pwsh 7+)
│   ├── vbox-test.sh                      # ISO acceptance VBox CLI (Linux/WSL)
│   ├── vbox-test.ps1                     # ISO acceptance VBox CLI (Windows)
│   ├── make-iso.sh
│   ├── make-pkg.sh
│   └── release.sh
│
└── templates/
    └── fork-skeleton/                    # skeleton canónico para nuevos forks (ADR-0016)
        ├── README.md
        ├── UPSTREAM.md                   # upstream URL + tag + sync policy
        ├── patches/                      # parches WinX vs upstream
        ├── upstream/                     # submódulo (no commit contenido)
        └── .upstream-sync.toml           # config sync automático
```

---

## 7. `packages/`

```
packages/
├── README.md
├── index.toml                            # índice del repo
├── pool/                                 # pool de .wxpkg firmados
│   ├── x86_64/
│   └── aarch64/
├── keys/                                 # claves públicas maintainers
│   └── *.pub
└── metadata/                             # cache metadatos
```

---

## 8. `tests/`

```
tests/
├── README.md
│
├── unit/                                 # delegado a cada componente; aquí solo cross-component
│
├── integration/
│   ├── qemu/
│   │   ├── x86_64/
│   │   │   ├── boot-to-cmd.sh
│   │   │   ├── boot-to-desktop.sh
│   │   │   ├── wine-notepad.sh
│   │   │   └── jarwinx-shell-tools.sh
│   │   └── aarch64/
│   │       ├── boot-to-cmd.sh
│   │       ├── boot-to-desktop.sh
│   │       ├── fex-emu-notepad.sh        # apps Win32 x86-64 en ARM
│   │       └── jarwinx-shell-tools.sh
│   ├── virtualbox/                       # acceptance ISO en host dev (Win 11). Solo x86_64.
│   │   ├── README.md                     # ver ADR-0013
│   │   ├── .gitignore                    # _logs/, *.vdi
│   │   ├── _logs/                        # artefactos serial.log + screenshot.png
│   │   └── x86_64/
│   │       ├── boot-minimal.ps1          # acceptance winx-minimal
│   │       ├── boot-desktop.ps1          # acceptance winx-desktop
│   │       └── boot-full.ps1             # acceptance winx-full
│   ├── win32-compat/                     # WineHQ DB style tests
│   │   ├── libreoffice.sh
│   │   ├── 7zip.sh
│   │   ├── notepadplusplus.sh
│   │   └── firefox-windows.sh
│   └── mcp-tools/
│       ├── process_list.test.ts
│       ├── fs_search.test.ts
│       └── ...
│
├── privacy/                              # auditoría privacidad
│   ├── tcpdump-egress.sh                 # cero bytes no autorizados 24h
│   ├── no-telemetry-strings.sh           # grep binarios
│   └── hwid-leak-check.sh
│
├── perf/
│   ├── boot-time.sh
│   ├── ram-idle.sh
│   ├── syscall-overhead.sh
│   └── wine-overhead.sh
│
└── reproducible/
    ├── build-twice.sh                    # hash idéntico 2 runs
    └── compare-runners.sh                # hash idéntico 2 máquinas
```

---

## 9. `docs/`

```
docs/
├── README.md
├── book.toml                             # mdbook config
├── src/
│   ├── SUMMARY.md
│   ├── architecture/
│   │   ├── tier0-kernel.md
│   │   ├── tier1-base.md
│   │   ├── tier2-desktop.md
│   │   ├── tier3-services.md
│   │   └── tier4-addons.md
│   ├── howto/
│   │   ├── build-from-source.md
│   │   ├── cross-compile.md
│   │   ├── create-wxpkg.md
│   │   ├── create-wxapp.md
│   │   ├── write-mcp-tool.md
│   │   └── theme-msstyles.md
│   ├── reference/
│   │   ├── nt-syscalls.md                # generado de syscalls.def
│   │   ├── mcp-tools.md
│   │   ├── wxpkg-format.md
│   │   ├── wxapp-format.md
│   │   └── filesystem-layout.md
│   └── contributing/
│       ├── style-guide.md
│       ├── commit-format.md
│       ├── pr-template.md
│       └── security.md
│
└── decisions/                            # Architecture Decision Records
    ├── README.md                         # índice + convención + plantilla
    ├── ADR-0001-four-tier-separation.md
    ├── ADR-0002-multi-architecture.md
    ├── ADR-0003-privacy-by-design.md
    ├── ADR-0004-license-and-osi-only-dependencies.md
    ├── ADR-0005-upstream-sync-policy.md
    ├── ADR-0006-winx-self-hosting.md
    ├── ADR-0007-rebranding-winxos-jarwinx.md
    ├── ADR-0008-abi-freeze-v1-rf3.md
    ├── ADR-0009-linux-base-and-winx-nt.md
    ├── ADR-0010-aki-mcp-broker-tier0.md
    ├── ADR-0011-filesystem-virtual-namespace.md
    ├── ADR-0012-tier0-artifact-cache.md
    ├── ADR-0013-ntsync-nt-synchronization.md
    ├── ADR-0014-btrfs-ab-rootfs-atomic-updates.md
    ├── ADR-0015-npu-gpu-inference-backends.md
    ├── ADR-0016-aki-hardened-isolation.md
    ├── ADR-0017-aki-clipboard-tools.md
    ├── ADR-0018-winx-splash-matrix-ui.md
    ├── ADR-0019-ntdll-fork-strategy.md
    ├── ADR-0020-win32-dlls-fork-strategy.md
    ├── ADR-0021-libc-glibc-vs-musl.md
    ├── ADR-0022-wine11-arm64ec-hangover.md
    ├── ADR-0023-parallel-boot-instrumentation.md
    ├── ADR-0024-verified-boot-dm-verity.md
    ├── ADR-0025-memory-hardening-cfi-mte.md
    ├── ADR-0026-tier2-compositor-wlroots-greenfield.md
    ├── ADR-0027-winx-motion-graphics-language.md
    ├── ADR-0028-tier2-ui-toolkit-react-mui.md
    ├── ADR-0029-winx-panel-react-mui.md
    ├── ADR-0030-jarwinx-files-react-mui.md
    ├── ADR-0031-compositor-direct-scanout-vrr.md
    ├── ADR-0032-jarwinx-orb-desktop.md
    ├── ADR-0033-glass-design-system.md
    ├── ADR-0034-jarwinx-meet.md
    ├── ADR-0035-bun-as-winx-jr-runtime.md
    ├── ADR-0036-jarwinx-flow-nocode-engine.md
    ├── ADR-0037-jarwinx-server-remote-browser-access.md
    ├── ADR-0038-jarwinx-mesh-p2p-mdns.md
    ├── ADR-0039-firewall-gui-react-mui.md
    ├── ADR-0040-ai-model-autoselection-by-hardware.md
    ├── ADR-0041-mesh-postquantum-mlkem.md
    ├── ADR-0042-alia-llm-provider-v2.md
    ├── ADR-0043-live-iso-workstation-tier4.md
    ├── ADR-0044-store-and-update-server.md
    ├── ADR-0045-reproducible-builds-and-signing.md
    ├── ADR-0046-virtualbox-cli-iso-testing.md
    ├── ADR-0047-dual-iso-pipeline.md
    ├── ADR-0048-audit-close-pass.md
    ├── ADR-0049-live-iso-gui-weston14.md
    ├── ADR-0050-sbom-slsa-attestation.md
    ├── ADR-0051-winx-runtime-multiplatform.md
    ├── ADR-0052-webview-backend-wry.md
    ├── ADR-0053-aki-shim-userspace.md
    ├── ADR-0054-registry-emulation-sqlite.md
    ├── ADR-0055-distribution-strategy.md
    ├── ADR-0056-uxtheme-tier1.md
    ├── ADR-0057-intelligence-jarwinx-shell-relation.md
    └── ADR-0058-hosts-segmented-bundles.md
```

---

## 10. `.github/`

```
.github/
├── PROJECT-GUIDELINES.md               # ⭐ instrucciones agentes IA
├── CODEOWNERS
├── PULL_REQUEST_TEMPLATE.md
├── ISSUE_TEMPLATE/
│   ├── bug_report.md
│   ├── feature_request.md
│   ├── design_discussion.md
│   ├── security_disclosure.md
│   └── config.yml
├── workflows/
│   ├── ci-build.yml                      # build x86_64 + aarch64
│   ├── ci-test.yml                       # QEMU tests ambas arch
│   ├── ci-lint.yml
│   ├── ci-privacy-audit.yml
│   ├── ci-reproducible-check.yml
│   ├── release.yml
│   └── docs-publish.yml
└── dependabot.yml                        # solo para deps OSS controladas
```

---

## 11. Convenciones de nombres

### 11.1 Directorios y ficheros

- `kebab-case` para directorios y nombres de paquete (`winxos-pkg`, `winxos-settings`).
- `snake_case` para módulos Rust/Python.
- `PascalCase` para clases C++/TypeScript.
- `MAYUSCULAS` para documentos raíz tipo `LICENSE`, `README.md`.

### 11.2 Ramas git

- `main` — producción/release tags.
- `dev` — integración continua.
- `agent/<nombre>/<tier>-<descripcion>` — ramas de agentes IA.
- `feat/<tier>-<descripcion>` — features humanas.
- `fix/<tier>-<descripcion>` — bugfixes.
- `release/v<X.Y>` — preparación release.

### 11.3 Tags

- `v0.X.Y` — pre-release.
- `v1.0.0`, `v1.0.1`, ... — releases producción.
- Cada tag firmado con minisign + GPG.

---

## 12. Submódulos git

Forks de proyectos OSS grandes se mantienen como **submódulos** apuntando a forks WinX en Gitea self-hosted:

| Submódulo                               | Upstream                         | Fork WinX                   |
| --------------------------------------- | -------------------------------- | --------------------------- |
| `kernel/linux-fork/upstream/`           | github.com/torvalds/linux        | gitea.winx/forks/linux      |
| `subsystems/winx-libc/upstream/`        | sourceware.org/glibc             | gitea.winx/forks/glibc      |
| `subsystems/<dll>/upstream/` (6 DLLs)   | gitlab.winehq.org/wine/wine      | gitea.winx/forks/wine       |
| `apps/open-shell/upstream/`             | github.com/Open-Shell            | gitea.winx/forks/open-shell |
| `apps/jarwinx-files/upstream/`             | github.com/files-community/files | gitea.winx/forks/files      |
| `apps/winx-terminal/upstream/`           | github.com/xtermjs/xterm.js    | gitea.winx/forks/terminal   |
| `apps/jarwinx-shell/upstream/`             | github.com/anomalyco/opencode    | gitea.winx/forks/opencode   |
| `apps/winx-speech/engines/whisper.cpp/` | github.com/ggml-org/whisper.cpp  | (tracked tag)               |
| `apps/winx-speech/engines/piper/`       | github.com/OHF-Voice/piper1-gpl  | (tracked tag)               |
| `apps/winx-jr/upstream/`                | github.com/oven-sh/bun           | gitea.winx/forks/bun        |

Política: actualizar submódulos por PR explícito; bumps requieren revisar parches WinX.

---

## 13. Ficheros que NO entran en el repo

Añadir a `.gitignore`:

```
# Build artifacts
build/
target/
out/
*.o, *.a, *.so, *.dylib, *.exe, *.dll
*.wxpkg
*.iso
*.img

# Toolchain
toolchain/crosscompile/*/sysroot/

# Modelos LLM/voz (descargar con scripts)
**/models/*.gguf
**/models/*.bin
**/models/*.onnx

# Caches IDE
.vscode/
.idea/
*.swp

# Logs
*.log
/var/

# Submodule clean state
*.orig
```

---

## 14. Estado inicial del scaffolding

Al ejecutar `./toolchain/scripts/bootstrap.sh` por primera vez en un host limpio:

1. Verifica dependencias del host (GCC 13, Clang 18, Rust 1.79+, Zig 0.13, mkosi, qemu, **VBoxManage** opcional para `vbox-test`, minisign).
2. Inicializa submódulos (forks Gitea).
3. Aplica parches WinX a cada submódulo.
4. Crea symlinks de sysroots.
5. Lista próximos pasos según target (`make iso-x86_64-minimal`, etc.).

**Resultado**: árbol funcional listo para `make all ARCH=x86_64` o `make all ARCH=aarch64`.

---

## 15. Diagrama resumen tier ↔ directorio

```
┌─────────────────────────────────────────────────────────────────┐
│ Tier 4  ADDONS         addons/                                  │
├─────────────────────────────────────────────────────────────────┤
│ Tier 3  SERVICIOS      apps/jarwinx-shell/                         │
│                        apps/winx-speech/                        │
│                        apps/winx-jr/                            │
│                        apps/winx-firewall-gui/                  │
│                        apps/winxos-store-gui/                     │
│                        apps/jarwinx-flow/            (⏳ v1.1)     │
│                        apps/jarwinx-mesh/            (⏳ v1.3)     │
│                        apps/jarwinx-meet/            (⏳ v1.2)     │
│                        apps/jarwinx-server/          (⏳ v1.3)     │
├─────────────────────────────────────────────────────────────────┤
│ Tier 2  DESKTOP        apps/winxos-compositor/                    │
│                        apps/winx-uxtheme/                       │
│                        apps/open-shell/                         │
│                        apps/winxos-settings/                      │
│                        apps/jarwinx-files/                         │
│                        apps/winx-terminal/                       │
│                        apps/winx-taskmgr/                       │
│                        apps/winx-applets/                       │
├─────────────────────────────────────────────────────────────────┤
│ Tier 1  SISTEMA BASE   subsystems/                              │
│                          ├── winxos-init/                         │
│                          ├── winx-libc/                         │
│                          ├── ntdll/                             │
│                          ├── win32/                             │
│                          ├── csrss/  lsass/  services/          │
│                          ├── winx-cmd/                          │
│                          ├── winxos-pkg/                          │
│                          ├── winxos-update/                       │
│                          └── winxos-installer/                    │
├─────────────────────────────────────────────────────────────────┤
│ Tier 0  KERNEL         kernel/                                  │
│                          ├── linux-fork/                        │
│                          ├── winx-nt/                           │
│                          ├── aki/                               │
│                          ├── hal/{x86_64,aarch64}/              │
│                          └── boot/                              │
└─────────────────────────────────────────────────────────────────┘

Soporte transversal: toolchain/  packages/  tests/  docs/  .github/
```

---

## 16. Infraestructura externa (repos hermanos)

El backend de distribución y actualizaciones vive **fuera** del repo `winx/` principal, en dos
repositorios hermanos dentro de la organización `winx-org`. Estos repos se despliegan en VPS
Ubuntu 24.04 LTS y exponen APIs HTTPS públicas. Ver [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)
para el diseño completo.

```
winx-org/
├── winx/                       # este repo (Tier 0-4, ISOs, toolchain)
├── winx-store-server/          # backend Tier 4 distribution (Rust + PostgreSQL + MinIO)
│   ├── crates/store-api/
│   ├── crates/store-core/
│   ├── crates/store-db/
│   ├── crates/store-storage/
│   ├── crates/store-index/
│   ├── crates/store-signer/
│   ├── crates/store-cli/         # winx-storectl (admin)
│   ├── openapi/store.v1.yaml     # ⚠ contrato ABI cliente/servidor
│   ├── migrations/
│   ├── deploy/{docker-compose.yml,nginx/,systemd/,ansible/}
│   └── docs/{architecture,publisher-guide,mirror-guide}.md
│
└── winx-update-server/         # backend Tier 0/1 system update (Rust + PostgreSQL + MinIO)
    ├── crates/update-api/
    ├── crates/update-core/
    ├── crates/update-db/
    ├── crates/update-storage/
    ├── crates/update-policy/
    ├── crates/update-deltagen/
    ├── crates/update-signer/
    ├── crates/update-cli/        # winx-updatectl (release manager)
    ├── openapi/update.v1.yaml    # ⚠ contrato ABI cliente/servidor
    ├── policies/                 # YAML firmados por canal
    ├── migrations/
    ├── deploy/{docker-compose.yml,nginx/,systemd/}
    └── docs/{architecture,release-manager,rollout-strategy}.md
```

### 16.1 Acoplamiento con el repo `winx/`

| Cliente en `winx/` | Servidor en repo hermano | Contrato compartido |
| --- | --- | --- |
| `subsystems/winxos-pkg/` | `winx-store-server` | `openapi/store.v1.yaml` |
| `apps/winxos-store-gui/` (GUI (React+MUI sobre winx-jr)) | `winx-store-server` | `openapi/store.v1.yaml` |
| `subsystems/winxos-update/` | `winx-update-server` | `openapi/update.v1.yaml` |

El contrato OpenAPI se versiona en cada servidor y se importa como dependencia de build en el
cliente (codegen vía `progenitor` o `oapi-codegen`). Cualquier cambio breaking en v1 requiere
bump a `v2` y mantener ambos endpoints durante una ventana de transición.

### 16.2 Dominios y claves

Dominios oficiales: `store.winxos.eu`, `cdn.store.winxos.eu`, `update.winxos.eu`, `cdn.update.winxos.eu`,
`keys.winxos.eu`, `mirror.winxos.eu`, `status.winxos.eu`.

Claves de firma minisign:

- `store.pub` — firma de `index.json` y artefactos del Store. Rotacion independiente.
- `update.pub` — firma de manifests y bundles de System Update. Rotacion independiente.
- `iso.pub` — firma de ISOs oficiales del repo `winx/` (Tier 0). Independiente de Store/Update.

Las tres claves viven en hosts air-gapped distintos y se publican vía `https://keys.winxos.eu`.

### 16.3 Reglas para agentes IA

- No mezclar código de `winx/` con `winx-store-server/` o `winx-update-server/` en el mismo PR.
- Cambios en `openapi/*.v1.yaml` requieren aprobación humana (ver [.github/PROJECT-GUIDELINES.md](../.github/PROJECT-GUIDELINES.md) §8.3).
- Despliegues y rotaciones de claves nunca son ejecutados por un agente.

---

**Documentos relacionados**: [README.md](../README.md) · [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) · [02_Sistema_Base.md](02_Sistema_Base.md) · [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) · [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) · [05_ISO_v1_MVP.md](05_ISO_v1_MVP.md) · [06_Fuentes_OSS.md](06_Fuentes_OSS.md) · [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md) · [08_InterWinX_com.md](08_InterWinX_com.md) · [09_JarWinX_Server.md](09_JarWinX_Server.md) · [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) · [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md) · [.github/PROJECT-GUIDELINES.md](../.github/PROJECT-GUIDELINES.md)
