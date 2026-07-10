# WX_SDK — Análisis de Mejoras y Actualizaciones Pendientes

> **Fecha de análisis:** 2026-06-25
> **Fuente:** `winx.zip` (160 MB, modificado hoy) → carpeta `docs/` + directorio `decisions/` (ADR-0062 a ADR-0088)
> **Alcance:** Documentación nueva de hoy, ADRs aceptados desde el 16/06, impacto en SDK, apps nativas y catálogo AKI.

---

## 1. Resumen ejecutivo

El `winx.zip` de hoy contiene la versión más completa del proyecto hasta la fecha. Hay dos documentos nuevos creados hoy mismo, 22 ADRs aceptados entre el 16 y el 24 de junio, y una masa crítica de decisiones arquitectónicas que aún no se han trasladado a la documentación principal ni al SDK.

Las conclusiones se agrupan en cuatro ejes:

- **Documentación obsoleta** — varios documentos de arquitectura contradicen ADRs ya aceptados.
- **SDK desactualizado** — `@winx/ui`, el manifest `.wxapp` y el catálogo AKI v1.2 necesitan ampliarse.
- **Apps nativas pendientes** — 9+ apps con ADR aceptado sin directorio de código todavía.
- **Nuevas tools AKI** — 15+ tools declaradas en ADRs que no están en el catálogo.

---

## 2. Documentos nuevos de hoy (25/06/2026)

### 2.1 `WinXOS-Apps-Analysis.md`

Lista priorizada de todas las apps pendientes con veredicto por versión (v1.1 / v1.x / v2.0), estimación de esfuerzo y descripción de cómo cada app integra ALIA/Ollama a través de `ALIAProviderAdapter`. Es la hoja de ruta de aplicaciones más completa generada hasta ahora.

**Tabla de prioridades consolidada extraída del documento:**

| Pri | App / Servicio | Tier | Esfuerzo | Versión |
|-----|----------------|------|----------|---------|
| 1 | `winx-system-monitor` (+ panel Ollama) | 2 nativa | 2–3 sem | v1.1 ✅ |
| 2 | `jarwinx-shell` multi-modo | 3 servicio | 2–3 sem | v1.1 ✅ |
| 3 | `winx-notes` | 2 nativa | 2–3 sem | v1.1 ✅ |
| 4 | `winx-package-gui` | 2 nativa | 2 sem | v1.1 ✅ |
| 5 | `winx-clipboard-manager` | 2 nativa | 1 sem | v1.1 ✅ |
| 6 | `winx-quick-launcher` | 2 nativa | 2 sem | v1.1 ✅ |
| 7 | `jarwinx-meet` + transcripción Whisper | 3 servicio | 1–2 sem | v1.1 ✅ |
| 8 | `winx-screenshot` + OCR vía AKI | 2 nativa | 1–2 sem | v1.1 ✅ |
| 9 | `winx-disk-manager` | 2 nativa | 2–3 sem | v1.1 ✅ |
| 10 | `anything-llm` (.wxpkg) | 4 store | 1 sem | v1.x |
| 11 | `WinX Wine Manager` | 2 nativa | 2–3 sem | v1.x |
| 12 | `jarwinx-flow` | 3 servicio | 4–6 sem | v1.x |
| 13 | `WinX AI Dev` (IDE) | 3 servicio | 4–6 sem | v2.0 |

Apps descartadas / diferidas: `screenpipe` (riesgo privacidad), `PentestGPT` (evaluación legal), `Zabbix` (AGPL), `Nextcloud` (AGPL, cubierto por Syncthing), `Postman` (propietario, sustituido por `winx-api`).

### 2.2 `WinXOS-UX-Mejoras-Menus-Iconos-Ventanas.md`

Spec técnica completa para la transición rc12 → v1.1. Define tres sistemas transversales:

