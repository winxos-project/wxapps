# 03 — Tier 2 (Desktop) + Tier 3 (Servicios)

> **Tier 2** es el entorno gráfico esencial: compositor, shell, panel de control, explorador, terminal y applets. Necesario para WinX como sistema de escritorio.
> **Tier 3** son los servicios userspace opcionales: asistente IA, motor de voz, runtime JavaScript, firewall GUI y cliente del Store. No bloquean el arranque del sistema.

---

# TIER 2 — Desktop

## 1. Compositor — winxos-compositor

| Aspecto      | Valor                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base         | greenfield sobre **wlroots 0.20.x + SceneFX 0.5** (librería, sin fork propio); el prefix de build `repos/wlroots` evoluciona a 0.21                                   |
| Protocolo    | Wayland nativo + XWayland para apps X11/legacy                                                                                                                        |
| Lenguaje     | **C**                                                                                                                                                                 |
| Arquitectura | x86-64 + aarch64                                                                                                                                                      |
| GPU backend  | **SceneFX/GLES2** (glass) con fallback **pixman** (`winxos-compositor-soft`); Vulkan opcional sin glass. Cadena de sesión glass→soft→**Weston** (fallback de bringup) |
| Licencia     | MIT (código WinX original); wlroots/SceneFX MIT                                                                                                                       |
| ADR          | [ADR-0026](decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md), [ADR-0073](decisions/ADR-0073-software-render-gpu-fallback.md)                                 |

Características:

- HiDPI nativo (escalado fraccional 1.0–3.0).
- Multi-monitor con disposiciones NT-compatible.
- Composición HDR (donde GPU lo soporta).
- Captura de pantalla NT API (`BitBlt`-equivalente vía wayland-protocols).
- Integración UxTheme para decoración de ventanas.

## 2. UxTheme engine — winx-uxtheme

| Aspecto        | Valor                                    |
| -------------- | ---------------------------------------- |
| Base           | ReactOS `dll/win32/uxtheme/`             |
| Formato        | `.msstyles` (compatible Windows XP/7/10) |
| Skins built-in | WinX-Classic, WinX-Modern, WinX-Dark     |
| SDK            | `winx-theme-sdk` (Tier 1 install)        |

## 3. Shell — Open-Shell + winx-shell

Open-Shell (MIT) proporciona menú inicio + taskbar. WinX añade:

- Integración nativa con `winxos-pkg` (búsqueda de apps + instalación).
- Notification area conectada a `EventLog`.
- Hotkey configurable para invocar JarWinX Shell (Win+A por defecto).

## 4. WinX Settings (FLAGSHIP)

Centro de control unificado del SO. **React 18 + MUI v6 + TypeScript** (strict) ejecutado por **`winx-jr`** (runtime fork de Bun) sobre **WebView WPE/WebKit** en sesión Wayland nativa. Ver [ADR-0028](decisions/ADR-0028-tier2-ui-toolkit-react-mui.md).

```
WinX Settings
├── Apariencia       Temas .msstyles, fondo, fuentes, cursor
├── Pantalla         Resolución, escalado, multi-monitor, HDR
├── Sistema          Info HW, rendimiento, gestión memoria, IRQL viewer
├── Red              NICs, Wi-Fi, VPN, Unbound DoH config
├── Privacidad       Telemetría (siempre OFF, no editable), permisos cámara/mic, logs
├── IA / MCP         Modelos winx-models, agentes, permisos por tool MCP
├── Usuarios         Cuentas locales, SIDs, ACL groups
├── Servicios        SCM browser (services.exe)
├── Almacenamiento   Particiones, montajes NT \??\, S.M.A.R.T.
├── Energía          Suspend/hibernate, profiles
└── Tweak Center     Servicios desactivables, boot options, Wine prefixes
```

Cada sección es un módulo React perezoso (`React.lazy` + dynamic import), no un `.so`. SDK en `apps/SDK/` (TypeScript) define el contrato `SectionDescriptor` para plugins comunitarios.

