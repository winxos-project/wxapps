# 14 — WinX Runtime: motor de ejecución multiplataforma de aplicaciones `.wxapp`

> **Nombre de proyecto**: `winx-runtime`
> **Tipo**: nuevo componente — motor de ejecución independiente, distribuible como binario standalone
> **Plataformas objetivo**: Windows 10/11, Linux (cualquier distro moderna), macOS 13+
> **Arquitecturas**: x86-64, aarch64
> **Licencia**: MIT (coherente con ADR-0004)
> **Stack**: Rust (core + IPC) + WPE WebKit (render UI) + winx-jr embebido (fork Bun, JS/TS runtime)
> **ADRs de referencia**: ADR-0035 (winx-jr/Bun), ADR-0004 (licencias MIT), ADR-0028 (React+MUI), ADR-0033 (Glass Design System), ADR-0010 (AKI/MCP)
> **Propósito dual**: (1) ejecutar apps `.wxapp` en cualquier equipo sin instalar WinXOS; (2) entorno de desarrollo y testing previo al despliegue en WinXOS real.
>
> **Fecha**: junio 2026

---

## 1. Motivación y caso de uso

Las aplicaciones `.wxapp` son hoy **exclusivas de WinXOS**: requieren el compositor Wayland (`winxos-compositor`), el broker AKI (`/run/winx/aki.sock`) y el runtime `winx-jr` ejecutándose sobre un kernel WinX. Esto crea tres fricciones:

1. **Adopción limitada**: un desarrollador en Windows o macOS no puede probar su `.wxapp` sin arrancar una VM o tener hardware con WinXOS.
2. **Ciclo de desarrollo lento**: cada cambio requiere un entorno WinXOS completo para validar la UI y la lógica.
3. **Distribución cero-fuera**: usuarios interesados en WinXOS no pueden probar las apps antes de instalar el SO.

`winx-runtime` resuelve los tres problemas con un **motor de ejecución standalone** que replica el contrato de ejecución de `.wxapp` en Windows, Linux y macOS, sin necesitar WinXOS.

### 1.1 Casos de uso principales

| Actor | Caso de uso | Valor |
|-------|-------------|-------|
| Desarrollador de apps | Desarrollar y depurar una `.wxapp` en su MacBook sin VM | Ciclo de iteración <5s con hot-reload |
| Usuario curioso de WinXOS | Probar apps WinXOS en su Windows sin instalar nada | Reducción de barrera de adopción |
| CI/CD pipeline | Ejecutar tests de integración de apps en GitHub Actions | Sin necesidad de runner WinXOS |
| Empresa/organización | Distribuir una `.wxapp` interna a empleados con cualquier OS | Reduce dependencia de adopción de WinXOS |
| Proyecto WinXOS | Demostrar el ecosistema de apps en eventos y webs | Marketing y captación de desarrolladores |

---

## 2. Arquitectura del sistema

### 2.1 Visión de conjunto