**Sistema de ventanas:** el compositor `wlroots 0.20 + SceneFX 0.5` ya soporta `XDG Decoration Protocol` pero las apps React no implementan `xdg-toplevel` con resize handles. La spec define handlers en 8 direcciones (N/NE/E/SE/S/SW/W/NW), bordes Glass activo/inactivo con `backdrop-filter blur(12px)`, y tamaños mínimos por tipo de app.

**Sistema de menús:** ninguna app implementa actualmente la barra `Archivo / Edición / Ver / Herramientas / Ventana / Ayuda`. La spec define el componente `WinXMenuBar` (MUI Menu + MenuItem, 28px, Inter 13px) con un **menú Ayuda estándar obligatorio** para todas las apps que incluye ítem "Preguntar a JarWinX" (`Super+J`).

**FontAwesome 6:** disponible vía npm pero no se usa sistemáticamente. La spec detalla icono por icono para cada app (terminal, files, notes, settings, task manager, calc, regedit, screenshot, system-monitor, firewall, store).

---

## 3. ADRs aceptados: semana 16–24 de junio

### 3.1 Tier 0 / Kernel

**ADR-0071 — AKI sale de Ring 0** *(aceptado 2026-06-17)*

El cambio más significativo de todo el lote. El broker AKI deja de ser un módulo kernel cargable y pasa a ser `winx-akid`, un daemon userspace privilegiado en Tier 1. El contrato MCP no cambia (mismo socket `/run/winx/aki.sock`, mismo JSON-RPC 2.0, mismos nombres y tipos de las 43 tools). Solo cambia dónde se ejecuta el dispatch.

Motivos: AKI es un dispatcher de IPC, no cómputo de IA; sin argumento de latencia real; superficie de ataque máxima y autoinfligida en Ring 0. El ADR-0053 (`aki-shim`) ya demostró que el catálogo completo es reimplementable en userspace Rust.

Clasificación de tools resultante: K0 (sin privilegio especial, ~30 tools), K1 (capability Linux acotada, ~13 tools), K2 (no existe ninguna en el catálogo v1.2).

**ADR-0072 — CFI ⊥ Rust-for-Linux** *(aceptado 2026-06-18)*

`CONFIG_RUST=y` con rustc 1.85 descarta `CONFIG_CFI_CLANG` en el kernel 6.18. Al mover AKI a userspace (ADR-0071), se recupera `CONFIG_CFI_CLANG=y`. Toolchain congelada: rustc 1.85, bindgen-cli 0.69.4, rust-src 1.85.

**ADR-0086 — Arquitectura del ejecutivo WinX-NT** *(aceptado 2026-06-19, aprobación §8.3 concedida)*

Canoniza 8 subsistemas (`ke/ob/mm/io/ps/se/ex/config`) compilados como `winx-nt-core.a` freestanding. Orden de inicialización normativo: KE → OB → MM → IO → PS → SE → CM → EX. Estado actual: 39 de 450 syscalls enrutadas, 13 suites de host en verde. El cargador PE32+ (parse/map/relocate/imports/exports con forwarders) ya está implementado.

**ADR-0087 — csrss: subsistema de entorno Win32** *(aceptado 2026-06-19)*

Formaliza `subsystems/csrss/` como proceso userspace (no hay `win32k.sys` in-kernel). El winsrv mínimo (CreateWindow/DestroyWindow, ciclo WM_CREATE/WM_DESTROY, Post/GetMessage) ya está implementado con tests. LPC sobre socket Unix `/run/winx/csrss.sock` con protocolo framed (cabecera fija: opcode + handle + longitud). Las `NtUser*` expuestas por `ntdll` se resuelven contra csrss por LPC, no como syscalls del ejecutivo.

**ADR-0088 — Subsistema de audio** *(aceptado 2026-06-19)*