## 5. JarWinX Files

Greenfield, **React 18 + MUI v6 + TypeScript** (strict) sobre **`winx-jr`** + WebView WPE/WebKit (Wayland). Ver [ADR-0030](decisions/ADR-0030-jarwinx-files-react-mui.md). Sin dependencias de UWP/WinUI ni Qt.

- Render Wayland nativo vía WPE.
- Acceso a paths NT (`\??\C:\`) y POSIX (`/`) vía `@winxos/fs` (host nativo Rust).
- Vistas: Iconos, Detalles, Mosaicos, Columnas (NT-style) implementadas como componentes MUI.
- Integración Open-Shell + winx-terminal + JarWinX Shell (clic derecho → "preguntar a IA").
- Búsqueda local con índice (Tantivy, Rust) expuesto vía host nativo.

> **ADR-0025** (greenfield) ha sido **superseded por ADR-0032/0034**: la decisión vigente es React+MUI sobre `winx-jr`, no Qt6.

## 6. winx-terminal

Terminal oficial **React 18 + MUI v6 + xterm.js v5** sobre `winx-jr` ([ADR-0059](decisions/ADR-0059-winx-terminal-react-mui.md), retira el fork de `foot`):

- Profiles: cmd, bash, PowerShell (si instalado), WSL (si instalado).
- PTY vía AKI (`process.write`/`process.resize`, ADR-0060); panel lateral JarWinX Shell embebido.
- Tema Glass, pestañas/splits; emulación `xterm-256color` completa.

## 7. WinX Task Manager

Fork de **ReactOS taskmgr**:

- Pestañas: Procesos, Performance, App History, Detalles, Services, IA.
- Pestaña **IA**: modelos winx-models cargados, VRAM, tokens/s, agentes MCP activos.

## 8. Applets esenciales del Sistema

| Applet          | Base    | Función                    |
| --------------- | ------- | -------------------------- |
| `notepad`       | ReactOS | Editor texto               |
| `calc`          | ReactOS | Calculadora científica     |
| `mspaint`       | ReactOS | Editor gráfico básico      |
| `regedit`       | ReactOS | Editor de registro         |
| `wordpad`       | ReactOS | Editor RTF                 |
| `winx-charmap`  | propio  | Mapa de caracteres Unicode |
| `winx-snipping` | propio  | Captura de pantalla        |

---

# TIER 3 — Servicios

> Los servicios Tier 3 son daemons opcionales. Cada uno expone tools MCP al AKI. No arrancan en boot mínimo; se activan en `WinX Settings → Servicios` o vía `winxos-pkg install`.

## 9. JarWinX Shell

| Aspecto         | Valor                                           |
| --------------- | ----------------------------------------------- |
| Base            | fork **opencode** (MIT) + bindings WinX-NT      |
| Backend LLM     | **winx-models** (servidor estático llama.cpp + shim API Ollama en `127.0.0.1:11434`) |
| Modelos default | **Qwen2.5 0.5B / 1.5B** (Apache-2.0) horneados en la ISO, selección RAM-consciente (`winx-models default`) |
| UI              | terminal-mode + panel embebido en winx-terminal |
| Conexión AKI    | UNIX socket `/run/winx/aki.sock`                |
| Voz (opcional)  | requiere WinX Speech instalado                  |

Modos:

- **Asistente conversacional**: Q&A sobre el sistema.
- **Agente de tareas**: ejecuta tools MCP con confirmación.
- **Pair-programming**: integrable con VSCodium (addon Tier 4).

## 10. WinX Speech — winx-speech

Motor de voz local 100% offline.

| Componente            | Base                             | Licencia    |
| --------------------- | -------------------------------- | ----------- |
| STT (speech-to-text)  | **whisper.cpp** (ggml-org)       | MIT         |
| TTS default out-of-box | **eSpeak-ng** (formante, **sin modelo**, activo desde el primer arranque) | GPL 3.0 |
| TTS neural (opcional)  | **Piper** (OHF-Voice/piper1-gpl), descarga opcional en `/var/lib/jarwinx/models/` | MIT |
| Captura audio         | PipeWire + SDL2                  | LGPL + zlib |

Modelos default empaquetados:

- whisper `base.en` (74 MB) + `base` multilingüe (74 MB).
- Piper `es_ES-davefx-medium` + `en_US-amy-medium`.

### 10.1 Rol primario: canal de voz con JarWinX Shell

Loop local completo:

```
micrófono → PipeWire → whisper.cpp → JarWinX Shell → winx-models (llama.cpp, API Ollama :11434) → espeak-ng (o Piper neural opcional) → PipeWire → altavoces
```

Latencia objetivo: <2s end-to-end en CPU moderna.

### 10.2 Rol secundario: accesibilidad

- Lector de pantalla via API NT MSAA-compatible.
- Compatibilidad con NVDA en v1.x.

### 10.3 SAPI 5.x compat (v1.x, no v1.0)

`ISpRecognizer` + `ISpVoice` shims para apps Windows que usan voz (MS Office dictado).

### 10.4 Wake word

Modelo `tiny.en` (whisper.cpp) always-on para detectar **"Hola JarWinX"** (es_ES) y **"Hey JarWinX"** (en_US), las dos frases de activación oficiales de la IA del sistema. CPU <1%. Opt-in (off por defecto). Modelo entrenado / fine-tuned localmente sobre `tiny.en` + corpus propio; sin servicio cloud, sin envío de audio fuera del host. Tras detección, `winx-speech` abre canal STT contra `jarwinx-shell` por `/run/winx/jarwinx.sock`. Ver [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md).

## 11. WinX JS Runtime — winx-jr (Bun)

Runtime nativo JavaScript/TypeScript para apps de escritorio WinX.

| Aspecto            | Valor                                                 |
| ------------------ | ----------------------------------------------------- |
| Base               | fork **Bun** (oven-sh/bun, MIT)                       |
| Engine JS          | **JavaScriptCore** (LGPL 2.1, enlazado dinámicamente) |
| Lenguajes core Bun | Rust 46.5% + Zig 32.3% + C++ 13.2%                    |
| Compatibilidad     | npm ecosystem completo, TypeScript nativo             |
| FFI                | bindings directos a WinX-NT (`ntdll.dll`)             |

### 11.1 Formato de app `.wxapp`

Apps single-file generadas con `bun build --compile --target=winx-x86_64` o `winx-aarch64`.

```
miapp.wxapp                     # binario único auto-contenido
├── runtime Bun embebido
├── JavaScriptCore
├── código JS/TS + assets
└── manifest WinX (entitlements, MCP tools requeridos)
```

### 11.2 SDK WinX-AF (Application Framework)

Plantillas oficiales:

- `bun create winx-app <nombre>` — bootstrap app desktop.
- `bun create winx-applet <nombre>` — applet en Settings.
- `bun create winx-mcp-tool <nombre>` — herramienta MCP custom.

Bindings:

- `import { Window, Menu, Tray } from "@winxos/desktop"`
- `import { Registry } from "@winxos/registry"`
- `import { MCP } from "@winxos/aki"` — invocar tools MCP desde JS

#### Framework UI estándar: React + Material UI

Todas las apps `.wxapp` con interfaz de usuario usan **React 18** + **Material UI v6 (`@mui/material`)** como stack de componentes visuales oficial.

| Librería                             | Licencia | Rol                                |
| ------------------------------------ | -------- | ---------------------------------- |
| `react` + `react-dom`                | MIT      | Framework UI                       |
| `@mui/material`                      | MIT      | Componentes visuales               |
| `@emotion/react` + `@emotion/styled` | MIT      | Motor CSS-in-JS (peer dep. de MUI) |
| `@mui/icons-material`                | MIT      | Iconografía Material Symbols       |

> **Justificación**: React es el framework UI más maduro del ecosistema npm, con amplia cobertura de accesibilidad y soporte TypeScript first-class. JarWinX Meet ya usa React (ver §14). MUI v6 proporciona un design system coherente que puede adaptarse al Fluent-inspired WinX Design Language mediante el sistema de theming de MUI (`createTheme`).
> 
> **Excepción permitida**: un componente puede usar un framework distinto únicamente si existe justificación técnica documentada en el ADR del componente (p. ej., un editor de flujos que use una librería React como `@xyflow/react`). Vue 3 u otros frameworks quedan excluidos salvo ADR aprobado.

Ejemplo de `package.json` mínimo para una app `.wxapp` con React + MUI:

```json
{
  "name": "@winxapps/mi-app",
  "version": "0.1.0",
  "dependencies": {
    "react": "^18",
    "react-dom": "^18",
    "@mui/material": "^6",
    "@emotion/react": "^11",
    "@emotion/styled": "^11",
    "@winxos/desktop": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5",
    "@types/react": "^18",
    "@types/react-dom": "^18"
  }
}
```

### 11.3 Distribución

- Apps `.wxapp` se publican en WinX Store (Tier 4).
- Firma minisign obligatoria.
- Sandboxing: cada `.wxapp` se ejecuta con permisos AKI mínimos declarados.

### 11.4 Cumplimiento LGPL JavaScriptCore

WebKit/JavaScriptCore es LGPL 2.1. WinX-JR enlaza **dinámicamente** contra `libJavaScriptCore.so`, cumpliendo la cláusula de re-linkability. La librería viaja como `.wxpkg` separado (`webkit-jsc`).

### 11.5 Workspace compartido — `node_modules` único para todas las `.wxapp`

Todas las apps `.wxapp` del repositorio comparten una **única carpeta `node_modules`** gestionada por Bun Workspaces. Esto evita duplicación de dependencias pesadas (React, MUI, `@winxos/*`) entre proyectos.

**Estructura del monorepo de apps:**

```
apps/
├── package.json              # workspace root — lista todos los sub-paquetes
├── bun.lock                  # lockfile único del workspace
├── node_modules/             # ← carpeta ÚNICA compartida por todas las apps
├── sdk/
│   └── packages/
│       ├── @winxos/desktop/    # package.json  — binding de ventanas
│       ├── @winxos/aki/        # package.json  — cliente MCP
│       ├── @winxos/registry/   # package.json  — Registry NT
│       └── @winxos/speech/     # package.json  — Speech API
└── wxapps/
    ├── jarwinx-flow-ui/        # package.json  — JarWinX Flow editor
    ├── jarwinx-meet/           # package.json  — JarWinX Meet overlay
    ├── winx-notes/           # package.json
    ├── winx-clipboard/       # package.json
    └── winx-quick-launcher/  # package.json
```

**`apps/package.json` (workspace root):**

```json
{
  "name": "winx-apps-workspace",
  "private": true,
  "workspaces": [
    "sdk/packages/@winxos/*",
    "wxapps/*"
  ]
}
```

**Instalación de dependencias (una sola vez para todas las apps):**

```bash
# Desde apps/
bun install
```

**Compilación de una app individual:**

```bash
bun build --compile --target=winx-x86_64 wxapps/jarwinx-flow-ui/src/main.tsx --outfile out/jarwinx-flow-ui.wxapp
bun build --compile --target=winx-aarch64 wxapps/jarwinx-flow-ui/src/main.tsx --outfile out/jarwinx-flow-ui-arm64.wxapp
```

Cada `.wxapp` es un **binario auto-contenido**: el proceso de compilación bundlea solo las dependencias que usa, independientemente del tamaño total del `node_modules` compartido.

> **Nota**: en el entorno de desarrollo (Windows 11 + WSL2), la carpeta `apps/node_modules/` vive dentro de WSL2 para evitar el penalizador de rendimiento de I/O de NTFS sobre el sistema de archivos de Linux. Ver `toolchain/scripts/bootstrap.ps1`.

## 12. WinX Privacy Firewall

| Aspecto          | Valor                      |
| ---------------- | -------------------------- |
| Backend          | nftables (servicio Tier 1) |
| GUI              | GTK4 + Rust (Tier 3)       |
| Política default | deny-all egress + ingress  |

Funcionalidades:

- Reglas por proceso (NT PID → cgroup → marca nftables).
- Whitelist guiada con asistente.
- Logs en `/var/log/winx/firewall.log` con JarWinX Shell para análisis (`jarwinx-shell explain firewall`).

## 13. WinX Store client

Cliente del WinX Store Server (ver [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)). Dos frontends sobre el mismo backend:

| Frontend                     | Tier | Tecnologia                   | Uso                                                     |
| ---------------------------- | ---- | ---------------------------- | ------------------------------------------------------- |
| `winxos-pkg` (CLI low-level) | 1    | Rust                         | Resolucion de dependencias, install/remove, scripting   |
| `winxos-store` (GUI)         | 3    | React+MUI/TS sobre `winx-jr` | Browse visual, ratings, screenshots, instalacion guiada |

Ambos consumen las mismas APIs publicas (`https://store.winxos.eu/v1/*` + `https://cdn.store.winxos.eu/*`)
y la configuracion de endpoint reside en `/etc/winx/store.conf` (override por usuario en `~/.config/winx/store.conf`).

- Browse apps `.wxapp` + paquetes `.wxpkg` por canal (`stable`/`beta`/`nightly`) y arquitectura (`x86_64`/`aarch64`).
- Verifica firma minisign del `index.json` y de cada artefacto antes de instalar.
- No requiere cuenta. Sin telemetria.
- Soporta mirrors comunitarios (`mirror.winxos.eu/mirrors.json`).
- Repos terceros opt-in con clave publica explicita (`winxos-pkg repo add <url> <key.pub>`).

El daemon de actualizaciones del sistema base (`winxos-update`, Tier 1) usa un servicio paralelo
(`https://update.winxos.eu/v1/*`) descrito en el mismo documento.

---

## 14. JarWinX Meet (meeting / reunión assistant)

Servicio Tier 3 **opcional** inspirado clean-room en [project-raven](https://github.com/Laxcorp-Research/project-raven) (MIT, Electron). WinX lo reimplementa eliminando **toda** dependencia cloud (Deepgram, Anthropic, OpenAI) y reutilizando la pila local existente. Ver [ADR-0034](decisions/ADR-0034-jarwinx-meet.md) y [ADR-0007](decisions/ADR-0007-rebranding-winxos-jarwinx.md).

Utilidad: durante una videollamada (Jitsi, Zoom vía Wine, Teams Web, etc.) captura el audio del sistema + microfono, cancela el eco, transcribe ambos canales en tiempo real y ofrece sugerencias del modelo IA local con contexto de la conversacion y de documentos locales (RAG via AKI).

### 14.1 Mapeo de capacidades Raven → WinX local

| Capacidad Raven                                      | Implementacion WinX                                                                          | Tier |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---- |
| Deepgram Nova-3 (cloud STT)                          | `winx-speech` (whisper.cpp) sobre `/run/winx/speech.sock`                                    | 3    |
| LLMs cloud propietarios de terceros                            | `jarwinx-shell` + `winx-models` local (Qwen2.5 0.5B/1.5B, llama.cpp, API Ollama :11434)      | 3    |
| Captura sistema (ScreenCaptureKit / WASAPI loopback) | PipeWire `loopback` + `pw-record` (modulo nativo Rust)                                       | 2    |
| Captura microfono (CoreAudio / WASAPI)               | PipeWire `capture`                                                                           | 2    |
| WebRTC AEC3 sobre GStreamer                          | PipeWire `module-echo-cancel` (backend `webrtc`, AEC3 mismo origen)                          | 2    |
| Electron + React UI                                  | `.wxapp` sobre `winx-jr` (Bun fork) + `@winxos/desktop`                                        | 3    |
| RAG `@xenova/transformers`                           | Embeddings locales (`bge-small`, `all-MiniLM`) + AKI `fs.search` MCP tool                    | 0/3  |
| Stealth overlay (invisible a screen-share)           | Wayland `wlr-layer-shell` + `wlr-screencopy` exclude flag del compositor `winxos-compositor` | 2    |
| Persistencia sesiones                                | SQLite via `rusqlite` (Rust)                                                                 | 3    |
| Modos / system prompts                               | TOML en `~/.config/winx/meet/modes/`                                                         | 3    |
| API keys Deepgram/Anthropic                          | **eliminado** (cero cloud, cero cuenta)                                                      | —    |

### 14.2 Componentes

| Componente           | Lenguaje                     | Rol                                                                                        |
| -------------------- | ---------------------------- | ------------------------------------------------------------------------------------------ |
| `jarwinx-meetd`      | Rust                         | Daemon de captura audio + AEC + IPC sobre `/run/winx/meet.sock`                            |
| `jarwinx-meet` (UI)  | TypeScript + `@winxos/desktop` | Overlay flotante, dashboard, settings (corre en `winx-jr`)                                 |
| `jarwinx-meet-mcp`   | Rust                         | Expone tools MCP (`meet.transcript_get`, `meet.session_summarize`, `meet.mode_set`) al AKI |
| `models/embeddings/` | —                            | Modelos de embeddings descargados por script (no commit)                                   |

### 14.3 Privacidad y seguridad

- Cero llamadas de red salientes (auditado por `tests/privacy/tcpdump-egress.sh`).
- Captura de audio bajo consentimiento explicito por sesion (banner persistente).
- Permisos AKI: el cliente UI tiene scope `meet.*` unicamente; no accede a `fs.*` ni `process.*` sin prompt.
- Modo stealth pensado **solo** para uso personal del usuario (notes privadas durante su propia llamada); no para grabacion oculta de terceros sin consentimiento legal aplicable.
- Transcripciones cifradas en reposo con clave derivada del usuario (LUKS-style keyfile en `~/.local/share/winx/meet/`).

### 14.4 Distribucion

- No incluido en ISO `minimal` ni `desktop`.
- Incluido en ISO `ai` (variante) **a partir de v1.2**.
- Instalable desde Store como `.wxpkg` con dependencias declaradas (`winx-speech >= 1.0`, `jarwinx-shell >= 1.0`, `pipewire >= 1.0`).

---

## 15. Métricas Tier 2+3

| Métrica                                  | v0.1       | v0.5        | v1.0           |
| ---------------------------------------- | ---------- | ----------- | -------------- |
| Compositor + Open-Shell arranca          | —          | sí          | sí             |
| WinX Settings módulos operativos         | —          | 4           | 11             |
| Skins .msstyles compatibles              | 3 built-in | 3 + SDK     | ilimitado      |
| JarWinX Shell + winx-models funcional    | —          | sí          | sí             |
| MCP tools accesibles desde JarWinX Shell | —          | 20          | 40             |
| WinX Speech STT+TTS latencia             | —          | <3s         | <2s            |
| WinX-JR apps `.wxapp` ejecutables        | —          | hello-world | apps complejas |
| RAM idle Tier 2 (desktop)                | —          | <400 MB     | <300 MB        |
| RAM Tier 3 con JarWinX Shell + 7B model  | —          | <8 GB       | <6 GB          |

---

**Siguiente**: [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) — Tier 4: apps opcionales del Store.