```
┌─────────────────────────────────────────────────────────────────────┐
│                     winx-runtime (proceso único)                    │
│                                                                     │
│  ┌──────────────────┐   ┌────────────────────────────────────────┐  │
│  │  CLI / Launcher  │   │          App Host                      │  │
│  │  winx-runtime    │   │  ┌──────────────┐  ┌────────────────┐  │  │
│  │  run <app.wxapp> │   │  │  WebView     │  │  winx-jr       │  │  │
│  │  winx-runtime    │   │  │  (WPE/CEF)   │◄─►│  (Bun fork     │  │  │
│  │  dev <dir>       │   │  │  Glass UI    │  │  embebido)     │  │  │
│  │  winx-runtime    │   │  │  React + MUI │  │  TS/JS runtime │  │  │
│  │  studio          │   │  └──────────────┘  └────────────────┘  │  │
│  └──────────────────┘   └────────────────────────────────────────┘  │
│                                        │                            │
│  ┌─────────────────────────────────────▼──────────────────────────┐ │
│  │              AKI Shim Layer (userspace, Rust)                  │ │
│  │  Replica las 43 tools MCP de AKI sin kernel module             │ │
│  │  Sandbox: permisos del manifest.winx.toml aplicados en host    │ │
│  │  Transporte: UNIX socket (Linux/macOS) | Named Pipe (Windows)  │ │
│  └───────────────────────────────────────────────────────────────┘  │
│                                        │                            │
│  ┌──────────────┐  ┌──────────────┐  ┌─▼────────────────────────┐  │
│  │ Window Mgr   │  │ Glass Theme  │  │  Host OS Bridge          │  │
│  │ (nativo por  │  │ Renderer     │  │  fs · net · process      │  │
│  │  plataforma) │  │ ADR-0033     │  │  registry emu · notifs   │  │
│  └──────────────┘  └──────────────┘  └──────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 Componentes principales

| Componente | Lenguaje | Responsabilidad |
|------------|----------|-----------------|
| `winx-runtime-cli` | Rust | Punto de entrada CLI: `run`, `dev`, `studio`, `package`, `doctor` |
| `wxapp-loader` | Rust | Parsea y valida `manifest.winx.toml`, carga bundle JS/TS |
| `winx-jr-embedded` | Rust+Zig+C++ | Runtime JS/TS (Bun fork) embebido como librería estática |
| `webview-host` | Rust | Ventana nativa con WebView (WPE/WebKit2GTK en Linux, WKWebView en macOS, WebView2 en Windows) |
| `aki-shim` | Rust | Reimplementación userspace de las 43 tools MCP del AKI kernel |
| `glass-renderer` | TypeScript | Glass Design System (ADR-0033) portado a contexto multiplataforma |
| `winx-studio` | Rust + React | IDE ligero de desarrollo y depuración integrado (Fase 3) |
| `permissions-ui` | React + MUI | Diálogo de consentimiento al primer uso de cada tool MCP |

### 2.3 Diferencias con WinXOS nativo

| Aspecto | WinXOS nativo | winx-runtime (host) |
|---------|---------------|---------------------|
| AKI | Módulo kernel Rust (Ring 0) | Proceso userspace Rust (`aki-shim`) |
| Transporte AKI | UNIX socket `/run/winx/aki.sock` | UNIX socket (Linux/macOS) / Named Pipe (Windows) |
| Compositor gráfico | `winxos-compositor` (wlroots + Wayland) | WebView nativo del OS host |
| Sandbox | seccomp + user namespaces + cgroups | Permisos OS + restricciones WebView sandbox |
| Registry NT | Registro NT real (Tier 1) | Emulación en SQLite local (`~/.local/share/winx-runtime/registry.db`) |
| Notificaciones | Sistema nativo WinXOS | API de notificaciones nativa del OS host |
| `@winxos/speech` | PipeWire + vosk/piper | Portado a APIs de voz nativas del OS |
| Rendimiento arranque | <80 ms (objetivo v1.0) | <500 ms (objetivo v1.0) |

---

## 3. Contrato de compatibilidad

`winx-runtime` implementa el **mismo contrato de ejecución** que WinXOS para apps `.wxapp`. Una app que funciona en `winx-runtime` debe funcionar sin cambios en WinXOS, y viceversa.

### 3.1 APIs garantizadas en v1.0 de winx-runtime

| API (`@winxos/*`) | Soporte en runtime | Notas |
|----------------|-------------------|-------|
| `@winxos/desktop` (Window, Menu, Tray, Notify) | ✅ Completo | Ventanas nativas del OS host |
| `@winxos/fs` (read, write, list, watch) | ✅ Completo | Con sandbox de permisos |
| `@winxos/aki` (client MCP) | ✅ via aki-shim | 43 tools MCP; tools de hardware simuladas |
| `@winxos/registry` | ✅ Emulado | SQLite local — misma interfaz TypeScript |
| `@winxos/notifications` | ✅ Completo | API nativa por plataforma |
| `@winxos/ui` (Glass Design System) | ✅ Completo | ADR-0033 portado |
| `@winxos/web-bridge` | ✅ Completo | Transparente — mismo que JarWinX Server |
| `@winxos/speech` (STT/TTS) | 🟡 Parcial v1.0 | TTS nativo del OS; STT vía modelo local opcional |
| `@winxos/mesh` (P2P) | 🟡 Stub v1.0 | Conecta a nodo WinXOS real si disponible; aislado si no |
| `@winxos/interwinx` (IPC inter-app) | 🟡 Parcial v1.0 | Solo entre apps en el mismo runtime |

### 3.2 Invariantes de compatibilidad (nunca rotos)

- El `manifest.winx.toml` es idéntico al de WinXOS. Sin extensiones de runtime.
- El formato del bundle `.wxapp` (ELF/PE con runtime embebido) es el mismo.
- Los permisos declarados en `[entitlements]` se aplican igual: solicitud explícita al usuario.
- Una app que NO declara un permiso NO puede ejercerlo, ni en runtime ni en WinXOS.
- Cero telemetría. `winx-runtime` no envía datos a ningún servidor (ADR-0003).

---

## 4. Modelo de permisos en el host

El `aki-shim` aplica el mismo modelo deny-all que el AKI kernel. Al primer uso de cada tool MCP declarada en el manifest, se muestra un diálogo de consentimiento nativo:

```
┌─────────────────────────────────────────────┐
│  "Mi App" solicita acceso a:                │
│                                             │
│  📁  Leer archivos en ~/Documents           │
│  📁  Escribir archivos en ~/Documents       │
│  🔔  Mostrar notificaciones                 │
│                                             │
│  [Permitir esta vez]  [Permitir siempre]    │
│                       [Denegar]             │
└─────────────────────────────────────────────┘
```

Las decisiones se persisten en `~/.config/winx-runtime/permissions.toml`. El usuario puede revocarlas en cualquier momento desde `winx-runtime studio → Permisos`.

---

## 5. Distribución del binario

`winx-runtime` se distribuye como **binario único auto-contenido** por plataforma, sin instalador y sin dependencias del sistema (excepto WebView, que existe en todos los OS modernos):

| Plataforma | Binario | WebView requerido | Tamaño estimado |
|------------|---------|-------------------|-----------------|
| Windows 10/11 | `winx-runtime.exe` | WebView2 (preinstalado Win10+) | ~35 MB |
| Linux (x86-64) | `winx-runtime` | WebKitGTK (instalable, o flatpak) | ~42 MB |
| Linux (aarch64) | `winx-runtime-arm64` | WebKitGTK | ~40 MB |
| macOS 13+ (x86-64) | `winx-runtime-darwin` | WKWebView (sistema) | ~30 MB |
| macOS 13+ (arm64) | `winx-runtime-darwin-arm64` | WKWebView (sistema) | ~28 MB |

Distribución:
- Descarga directa desde `get.winxos.eu/runtime`
- Homebrew Cask (macOS): `brew install --cask winx-runtime`
- winget (Windows): `winget install WinXOS.Runtime`
- Flatpak (Linux): `flatpak install eu.winxos.Runtime`
- `.wxpkg` en el WinX Store (para usar en WinXOS como entorno de test cruzado)

---

## 6. Fases de desarrollo

### FASE 0 — Investigación y decisiones de arquitectura (2 semanas)

**Objetivo**: Formalizar las decisiones técnicas antes de escribir código.

#### 6.0.1 ADR a crear

| ADR | Decisión |
|-----|----------|
| ADR-0051 | `winx-runtime`: motor de ejecución multiplataforma de `.wxapp` (este documento) |
| ADR-0052 | WebView backend por plataforma: WPE/WebKit2GTK (Linux) · WKWebView (macOS) · WebView2 (Windows) |
| ADR-0053 | `aki-shim`: reimplementación userspace de AKI en Rust con contrato MCP idéntico |
| ADR-0054 | Registry emulation: SQLite (`rusqlite`) con interfaz `@winxos/registry` idéntica |
| ADR-0055 | Estrategia de distribución: binario único auto-contenido + Flatpak + winget + Homebrew |

#### 6.0.2 Investigación técnica

- **Evaluación de WebView bindings en Rust**: `wry` (Tauri) vs `webview2-rs` vs bindings directos WKWebView. Candidato recomendado: `wry` (MIT, multiplataforma, battle-tested en Tauri).
- **Viabilidad de embeber winx-jr como librería**: estudiar si el fork Bun permite compilar el runtime como `.a`/`.so` linkable desde Rust. Alternativa: subprocess `winx-jr` controlado por IPC.
- **Protocolo IPC entre webview-host y winx-jr-embedded**: evaluar `postMessage` (JSON-RPC sobre bridge JS↔Rust) vs shared memory.
- **Sandbox en host**: seccomp (Linux), App Sandbox (macOS), Job Objects (Windows).

#### 6.0.3 Entregables de Fase 0

- ADR-0051 a ADR-0055 escritos y aceptados.
- PoC `hello.wxapp` ejecutándose en los tres OS (UI mínima, sin Glass, sin AKI).
- Decisión documentada sobre embedding de `winx-jr`.

---

### FASE 1 — Core runtime (MVP sin UI Glass) (6 semanas)

**Objetivo**: Una app `.wxapp` simple (React+MUI, sin APIs de sistema) se ejecuta en Windows, Linux y macOS.

#### 6.1.1 `wxapp-loader` (Rust)

- Parser de `manifest.winx.toml` (TOML 1.0): validación de campos obligatorios, versión, arquitectura, entitlements.
- Extracción del bundle JS/TS del binario `.wxapp` (ELF/PE con runtime embebido).
- Verificación de firma `minisig` (opcional en modo dev, obligatoria en modo producción).
- Carga de assets estáticos incluidos en el bundle.

```rust
// API pública del loader
pub struct WxappManifest { id, name, version, entitlements, ... }
pub fn load(path: &Path) -> Result<(WxappManifest, Bundle)>
pub fn verify_signature(path: &Path, pubkey: &[u8]) -> Result<bool>
```

#### 6.1.2 `winx-jr-embedded` (integración)

Dos estrategias en paralelo durante Fase 1 (decidir al final):

- **Estrategia A — Librería estática**: compilar `winx-jr` como `libwinxjr.a` y linkar desde el binario Rust. Requiere parchear el build system de Bun (Zig + Cargo).
- **Estrategia B — Subprocess controlado**: extraer el binario `winx-jr` del bundle de `winx-runtime`, ejecutarlo como proceso hijo, comunicar por IPC (stdin/stdout JSON-RPC o socket).

Recomendación inicial: Estrategia B por menor acoplamiento; migrar a A en Fase 2 si el overhead de IPC es inaceptable.

#### 6.1.3 `webview-host` (Rust, usando `wry`)

- Ventana nativa sin decoraciones del OS (para que las decoraciones Glass del propio Glass Design System sean las únicas visibles).
- Carga el bundle React+MUI de la app en el WebView.
- Inyección del bridge JS↔Rust: `window.__winxBridge` (mismo objeto que en JarWinX Server para máxima reutilización).
- Hot-reload en modo `dev`: watcher de archivos + reload automático del bundle.
- Tamaño de ventana y posición persistidos en `~/.config/winx-runtime/<app-id>/window.toml`.

#### 6.1.4 `aki-shim` — Fase 1 (subset mínimo)

Implementar las **15 tools MCP más usadas** para que apps simples funcionen:

| Categoría | Tools Fase 1 |
|-----------|-------------|
| Filesystem | `fs.read_file`, `fs.write_file`, `fs.list_dir`, `fs.stat`, `fs.delete`, `fs.mkdir` |
| Notifications | `notifications.send` |
| Process | `process.get_env`, `process.get_pid` |
| Shell | `shell.run` (con sandbox: lista blanca de comandos) |
| Registry (emulado) | `registry.get`, `registry.set`, `registry.delete` |

Transporte:
- Linux/macOS: UNIX socket en `$XDG_RUNTIME_DIR/winx-runtime/<app-id>.sock`
- Windows: Named Pipe `\\.\pipe\winx-runtime-<app-id>`

El socket se crea al arrancar la app y se destruye al cerrarla.

#### 6.1.5 CLI `winx-runtime` — Fase 1

```bash
winx-runtime run <app.wxapp>          # ejecutar app
winx-runtime run <app.wxapp> --dev    # modo dev con hot-reload
winx-runtime dev <directorio>         # modo dev desde directorio fuente
winx-runtime doctor                   # diagnóstico: WebView OK, winx-jr OK, etc.
winx-runtime version                  # versión del runtime
```

#### 6.1.6 Tests Fase 1

- `hello.wxapp`: ventana con "Hello WinXOS" → pasa en Windows, Linux, macOS.
- `fs-test.wxapp`: leer y escribir un archivo con permisos → pasa en los tres.
- `manifest-invalid`: app con manifest malformado → error claro, no crash.
- Benchmark arranque: `hello.wxapp` < 1000 ms (objetivo relajado en Fase 1).

#### 6.1.7 Entregables de Fase 1

- Binarios `winx-runtime` para Windows x86-64, Linux x86-64, macOS arm64.
- Apps de demostración: `hello.wxapp`, `winx-notes` (modo degradado sin AKI completo).
- CI en GitHub Actions: build y test en los tres OS en cada PR.

---

### FASE 2 — Glass Design System + AKI completo (8 semanas)

**Objetivo**: La experiencia visual y de sistema es indistinguible de WinXOS.

#### 6.2.1 Glass Design System portado (ADR-0033)

Portar todos los tokens y componentes del Glass Design System al contexto de `winx-runtime`:

**Tokens** (`@winxos/theme/src/tokens.ts` — sin cambios, mismos valores):
- `glass.panel`, `glass.chrome`, `glass.window`, `glass.border`, `glass.inset`
- `glass.blur`, `glass.blurStrong`, `glass.shadowWindow`
- `glass.controlClose/Minimize/Maximize` (colores traffic-light)

**Componentes** (idénticos a WinXOS, sin cambios de código):
- `TitleBar` (38px, glass.chrome + blur, controles traffic-light a la derecha)
- `AppShell` (TitleBar + commandBar + área contenido + statusBar)
- `AppletShell` (cápsula flotante glass.panel + blurStrong)
- `useMenuBar` hook

**Consideración de plataforma**: el `backdrop-filter: blur()` funciona en todos los WebViews modernos (WebKit2GTK ≥2.38, WKWebView ≥macOS 12, WebView2 ≥Win10 2004). Verificar en CI.

**Decoraciones de ventana**: en Fase 2, el Glass TitleBar reemplaza las decoraciones nativas. Requiere ventana sin decoraciones (`wry`: `decorations: false`) y arrastrado manual via `data-winx-drag-region` (ya implementado en ADR-0033).

#### 6.2.2 `aki-shim` completo — 43 tools MCP

Implementar las 43 tools MCP completas del AKI v1.2:

| Categoría | Tools |
|-----------|-------|
| Filesystem (12) | read_file, write_file, list_dir, stat, delete, mkdir, move, copy, watch, get_temp, get_home, get_downloads |
| Process (7) | start, stop, list, get_env, set_env, get_pid, get_resource_usage |
| Registry (5) | get, set, delete, list_keys, export |
| Network (4) | http_request (con allowlist), dns_lookup, get_interfaces, ping |
| Services (3) | list, start, stop |
| Display (3) | get_info, set_brightness, take_screenshot |
| Audio (2) | get_devices, set_volume |
| Power (2) | get_status, set_sleep_timeout |
| Shell (2) | run (allowlist), get_path |

**Diferencias respecto al AKI kernel** (documentadas, no sorpresas):
- `services.*`: emulado según el OS host (systemd en Linux, launchd en macOS, SCM en Windows).
- `display.set_brightness`: solo en portátiles con soporte de plataforma.
- `process.stop` con PID 1: bloqueado en aki-shim (no tiene sentido en host).
- `power.*`: delegado a APIs nativas del OS.

#### 6.2.3 `permissions-ui` — diálogos de consentimiento

- Diálogo React+MUI Glass al primer uso de cada tool MCP.
- Almacenamiento de decisiones en `~/.config/winx-runtime/permissions.toml`.
- Revocación desde `winx-runtime studio → Permisos`.
- Log de auditoría local (no hash-chain como el AKI kernel, sí append-only).

#### 6.2.4 `@winxos/registry` — emulación SQLite completa

- Base de datos SQLite en `~/.local/share/winx-runtime/registry.db`.
- Esquema idéntico al Registry NT en semántica (keys, values, types: REG_SZ, REG_DWORD, REG_BINARY).
- Import/export compatible con el formato de export del Registry NT de WinXOS (para migrar configuración de apps entre WinXOS y runtime).

#### 6.2.5 Tests Fase 2

- `winx-notes.wxapp` completo: UI Glass, leer/escribir archivos, notificaciones → pasa en los tres OS.
- `winx-calc.wxapp`: UI Glass, sin APIs de sistema → pasa en los tres OS.
- Test visual automatizado: capturas de pantalla de `TitleBar` comparadas con referencia WinXOS (tolerancia 5%).
- Test de permisos: app sin permiso `fs.write_file` no puede escribir.
- Test de compatibilidad: app `.wxapp` firmada para WinXOS x86-64 se ejecuta en runtime macOS arm64 (mismo bundle JS/TS).

---

### FASE 3 — winx-runtime Studio (entorno de desarrollo integrado) (6 semanas)

**Objetivo**: Reemplazar el flujo de desarrollo en WSL2 por un entorno nativo multiplataforma.

#### 6.3.1 `winx-studio` — IDE ligero

GUI React+MUI integrada en `winx-runtime` (activada con `winx-runtime studio`):

**Panel principal**:
- Lista de apps `.wxapp` instaladas en el runtime local.
- Estado de cada app: permisos concedidos, última ejecución, logs.
- Botones: Ejecutar · Abrir en dev · Inspeccionar · Desinstalar.

**Editor de desarrollo** (modo `--dev`):
- Visor de logs en tiempo real del `aki-shim` (tools MCP invocadas, resultados, errores).
- Inspector de permisos: qué tools MCP usa la app y con qué frecuencia.
- DevTools integradas: el WebView expone las Chrome/WebKit DevTools en modo dev.
- Hot-reload: cambios en `src/` recargan la app automáticamente (<300ms).

**Validador de manifest**:
```bash
winx-runtime studio --validate mi-app/
# Output:
# ✅ manifest.winx.toml: OK
# ✅ Entitlements declarados: fs.read_file, notifications.send
# ⚠️  fs.write_file usado en código pero no declarado en entitlements
# ✅ Licencia: MIT (OSI-approved, ADR-0004 OK)
# ✅ Build targets: winx-x86_64, winx-aarch64
```

**Empaquetador integrado**:
```bash
winx-runtime package <directorio> --out <nombre.wxapp>
# Equivalente a: bun build --compile --target=winx-x86_64 + firma minisig
```

#### 6.3.2 `winx-runtime dev` — servidor de desarrollo mejorado

- Proxy transparente entre el código fuente y el WebView (sin paso de compilación explícito para el desarrollador).
- Soporte de TypeScript con type-checking en tiempo real.
- Error overlay en el WebView: errores de compilación TS mostrados en la UI de la app.
- Source maps para depuración en DevTools.

#### 6.3.3 Compatibilidad con `bun run dev` existente

El developer guide ya documenta `bun run dev` como flujo de desarrollo. `winx-runtime dev` debe ser un **superset compatible**:
- Lee el mismo `manifest.winx.toml`.
- Usa el mismo `bun` para compilar (si está instalado) o usa `winx-jr` embebido.
- No rompe el flujo existente de desarrolladores que ya tienen WinXOS.

#### 6.3.4 Entregables de Fase 3

- `winx-runtime studio` funcional en los tres OS.
- Validador de manifest integrado con detección de tools no declaradas.
- Documentación de developer guide actualizada con flujo `winx-runtime dev`.
- Demo video: desarrollo de `hello.wxapp` desde cero en macOS en <5 minutos.

---

### FASE 4 — Distribución, Store y ecosistema (4 semanas)

**Objetivo**: `winx-runtime` es instalable en un clic en cualquier plataforma y se integra con el WinX Store.

#### 6.4.1 Distribución multiplataforma

| Canal | Plataforma | Comando/URL |
|-------|------------|-------------|
| Descarga directa | Todos | `get.winxos.eu/runtime` (auto-detecta OS/arch) |
| Homebrew Cask | macOS | `brew install --cask winx-runtime` |
| winget | Windows | `winget install WinXOS.Runtime` |
| Flatpak | Linux | `flatpak install eu.winxos.Runtime` |
| `.deb` / `.rpm` | Linux | Repos APT y RPM en `packages.winxos.eu` |
| WinX Store | WinXOS | `winxos-pkg install winx-runtime` |

#### 6.4.2 Integración con el WinX Store

- Las apps `.wxapp` del WinX Store son descargables e instalables directamente en `winx-runtime` (mismo formato, misma firma).
- `winx-runtime install <app-id>` descarga del Store y registra la app localmente.
- Badge "Compatible con WinX Runtime" en las páginas del Store para apps que han pasado el test de compatibilidad.

#### 6.4.3 Auto-update de `winx-runtime`

- Comprobación de actualizaciones en arranque (opt-in, desactivable en `settings.toml`).
- Descarga y aplicación en background; reinicio voluntario.
- Rollback automático si la nueva versión falla el health-check.
- Canal de actualizaciones: `stable` (por defecto), `beta`, `nightly`.

#### 6.4.4 Firma y reproducibilidad

- Binarios de `winx-runtime` firmados con la misma clave del proyecto WinXOS (minisign + GPG para compatibilidad con gestores de paquetes).
- Build reproducible: el mismo commit produce el mismo binario (ADR-0045).
- SBOM (SPDX) generado automáticamente en cada release (ADR-0050).

#### 6.4.5 Entregables de Fase 4

- `winx-runtime` disponible en los 5 canales de distribución.
- CI de release automatizado: tag → build → sign → publish en todos los canales.
- Página web `winxos.eu/runtime` con instrucciones de instalación por plataforma.
- Badge de compatibilidad en el WinX Store.

---

## 7. Estructura del repositorio

```
winx-runtime/                        # repo independiente (no dentro de winx-os)
├── Cargo.toml                        # workspace Rust
├── Cargo.lock
├── manifest.winx.toml               # winx-runtime es en sí mismo una .wxapp (dogfooding)
│
├── crates/
│   ├── winx-runtime-cli/            # punto de entrada CLI
│   ├── wxapp-loader/                # parser y loader de .wxapp
│   ├── webview-host/                # ventana nativa + WebView (wry)
│   ├── aki-shim/                    # 43 tools MCP en userspace
│   ├── permissions-ui/              # diálogos de consentimiento (React compilado)
│   ├── registry-emu/                # emulación Registry NT en SQLite
│   └── winx-studio/                 # IDE ligero (React compilado)
│
├── packages/                        # TypeScript (npm workspace)
│   ├── @winxos/theme/                 # Glass Design System tokens (copiado de winx-os)
│   ├── @winxos/shell/                 # componentes TitleBar, AppShell, AppletShell
│   ├── @winxos/aki/                   # cliente TypeScript del aki-shim
│   ├── @winxos/desktop/               # Window, Menu, Tray, Notify
│   ├── @winxos/fs/                    # filesystem wrapper
│   ├── @winxos/registry/              # registry wrapper
│   └── @winxos/web-bridge/            # compatibilidad dual nativo/JarWinX Server
│
├── apps/                            # apps de ejemplo y test
│   ├── hello-wxapp/
│   ├── runtime-test-suite/
│   └── winx-notes-demo/
│
├── scripts/
│   ├── build.sh                     # build multiplataforma
│   ├── release.sh                   # firma + publish
│   └── compat-test.sh               # test de compatibilidad con WinXOS
│
└── docs/
    ├── architecture.md
    ├── compat-matrix.md             # qué funciona en qué plataforma
    └── developer-guide.md
```

---

## 8. Gestión de la divergencia con WinXOS

El mayor riesgo de `winx-runtime` es que **diverge del comportamiento real de WinXOS**, creando apps que funcionan en el runtime pero fallan en WinXOS o viceversa.

### 8.1 Estrategia anti-divergencia

1. **Contratos de test compartidos**: el repositorio WinXOS incluirá una suite de tests `compat/runtime/` que se ejecuta tanto en WinXOS como en `winx-runtime`. Un PR que rompe la compatibilidad falla en CI.

2. **Versioning estricto de la API**: `winx-runtime` versiona sus APIs `@winxos/*` con el mismo SemVer que WinXOS. Cada release de WinXOS publica la versión mínima de `winx-runtime` compatible.

3. **Diferencias documentadas**: todo lo que `winx-runtime` no puede implementar idénticamente está en `docs/compat-matrix.md` y es visible al desarrollador en `winx-runtime studio`.

4. **Modo strict**: `winx-runtime run --strict` falla si la app usa cualquier API no implementada idénticamente, en lugar de usar el fallback. Útil para CI pre-release.

### 8.2 Ciclo de sincronización

- Cuando WinXOS añade una nueva tool MCP al AKI, `winx-runtime` tiene **30 días** para implementarla en el `aki-shim` (política similar a ADR-0005).
- Cuando `@winxos/*` cambia de versión minor, `winx-runtime` actualiza en el mismo sprint.
- Freeze de ABI: respeta ADR-0008 (ABI freeze v1). `winx-runtime` no puede usar APIs post-freeze que WinXOS no haya adoptado.

---

## 9. Seguridad y privacidad

### 9.1 Modelo de amenazas

| Amenaza | Mitigación |
|---------|------------|
| App maliciosa accede a archivos fuera de su sandbox | Permisos declarados en manifest + confirmación usuario + path jail en aki-shim |
| App exfiltra datos por red | `@winxos/fs` no tiene acceso a red; red requiere permiso `network.http_request` con allowlist de dominios |
| Runtime con troyanización en descarga | Firma minisign verificada en instalación; SBOM publicado |
| App con ID falsificado hace pasar por app legítima | Verificación de firma de la app `.wxapp` (opcional modo dev, obligatoria en Store) |
| WebView con vulnerabilidad permite escape de sandbox | Actualizaciones frecuentes del WebView; sandboxing adicional del proceso WebView |

### 9.2 Privacidad

- **Cero telemetría** del runtime (ADR-0003). Ningún dato sale del equipo del usuario.
- El log de auditoría local (`~/.local/share/winx-runtime/audit.log`) es solo local y el usuario puede borrarlo.
- Las apps del WinX Store mantienen sus propias políticas de privacidad; el runtime no las altera.
- Actualizaciones automáticas: opt-in. El usuario puede desactivarlas y actualizar manualmente.

---

## 10. Métricas de éxito

| Métrica | Fase 1 | Fase 2 | Fase 4 |
|---------|--------|--------|--------|
| Plataformas soportadas | 3 (Win/Lin/mac) | 3 | 3 |
| Tiempo arranque `hello.wxapp` | <1000 ms | <700 ms | <500 ms |
| Tools MCP implementadas | 15/40 | 40/40 | 40/40 |
| Apps de ejemplo funcionando | 2 | 5 | 10+ |
| Cobertura de tests compat | 60% | 85% | 95% |
| Tamaño binario (Linux x86-64) | <60 MB | <50 MB | <45 MB |
| Canales de distribución | 0 (descarga manual) | 0 | 5 |

---

## 11. Resumen de fases y timeline

| Fase | Nombre | Duración | Entregable clave |
|------|--------|----------|-----------------|
| 0 | Investigación y ADRs | 2 semanas | ADR-0051→0061, PoC hello.wxapp en 3 OS |
| 1 | Core runtime MVP | 6 semanas | Binarios funcionales, 15 tools MCP, hello.wxapp |
| 2 | Glass + AKI completo | 8 semanas | UI indistinguible de WinXOS, 43 tools MCP |
| 3 | winx-runtime Studio | 6 semanas | IDE de desarrollo integrado |
| 4 | Distribución y Store | 4 semanas | 5 canales de distribución, integración Store |
| **Total** | | **26 semanas** | Motor completo, multiplataforma, distribuido |

---

## 12. Relación con otros componentes WinXOS

| Componente WinXOS | Relación con winx-runtime |
|-------------------|--------------------------|
| `winx-jr` (fork Bun) | Embebido como librería o subprocess |
| `@winxos/*` SDK | Reutilizado sin cambios; mismo paquete npm |
| Glass Design System (ADR-0033) | Portado tal cual; mismos tokens y componentes |
| `manifest.winx.toml` | Formato idéntico; sin extensiones |
| WinX Store | winx-runtime puede instalar y ejecutar apps del Store |
| `jarwinx-server` | Complementario: jarwinx-server sirve la app vía navegador; winx-runtime la ejecuta de forma nativa en el host |
| `winx-devkit-apps` | winx-runtime es el entorno de desarrollo recomendado en host no-WinXOS |
| AKI kernel module | winx-runtime lo reemplaza con aki-shim para el host; la interfaz TypeScript es idéntica |

---

*Documento de especificación v1.0 — WinX Runtime Multiplataforma. Generado en junio 2026.*
*Siguiente paso: crear ADR-0051 formalizando la decisión de construir winx-runtime como componente independiente del ecosistema WinXOS.*