3 capas userspace sin código kernel: `winx-audio` (Rust, estado/política — Mixer, endpoints Render/Capture, volumen clamped [0,1], mute, default por dirección), `Audiosrv` (puente PipeWire, enumera nodos y aplica política), y APIs cliente Win32 (`winmm.dll`/`dsound.dll`) sobre el IPC de Audiosrv. Crate `winx-audio` tiene 7 tests en verde. El "PipeWire bridge not yet wired" del código antiguo queda resuelto.

### 3.2 Tier 2 / Desktop (ADR-0062 a 0070)

**ADR-0062 — Portapapeles del sistema**
`wl_data_device` real + `ext-data-control-v1` para el historial (`winx-clipd`). Las tools AKI `clipboard.*` se conectan al `data-device` real con trust L2 (confirmación humana). El portapapeles simulado en React queda eliminado.

**ADR-0063 — Entrada avanzada**
Gestos libinput (swipe 3/4 dedos, pinch), táctil `wl_touch` end-to-end, OSK con `input-method-v2` (reutilizar `wvkbd`/`squeekboard`), perfil tablet (<1280px, touch targets ≥44px).

**ADR-0064 — Screen capture**
`ext-image-copy-capture-v1` + portal XDG `ScreenCast` con consentimiento explícito + PipeWire. Modo presentación: `zwp_idle_inhibit_v1` + ocultar dock/TopBar. `winx-recorder` con punto rojo en TopBar.

**ADR-0065 — Bloqueo de sesión**
`ext-session-lock-v1` en el compositor (único mecanismo seguro). `winx-lockscreen` autentifica vía PAM. Disparadores: `Meta+L`, menú usuario, idle (`ext-idle-notify-v1`). El overlay React `ScreenSaver.tsx` existente no es un lock real.

**ADR-0066 — Accesibilidad**
AT-SPI2 (D-Bus), Orca como lector de pantalla, tema high-contrast en `@winx/ui`, escalado global (1.0–2.0), WCAG 2.1 AA, `reduce-motion`/`reduce-transparency` desactivan blur y animaciones Glass.

**ADR-0067 — i18n ES/EN/FR**
Sin `i18next` (duplicaría la infra existente en M7). Reutilizar `@winx/shell` Catalog. ES por defecto, EN/FR primera clase, fallback siempre a ES. CI `i18n-check` falla si hay clave sin traducir.

**ADR-0068 — Correo y calendario**
`winx-mail` y `winx-calendar` son addons Tier 4 (.wxpkg), fuera de la ISO base. Red opt-in por cuenta bajo deny-all. HTML del correo en sandbox con remotos bloqueados por defecto (anti-tracking).

**ADR-0069 — CRDT colaborativo**
Edición colaborativa con Yjs/automerge sobre `jarwinx-mesh` (LAN only, X25519 + ML-KEM-768). Presencia (cursores), resolución por CRDT, historial local. Sin servidor en la nube.

**ADR-0070 — Sincronización de configuración**
Perfil de experiencia serializable (dock, wallpaper, tema, atajos, audio, idioma) sincronizado entre hosts mediante `winx-syncd` (Tier 3) sobre `jarwinx-mesh` cifrado. Resolución last-writer-wins. Emparejamiento fuera de banda (código/QR).

### 3.3 Tier 3 / Servicios (ADR-0073 a 0077)

**ADR-0073 — Fallback gráfico**
Cadena canónica: GPU acelerada → llvmpipe software (variables de entorno Mesa) → Weston pixman (sin layer-shell, solo barra). No usar `nomodeset` (borra KMS). Pendiente: compositor de fallback sin SceneFX que preserve el panel sin GPU.

**ADR-0074 — Firmware no-libre en ISO**
Excepción acotada a ADR-0004: `firmware-intel-graphics` (GuC/HuC obligatorio para i915), `firmware-amd-graphics`, `firmware-misc-nonfree`. Solo firmware redistribuible sin red. Debe listarse en THIRD-PARTY-NOTICES.md y en el SBOM por release. Sin perfil de ISO "100% libre" paralelo.

**ADR-0075 — JarWinX Shell multi-modo**
Tres modos con perfil de whitelist AKI diferente aplicado en el broker (no solo en el prompt):

| Modo | Propósito | Whitelist AKI |
|------|-----------|---------------|
| `plan` (Architect) | Planificación, specs | `fs.read/list`, `pkg.list`, `svc.list` |
| `code` (Coder) | Edición, tests, diff | `fs.*`, `process.*`, `pkg.*`, `shell.exec` |
| `debug` (Debugger) | Trazado de errores | `process.list`, `fs.read`, journal/log |

MCP Marketplace integrado en el WinX Store: paquetes `winxos-mcp-<tool>.wxpkg` con metadatos MCP. `Settings → IA / MCP` muestra el catálogo con toggle por tool.

**ADR-0076 — AKI Hooks System** *(pendiente aprobación §8.3)*
Trait `AkiHook` en `winx-akid`:
```rust
pub trait AkiHook: Send + Sync {
    fn pre_invoke(&self, ctx: &InvokeCtx) -> Result<(), AkiError>;
    fn post_invoke(&self, ctx: &InvokeCtx, result: &ToolResult);
}
```
Pre-hook: valida paths, puede abortar. Post-hook: emite eventos al bus `@winxos/interwinx` y enriquece el log de auditoría. Hooks firmados con minisign (ADR-0045). El dispatch al userspace (ADR-0071) reduce el riesgo respecto a la propuesta original en Ring 0.

**ADR-0077 — Memoria persistente JarWinX**
SQLite cifrado (sqlcipher) en `~/.config/jarwinx/memory.db`. Compatible con API de mem0. 100% local, cero red. Tres nuevas tools AKI: `memory.read`, `memory.write`, `memory.forget` (con confirmación explícita la primera vez). Panel en `Settings → IA` para inspección y purga.

**ADR-0085 — Satélites JarWinX en el mesh**
ESP32-S3-JarWinX como clase de peer propia (`_jarwinx-sat._tcp.local.`). Bridge de voz promovido a servicio Tier 3 nativo `winx-voiced`. Nuevo método en jarwinx-mesh: `mesh.route_nearest` (selecciona satélite por RSSI/recency/latencia). Fan-out configurable (un dispositivo / todos). El orbe JarWinX permanece como UI local Tier 2.

### 3.4 Estrategia de nativización (ADR-0078 a 0084)

**ADR-0078 — Paraguas de nativización**
Criterio: reescribir la experiencia (GUI, orquestación, configuración), nunca el motor (Gecko, LibreOffice, cripto, códecs, Syncthing core, WireGuard datapath, ollama/whisper/Piper).

4 patrones técnicos:
- **P1** — GUI + sidecar Rust expuesto como tool MCP del AKI
- **P2** — Embeber motor web (Monaco, xterm.js, pdf.js) en winx-jr
- **P3** — `@winx/ui`: biblioteca compartida de componentes Glass + hooks AKI
- **P4** — MCP-first: toda app nativa publica sus acciones como tools AKI en el manifest `.wxapp`

3 palancas que justifican nativizar (al menos una debe cumplirse): integración AKI/MCP, Glass DS, eliminar copyleft o telemetría.

**Apps nativas aceptadas en este bloque:**

| ADR | App | Patrón | Descripción |
|-----|-----|--------|-------------|
| 0079 | `winx-vault` | P1 (Rust + .wxapp) | Gestor contraseñas KDBX 4, Argon2id, RustCrypto. Sustituye KeePassXC (GPL) |
| 0080 | `winx-vpn` | P1 (Rust + .wxapp) | GUI WireGuard sobre netlink/wg. Coordina con winx-net y firewall |
| 0081 | `winx-api` | P2 (.wxapp) | Cliente REST. Modelo compartido con nodo HTTP de JarWinX Flow |
| 0082 | `winx-git` | P1 (Rust + .wxapp) | GUI Git sobre libgit2 / git2-rs. Tools AKI git.* para modo Coder |
| 0083 | `winx-sync` | P2 (.wxapp) | UI Syncthing sobre su REST API. Core Syncthing sin fork |
| 0084 | Applets .wxapp | P1/P2 | De-fork de ReactOS: calc, paint, regedit (notes y taskmgr ya hechos) |

---

## 4. Documentación que hay que actualizar

Estos documentos en Drive tienen datos que contradicen los ADRs aceptados:

### 4.1 Críticos (contradicen ADRs aceptados)

**`WinX_OS_Arquitectura_Completa.md` / Google Doc**
- Tier 0 muestra AKI como módulo kernel Ring 0 → actualizar a `winx-akid` daemon Tier 1 (ADR-0071)
- Base Linux: 6.12 LTS → 6.18 LTS (ADR-0009 ya actualizado internamente pero el doc de arquitectura general no)
- Tier 3 lista "LumeX Shell" y "LumeX Mesh" como nombres → el rebranding a JarWinX ya es ADR-0007 aceptado

**`Arranque_WinXOS.md`**
- Fase 5 "AKI online" describe el módulo kernel → reescribir como daemon `winx-akid` lanzado por `winxos-init`
- `Audiosrv` marcado como "PipeWire bridge not yet wired" → ya tiene arquitectura completa (ADR-0088)
- csrss descrito sin winsrv → ya implementado con tests (ADR-0087)

**`ROADMAP-FINAL.md`** (snapshot 04/06/2026)
- Tier 1: ntdll/kernel32/user32/gdi32/advapi32/msvcrt marcados como MANIFEST-ONLY bloqueantes v1.0. El desbloqueador (importación de Wine 11) sigue pendiente, pero csrss (29 checks + winsrv) y el ejecutivo NT (39 syscalls) han avanzado significativamente desde el snapshot. Actualizar estado real.
- Tier 0: "AKI skeleton Rust; socket no funcional" → el broker se mueve a userspace (ADR-0071), actualizar roadmap.
- ADRs propuestos pendientes: ADRs 0062–0088 ya están aceptados, sacarlos de "pendientes".

### 4.2 Importantes (campos vacíos o faltantes)

**`10_Catalogo_Servicios.md`**
Cada ADR de las apps nativas (0079–0084) exige explícitamente registrar la app aquí antes de codear. Faltan: `winx-vault`, `winx-vpn`, `winx-api`, `winx-git`, `winx-sync`, `winx-voiced`, `winx-clipd`, `winx-akid`. También los nuevos servicios de Tier 3: `winx-syncd` (ADR-0070), `winx-lockscreen` (ADR-0065).

**`01_Arquitectura_Kernel.md`**
- §4 AKI: placement Ring 0 obsoleto → daemon userspace
- Toolchain Rust congelada (rustc 1.85, bindgen 0.69.4) no está documentada → añadir según ADR-0072
- Estado ejecutivo WinX-NT: 39/450 syscalls enrutadas, 13 suites test → actualizar

**`THIRD-PARTY-NOTICES.md`**
Falta listar el firmware no-libre incluido en la ISO según ADR-0074: `firmware-intel-graphics` (GuC/HuC), `firmware-amd-graphics`, `firmware-misc-nonfree`, cada uno con su licencia para el SBOM.

**`00_WinXOS_y_JarWinX.md`**
JarWinX Shell descrito como agente de propósito general. Añadir: modos plan/code/debug (ADR-0075), MCP Marketplace (ADR-0075), memoria persistente SQLite (ADR-0077), satélites ESP32-S3 como peers mesh (ADR-0085).

---

## 5. SDK — Qué actualizar y qué ampliar

### 5.1 `@winx/ui` — crear como paquete propio (P3, ADR-0078)

Actualmente no existe como paquete npm independiente. Los componentes Glass están dispersos en apps individuales. Hay que extraerlos y crear `@winx/ui` con:

**Componentes definidos hoy en el doc de UX:**

```typescript
// Componentes mínimos para v1.1
WinXTitlebar          // Barra de título con FA6 (minus/expand/xmark)
WinXMenuBar           // Sistema de menús (28px, Inter 13px, Glass sutil)
WinXStatusBar         // Barra de estado (22px, 12px)
WinXNotification      // Notificaciones por tipo con icono FA
```

**Tokens Glass de accesibilidad** (ADR-0066 exige alta variante de contraste):
```typescript
// Añadir al Glass Design System
tokens.border.active   = "rgba(255,255,255,0.15)"
tokens.border.inactive = "rgba(255,255,255,0.06)"
tokens.border.highContrast = "#FFFFFF"  // ADR-0066
tokens.blur.default    = "backdrop-filter: blur(12px)"
tokens.blur.reduced    = "none"  // reduce-transparency
```

**Menú Ayuda estándar** — obligatorio en todas las apps:
```
Ayuda
├── [fa-circle-question]  Documentación         F1
├── [fa-keyboard]         Atajos de teclado      Ctrl+/
├── [fa-bug]              Reportar un problema
├── ─────────────────────────────────────────────
├── [fa-robot]            Preguntar a JarWinX    Super+J
└── [fa-circle-info]      Acerca de {NombreApp}
```

### 5.2 Manifest `.wxapp` — nuevo campo `mcp_tools` (ADR-0078 §3.P4)

El esquema actual del manifest no incluye declaración de tools MCP. ADR-0078 establece que toda app nativa **debe** publicar sus acciones como tools en el manifest. Hay que añadir:

```jsonc
{
  "name": "winx-notes",
  "version": "1.0.0",
  "tier": 2,
  "mcp_tools": [
    {
      "id": "notes.summarize",
      "description": "Resume el documento activo con JarWinX",
      "capability_class": "K0",
      "requires_confirmation": false
    },
    {
      "id": "notes.open_file",
      "description": "Abre un archivo de texto",
      "capability_class": "K0",
      "requires_confirmation": false
    }
  ],
  "min_window": { "width": 480, "height": 360 }
}
```

El campo `capability_class` sigue la clasificación K0/K1/K2 de ADR-0071. El CI debe verificar que toda app nativa declare al menos una tool (check del pattern P4).

### 5.3 Catálogo AKI — ampliación a v1.3

El catálogo actual es v1.2 con 43 tools. Los ADRs aceptados generan 15 tools nuevas:

**Grupo `memory.*`** (ADR-0077 — SQLite cifrado JarWinX):
- `memory.read` — recuperar contexto relevante por query semántica
- `memory.write` — persistir un hecho o preferencia del usuario
- `memory.forget` — borrar (derecho al olvido, traza en auditoría)

**Grupo `vault.*`** (ADR-0079 — winx-vault KDBX):
- `vault.list` — listar entradas (sin mostrar contraseñas)
- `vault.get` — obtener credencial (requiere desbloqueo + confirmación)
- `vault.put` — guardar nueva entrada

**Grupo `vpn.*`** (ADR-0080 — winx-vpn WireGuard):
- `vpn.up` — levantar túnel (K1, `CAP_NET_ADMIN`)
- `vpn.down` — cerrar túnel (K1)
- `vpn.status` — estado del túnel y handshake

**Grupo `git.*`** (ADR-0082 — winx-git):
- `git.status` — estado del repositorio activo
- `git.diff` — diff de cambios staged/unstaged
- `git.commit` — commit con mensaje

**Grupo `sync.*`** (ADR-0083 — winx-sync/Syncthing):
- `sync.status` — estado de sincronización de carpetas

**Grupo `notes.*`** (Apps Analysis de hoy — winx-notes):
- `notes.summarize` — resumir documento activo con ALIA

**Clasificación K0/K1 para las nuevas tools:**

| Tool | Clase | Justificación |
|------|-------|---------------|
| `memory.*` | K0 | Solo lectura/escritura de SQLite local |
| `vault.list` | K0 | Solo metadatos, sin contraseñas |
| `vault.get/put` | K0+confirm | Requiere confirmación explícita |
| `vpn.up/down` | K1 | `CAP_NET_ADMIN` acotado |
| `vpn.status` | K0 | Solo lectura |
| `git.*` | K0 | Acceso local sin privilegio especial |
| `sync.status` | K0 | Solo lectura vía REST API de Syncthing |
| `notes.summarize` | K0 | Llamada a ALIA local |

### 5.4 AKI Hooks System — nuevo punto de extensión (ADR-0076)

Una vez aprobado en §8.3, el devkit debe incluir:

**Template de hook P1 (path-jail):**
```rust
// apps/winx-notes/src/hooks/path_jail_hook.rs
pub struct PathJailHook {
    allowed_prefix: PathBuf,
}

impl AkiHook for PathJailHook {
    fn pre_invoke(&self, ctx: &InvokeCtx) -> Result<(), AkiError> {
        if let Some(path) = ctx.param_path() {
            if !path.starts_with(&self.allowed_prefix) {
                return Err(AkiError::Forbidden("path outside sandbox"));
            }
        }
        Ok(())
    }

    fn post_invoke(&self, _ctx: &InvokeCtx, _result: &ToolResult) {}
}
```

**Template de hook P2 (eventos InterWinX):**
```rust
// Emite evento al bus cuando se instala un paquete
impl AkiHook for PkgEventHook {
    fn pre_invoke(&self, _ctx: &InvokeCtx) -> Result<(), AkiError> { Ok(()) }

    fn post_invoke(&self, ctx: &InvokeCtx, result: &ToolResult) {
        if ctx.tool_id() == "pkg.install" && result.is_ok() {
            interwinx_bus::emit("pkg.installed", result.payload());
        }
    }
}
```

Ambos hooks deben firmarse con `minisign` (ADR-0045) antes de cargarse en `winx-akid`.

### 5.5 JarWinX Shell SDK — modos y memoria (ADR-0075 + 0077)

El SDK necesita documentar cómo las apps integran con el shell multi-modo:

**Registro de modo en manifest:**
```jsonc
{
  "jarwinx_modes": {
    "plan": ["fs.read", "pkg.list"],
    "code": ["fs.*", "process.*", "pkg.*"],
    "debug": ["process.list", "fs.read"]
  }
}
```

**Uso de `ALIAProviderAdapter` desde apps:**
```typescript
// winx-notes: resumen con IA
import { ALIAProviderAdapter } from '@winx/intelligence';

const alia = new ALIAProviderAdapter({ model: 'salamandra-7b-instruct' });
const summary = await alia.generate({
  system: 'Eres un asistente de escritura. Resume el documento en 3 párrafos.',
  user: documentContent,
  maxTokens: 500,
});
```

**Uso de la API de memoria persistente:**
```typescript
// jarwinx-shell: leer contexto previo
import { AkiClient } from '@winx/aki';

const aki = new AkiClient();
const context = await aki.invoke('memory.read', {
  query: 'preferencias del usuario sobre formato de código',
  limit: 5,
});
```

### 5.6 Sistema de ventanas — cambios en el devkit

El doc de UX de hoy define `WinXTitlebar` como componente compartido. Las apps deben dejar de implementar sus propias barras de título y migrar a este componente. Tamaños mínimos por tipo de app son ahora normativos:

| Tipo | Ancho mín. | Alto mín. |
|------|-----------|-----------|
| Applet (calc, color picker) | 280px | 360px |
| App media (notes, calendar) | 480px | 360px |
| App compleja (files, settings) | 640px | 480px |
| App fullscreen (system-monitor) | 800px | 600px |
| IDE / dev tools | 1024px | 600px |

Estos valores deben declararse en el manifest `.wxapp` (`min_window`) y validarse en CI.

---

## 6. Checklist de acciones ordenadas por prioridad

### Prioridad 1 — Inmediato (prerequisito para codear apps nuevas)

- [ ] Registrar en `10_Catalogo_Servicios.md` todas las apps de ADR-0079 a ADR-0085 y `winx-voiced` (requisito explícito de cada ADR antes de codear)
- [ ] Listar firmware no-libre en `THIRD-PARTY-NOTICES.md` y SBOM (requisito ADR-0074)
- [ ] Crear `@winx/ui` como paquete npm con `WinXTitlebar`, `WinXMenuBar`, `WinXStatusBar`, `WinXNotification`
- [ ] Ampliar schema del manifest `.wxapp` con campo `mcp_tools` y `min_window`

### Prioridad 2 — Esta semana

- [ ] Actualizar `Arranque_WinXOS.md`: AKI como daemon, Audiosrv conectado, csrss con winsrv
- [ ] Actualizar `01_Arquitectura_Kernel.md` §4: placement AKI + toolchain Rust congelada
- [ ] Actualizar `WinX_OS_Arquitectura_Completa.md`: base 6.18 LTS, `winx-akid` daemon
- [ ] Ampliar catálogo AKI a v1.3 con los 15 grupos de tools nuevas (`memory.*`, `vault.*`, `vpn.*`, `git.*`, `sync.*`, `notes.*`)
- [ ] Actualizar `00_WinXOS_y_JarWinX.md`: modos shell, memoria persistente, satélites ESP32

### Prioridad 3 — Próximo ciclo

- [ ] Actualizar `ROADMAP-FINAL.md` con el estado real de Tier 0/1 post-ADR-0086/0087
- [ ] Añadir templates de AKI Hooks al devkit (post aprobación §8.3 de ADR-0076)
- [ ] Documentar `ALIAProviderAdapter` y `AkiClient` en la guía del SDK para apps nativas
- [ ] Añadir check CI `mcp_tools` (toda app nativa declara al menos una tool — P4)
- [ ] Implementar resize handles en 8 direcciones en `winxos-compositor` (Fase 1 del doc de UX)

---

## 7. Estado consolidado por tier (post análisis)

| Tier | Estado real (25/06/2026) |
|------|-----------------------------|
| **Tier 0 — Kernel** | Linux 6.18 fork stub. WinX-NT: 39/450 syscalls, 13 suites test. AKI en transición a userspace (ADR-0071 aceptado). CFI recuperable al completar la migración. |
| **Tier 1 — Sistema base** | csrss: consola + LPC + winsrv mínimo. winx-audio: Mixer Rust con 7 tests. Audiosrv: backend PipeWire sin wiring completo. DLLs Win32: aún MANIFEST-ONLY (bloqueante). |
| **Tier 2 — Desktop** | ~85% funcional. Faltan: menús de app, resize handles, FA6 sistemático, @winx/ui, ext-session-lock-v1, AT-SPI2. 9 apps nuevas con ADR aceptado pendientes de scaffold. |
| **Tier 3 — Servicios** | JarWinX Shell parcial (sin multi-modo ni memoria). JarWinX Meet real (sin transcripción). Flow y Server MANIFEST-ONLY. winx-voiced pendiente de implementar. |
| **Tier 4 — Addons** | 10 paquetes .wxpkg en catálogo. 6 nuevas apps nativas con ADR (vault, vpn, api, git, sync, applets) sin directorio de código todavía. |

---

*Análisis generado el 2026-06-25 a partir de la revisión completa de `winx.zip` (docs/ + decisions/ADR-0062 a ADR-0088) y los dos documentos nuevos creados hoy.*
*Siguiente revisión recomendada tras completar las acciones de Prioridad 1.*
