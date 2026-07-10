# AKI — AI Kernel Interface — Manual del Desarrollador

> **Audiencia**: desarrolladores de apps `.wxapp`, integradores de agentes IA, contribuidores al kernel y cualquier persona que quiera entender, usar o extender el sistema de inteligencia artificial integrado en WinX.
>
> **Versión objetivo**: WinX v1.2 (catálogo de 43 tools).
> **⚠️ Estado del catálogo (2026-06-18):** este manual describe el diseño del catálogo v1.0 (40 tools) y conserva valor de referencia, pero el catálogo **vigente es v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). **Algunos nombres de tool de las secciones siguientes difieren de la implementación real**; la **fuente canónica** es `kernel/aki/src/tools/` + `dispatch.rs`. Implementación actual: **43/43 tools reales boot-verificadas / 0 ENOSYS** — `reg.*` y `speech.*` ahora son reales (ya no ENOSYS). El broker se reubica a daemon userspace `winx-akid` por **ADR-0071** (el contrato MCP y el catálogo no cambian).

>
> **ADR de referencia**: [ADR-0010](../../decisions/ADR-0010-aki-mcp-broker-tier0.md) · [ADR-0007](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md).
>
> **Código fuente**: `kernel/aki/` (módulo kernel Rust) · `apps/sdk/packages/@winxos/aki/` (cliente TypeScript).

---

## 0. TL;DR

AKI es el **AI Kernel Interface** de WinX: un módulo kernel (Tier 0) escrito en Rust que expone un servidor MCP (Model Context Protocol) sobre un UNIX socket. Cualquier agente local —JarWinX Shell, una app `.wxapp`, un script, un IDE— puede conectarse a `/run/winx/aki.sock` y **orquestar el sistema operativo completo** a través de 43 tools tipadas (v1.2), con modelo de permisos deny-all y auditoría inmutable.

```
Agente (JarWinX Shell, .wxapp, script)
         │  JSON-RPC 2.0 (MCP)
         ▼
/run/winx/aki.sock   ← UNIX socket, modo 0660, root:winx
         │
         ▼
AKI MCP Broker  (kernel/aki, Rust no_std, Ring 0)
    ├── perms.rs     motor de permisos  (deny-all default)
    ├── dispatch.rs  enrutado a tool
    ├── audit.rs     log BLAKE2s hash-chain (inmutable)
    └── tools/       40 implementaciones (fs, process, registry, net...)
         │
         ▼
WinX-NT · Linux kernel · Servicios Tier 1
```

---

## 1. Contexto: ¿por qué IA en el kernel?

WinX integra la IA en el sistema operativo, no como aplicación extra. Esto requiere un boundary controlado entre los agentes IA (que corren en userspace) y los recursos del sistema (que son Ring 0).

**Sin AKI**, un agente tendría que usar syscalls NT directamente, abrir puertos TCP o pasar por D-Bus — opciones con superficies de ataque amplias y sin auditoría unificada.

**Con AKI**, el kernel expone exactamente lo que decide exponer, nada más:

| Sin AKI | Con AKI |
| --- | --- |
| Agente usa `fork()`, `exec()`, `open()` directamente | Agente llama `process.start` con args validados |
| Cualquier proceso puede leer `/etc/passwd` | `fs.read` requiere autorización explícita + path allowlist |
| Sin registro centralizado de qué hizo la IA | Audit log hash-chain inmutable en `/var/log/winx/aki-audit.log` |
| Agente abriría red para "tools remotas" | UNIX socket solo — sin red posible por diseño |

El resultado: un sistema donde **la IA puede hacer más cosas que en cualquier otro OS**, con **más control auditable que en cualquier otro OS**.

---

## 2. Arquitectura del módulo AKI

### 2.1 Posición en el sistema

```
┌────────────────────────────────────────────────────────────────────────┐
│  Tier 3 — Servicios (userspace, opt-in)                               │
│   jarwinx-shell  jarwinx-meet  jarwinx-mesh  apps .wxapp                    │
│         │              │         │          │                          │
│         └──────────────┴─────────┴──────────┘                         │
│                     /run/winx/aki.sock  ← UNIX socket (0660 root:winx)│
├────────────────────────────────────────────────────────────────────────┤
│  Tier 0 — Kernel                                                       │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  AKI Module  (Rust, no_std, módulo cargable)                    │   │
│  │   ipc/socket.rs  ← accepta conexiones y lee frames MCP         │   │
│  │   ipc/proto.rs   ← JSON-RPC 2.0 + tipos Anthropic MCP          │   │
│  │   broker.rs      ← enruta tool calls                           │   │
│  │   perms.rs       ← matrix agente × tool, deny-all              │   │
│  │   dispatch.rs    ← invoca la tool concreta                      │   │
│  │   audit.rs       ← hash-chain BLAKE2s → aki-audit.log          │   │
│  │   tools/         ← 11 módulos, 43 tools (v1.2)                        │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                           │                                            │
│           ┌───────────────┼───────────────┐                           │
│           ▼               ▼               ▼                           │
│       WinX-NT         Linux VFS       Tier 1 services                 │
│    (PM, MM, OB...)   (vfs, net...)  (services.exe SCM)                │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Principios de diseño (no negociables)

1. **UNIX socket únicamente.** El módulo no contiene ningún código de transporte TCP/UDP/QUIC. Esta restricción está compilada en el binario (ADR-0005).
2. **Default deny-all.** Sin configuración previa, ninguna tool responde. Toda autorización es explícita.
3. **Auditoría inmutable.** Cada invocación queda en un log append-only con hash-chain BLAKE2s y firma de nodo Ed25519. No hay forma de borrar entradas sin romper la cadena.
4. **Sin red exterior.** El módulo AKI no puede originar conexiones salientes. La IA no puede "phone home".
5. **Módulo independiente.** El kernel arranca sin AKI. `rmmod aki` deja el sistema completamente funcional (sin IA integrada).
6. **Multi-arquitectura.** AKI funciona idéntico en x86-64 y aarch64.

### 2.3 Ciclo de vida del módulo

```bash
# Carga (normalmente en boot por winxos-init si AKI está habilitado)
modprobe aki

# Verificar que el socket está activo
ls -la /run/winx/aki.sock
# srw-rw---- 1 root winx ... /run/winx/aki.sock

# Descarga (elimina el socket, el sistema sigue funcionando)
rmmod aki
```

Configuración de carga automática:

```toml
# /etc/winx/aki.conf
[module]
autoload     = true          # cargar en boot (default: true)
socket_perms = "0660"        # modo del UNIX socket
socket_group = "winx"        # grupo con acceso

[audit]
path         = "/var/log/winx/aki-audit.log"
max_size_mb  = 512
rotation     = "weekly"
sign_key     = "/etc/winx/aki/node.key"   # clave Ed25519 generada en primer boot
```

---

## 3. El protocolo MCP sobre AKI

### 3.1 MCP (Model Context Protocol)

AKI implementa el estándar **Model Context Protocol** de Anthropic (MIT), que define tres primitivas:

| Primitiva | Dirección | Descripción |
| --- | --- | --- |
| **Tool** | Agente → Sistema | Función invocable. El agente llama, el sistema ejecuta y responde. |
| **Resource** | Sistema → Agente | Datos disponibles para lectura (archivos, registros, streams). |
| **Prompt** | Sistema → Agente | Plantillas de prompt con argumentos tipados. |

AKI v1.2 expone principalmente **Tools** (43 tools). Los Resources y Prompts MCP se añaden en v1.x.

### 3.2 Transporte: JSON-RPC 2.0

Cada mensaje en el socket es una línea JSON terminada en `\n` (newline-delimited JSON):

```
{"jsonrpc":"2.0","id":"req-001","method":"tools/call","params":{...}}\n
```

Métodos MCP soportados en v1.0:

| Método | Dirección | Descripción |
| --- | --- | --- |
| `initialize` | C → S | Handshake inicial, negocia versión MCP |
| `tools/list` | C → S | Lista las tools disponibles (filtradas por permisos del agente) |
| `tools/call` | C → S | Invoca una tool |
| `notifications/message` | S → C | Notificación asíncrona del sistema al agente |
| `ping` / `pong` | bidireccional | Keepalive |

### 3.3 Handshake de inicialización

```jsonc
// C → S: initialize
{
  "jsonrpc": "2.0",
  "id": "1",
  "method": "initialize",
  "params": {
    "protocolVersion": "2024-11-05",
    "capabilities": { "tools": {} },
    "clientInfo": {
      "name": "jarwinx-shell",
      "version": "1.0.0",
      "agentId": "jarwinx-shell@hostname"  // identificador único del agente (para permisos)
    }
  }
}

// S → C: response
{
  "jsonrpc": "2.0",
  "id": "1",
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": { "tools": { "listChanged": true } },
    "serverInfo": {
      "name": "winx-aki",
      "version": "1.0.0-dev"
    }
  }
}
```

### 3.4 Llamada a una tool

```jsonc
// C → S: tools/call
{
  "jsonrpc": "2.0",
  "id": "req-042",
  "method": "tools/call",
  "params": {
    "name": "fs.read_file",
    "arguments": {
      "path": "~/Documents/nota.txt",
      "encoding": "utf8"
    }
  }
}

// S → C: resultado exitoso
{
  "jsonrpc": "2.0",
  "id": "req-042",
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Contenido del archivo..."
      }
    ],
    "isError": false
  }
}

// S → C: error (tool no autorizada)
{
  "jsonrpc": "2.0",
  "id": "req-042",
  "error": {
    "code": -32001,
    "message": "AKI_PERMISSION_DENIED",
    "data": {
      "tool": "fs.read_file",
      "agent": "mi-app@hostname",
      "reason": "Tool not in agent allowlist"
    }
  }
}
```

### 3.5 Códigos de error AKI

| Código | Nombre | Descripción |
| --- | --- | --- |
| `-32001` | `AKI_PERMISSION_DENIED` | Tool no autorizada para este agente |
| `-32002` | `AKI_PATH_BLOCKED` | Ruta en lista de bloqueo del sistema |
| `-32003` | `AKI_TOOL_UNAVAILABLE` | Tool requiere un servicio no instalado (p. ej. speech.* sin winx-speech) |
| `-32004` | `AKI_CONFIRMATION_REQUIRED` | Tool destructiva necesita confirmación interactiva |
| `-32005` | `AKI_RATE_LIMITED` | Demasiadas llamadas en ventana de tiempo |
| `-32006` | `AKI_RESOURCE_BUSY` | Recurso bloqueado por otra operación |
| `-32007` | `AKI_NOT_SUPPORTED_ARCH` | Tool no disponible en esta arquitectura |
| `-32600` | `INVALID_REQUEST` | JSON-RPC estándar: petición malformada |
| `-32601` | `METHOD_NOT_FOUND` | Método MCP desconocido |
| `-32602` | `INVALID_PARAMS` | Argumentos de tool inválidos o faltantes |

---

## 4. Catálogo de tools (diseño v1.0; vigente v1.2 = 43 — ver banner de estado)

> Las tools se agrupan en 11 categorías (diseño v1.0 = 40; vigente v1.2 = 43). En cada tool se indica: nombre, descripción, argumentos de entrada (JSON Schema), tipo de retorno, nivel de riesgo y si requiere confirmación interactiva.

**Niveles de riesgo:**
- 🟢 **read-only** — no modifica estado del sistema
- 🟡 **write** — modifica estado pero reversible
- 🔴 **destructive** — efectos permanentes o sistémicos; requiere confirmación adicional

---

### 4.1 `process.*` — Gestión de procesos

#### `process.list`
```jsonc
// Descripción: lista todos los procesos activos con info básica
// Riesgo: 🟢 read-only

// Argumentos:
{ "filter": "string (opcional, filtra por nombre)" }

// Retorno:
{
  "processes": [
    {
      "pid": 1234,
      "name": "jarwinx-shell",
      "user": "alice",
      "cpu_percent": 2.1,
      "mem_mb": 48.5,
      "status": "running",   // running | sleeping | stopped | zombie
      "parent_pid": 1,
      "cmd": "/usr/bin/jarwinx-shell --interactive"
    }
  ]
}
```

#### `process.info`
```jsonc
// Riesgo: 🟢 read-only
{ "pid": 1234 }

// Retorno: objeto proceso con campos extendidos (handles NT, sesión, SID, módulos cargados)
```

#### `process.tree`
```jsonc
// Riesgo: 🟢 read-only  — árbol padre→hijos
{ "root_pid": 1 }  // omitir para árbol completo
```

#### `process.start`
```jsonc
// Riesgo: 🟡 write
{
  "executable": "/usr/bin/notepad",
  "args": ["~/Documents/nota.txt"],
  "env": { "MY_VAR": "value" },   // opcional
  "cwd": "~/Documents",           // opcional
  "detach": true                  // opcional, default false
}
// Retorno: { "pid": 5678 }
```

#### `process.kill`
```jsonc
// Riesgo: 🔴 destructive (para PID críticos: confirmación requerida)
{
  "pid": 1234,
  "signal": "SIGTERM"   // SIGTERM | SIGKILL | SIGINT — default SIGTERM
}
// Retorno: { "success": true }
```

---

### 4.2 `fs.*` — Sistema de archivos

#### `fs.read_file`
```jsonc
// Riesgo: 🟢 read-only  (sujeto a path allowlist)
{
  "path": "~/Documents/nota.txt",
  "encoding": "utf8",    // utf8 | base64 | binary — default utf8
  "max_bytes": 1048576   // límite de lectura, default 1 MB, max 50 MB
}
// Retorno: { "content": "...", "size_bytes": 42, "encoding": "utf8" }
```

#### `fs.write_file`
```jsonc
// Riesgo: 🟡 write  (sujeto a path allowlist de escritura)
{
  "path": "~/Documents/nota.txt",
  "content": "Nuevo contenido...",
  "encoding": "utf8",        // utf8 | base64
  "create_dirs": false,      // crear directorios padres si no existen
  "overwrite": true          // default true; false lanza error si existe
}
// Retorno: { "bytes_written": 19, "path": "/home/alice/Documents/nota.txt" }
```

#### `fs.list_dir`
```jsonc
// Riesgo: 🟢 read-only
{
  "path": "~/Documents",
  "recursive": false,        // default false
  "include_hidden": false,   // default false
  "filter": "*.md"           // glob opcional
}
// Retorno:
{
  "entries": [
    {
      "name": "nota.txt",
      "path": "/home/alice/Documents/nota.txt",
      "type": "file",        // file | dir | symlink
      "size_bytes": 1024,
      "modified": "2026-05-20T10:30:00Z",
      "created": "2026-05-01T08:00:00Z"
    }
  ],
  "total": 5
}
```

#### `fs.stat`
```jsonc
// Riesgo: 🟢 read-only — metadatos de un archivo/directorio
{ "path": "~/Documents/nota.txt" }
// Retorno: objeto con size, tipo, fechas, permisos POSIX, ACL NT, checksum SHA256
```

#### `fs.search`
```jsonc
// Riesgo: 🟢 read-only — búsqueda de texto completo (índice Tantivy)
{
  "query": "reunión presupuesto",
  "path": "~/Documents",        // raíz de búsqueda
  "file_types": ["md", "txt", "pdf"],  // opcional
  "max_results": 20             // default 10, max 100
}
// Retorno:
{
  "results": [
    {
      "path": "/home/alice/Documents/presupuesto.md",
      "score": 0.95,
      "snippet": "...la **reunión** de **presupuesto** del Q3...",
      "line": 42
    }
  ]
}
```

#### `fs.watch`
```jsonc
// Riesgo: 🟢 read-only — suscripción a cambios (inotify)
// Retorna un stream de notificaciones vía el WebSocket/socket AKI
{
  "path": "~/Documents",
  "recursive": true,
  "events": ["create", "modify", "delete", "rename"]
}
// Notificaciones posteriores (S → C):
// { "event": "modify", "path": "/home/alice/Documents/nota.txt", "ts": "..." }
```

#### `fs.delete`
```jsonc
// Riesgo: 🔴 destructive
{
  "path": "~/Documents/borrador.txt",
  "recursive": false    // true para directorios
}
```

#### `fs.copy` / `fs.move`
```jsonc
// fs.copy: 🟡 write  /  fs.move: 🟡 write
{ "from": "~/a.txt", "to": "~/b.txt", "overwrite": false }
```

---

### 4.3 `reg.*` — Registro NT

El registro NT almacena configuración del sistema y de las aplicaciones. Equivale conceptualmente a `HKEY_*` de Windows.

#### `reg.read`
```jsonc
// Riesgo: 🟢 read-only
{
  "key": "HKCU\\Software\\MiApp\\Settings",
  "name": "theme"           // nombre del valor; omitir para leer todos los valores de la clave
}
// Retorno:
{
  "name": "theme",
  "type": "REG_SZ",         // REG_SZ | REG_DWORD | REG_QWORD | REG_BINARY | REG_MULTI_SZ | REG_EXPAND_SZ
  "value": "dark"
}
```

#### `reg.write`
```jsonc
// Riesgo: 🟡 write
{
  "key": "HKCU\\Software\\MiApp\\Settings",
  "name": "fontSize",
  "type": "REG_DWORD",
  "value": 16
}
```

#### `reg.list`
```jsonc
// Riesgo: 🟢 read-only — subclaves y valores de una clave
{ "key": "HKCU\\Software\\MiApp" }
// Retorno: { "subkeys": ["Settings", "Cache"], "values": [{...}, {...}] }
```

#### `reg.delete`
```jsonc
// Riesgo: 🔴 destructive (para claves de sistema: confirmación)
{
  "key": "HKCU\\Software\\MiApp\\Settings",
  "name": "obsoleto",   // omitir para borrar la clave entera (recursivo)
  "recursive": false
}
```

**Hives disponibles:**

| Hive | Descripción | Acceso default |
| --- | --- | --- |
| `HKCU` | Current User — `~/.winx-registry/NTUSER.DAT` | Usuario activo |
| `HKLM` | Local Machine — datos globales del sistema | Requiere `reg.write` en HKLM (elevado) |
| `HKCR` | Classes Root — tipos de archivo, COM | Solo lectura sin elevación |
| `HKU` | Users — todos los perfiles | Requiere elevación |
| `HKCC` | Current Config — hardware profile | Solo lectura |

---

### 4.4 `net.*` — Red y firewall

#### `net.connections`
```jsonc
// Riesgo: 🟢 read-only — conexiones activas (netstat)
{ "filter_pid": 1234 }  // opcional
// Retorno: lista de conexiones TCP/UDP con estado, local/remote addr, PID, proceso
```

#### `net.dns`
```jsonc
// Riesgo: 🟢 read-only — resolución DNS local (sin enviar a resolver externo)
{ "hostname": "store.winxos.eu" }
// Retorno: { "addresses": ["203.0.113.1"], "cached": true, "ttl_seconds": 300 }
```

#### `net.interfaces`
```jsonc
// Riesgo: 🟢 read-only — estado de interfaces de red
{}
// Retorno: lista de NICs con IP, MAC, estado (up/down), stats tx/rx
```

#### `net.firewall.list`
```jsonc
// Riesgo: 🟢 read-only — reglas nftables activas por proceso/puerto
{ "filter_process": "firefox-esr" }
```

#### `net.firewall.allow`
```jsonc
// Riesgo: 🟡 write  — añade regla de egress whitelist
{
  "process": "mi-app",
  "host": "api.mi-backend.com",
  "port": 443,
  "protocol": "tcp",
  "reason": "API propia de la app"  // texto que verá el usuario en el diálogo
}
// Muestra diálogo de confirmación al usuario antes de añadir la regla
```

#### `net.firewall.deny`
```jsonc
// Riesgo: 🟡 write  — bloquea explícitamente un host/proceso
{
  "process": "mi-app",
  "host": "tracker.ads.com"
}
```

---

### 4.5 `svc.*` — Servicios (SCM)

#### `svc.list`
```jsonc
// Riesgo: 🟢 read-only
{ "filter_status": "running" }  // running | stopped | all
// Retorno: lista con nombre, display, estado, PID, tipo (Win32 | kernel | share-proc)
```

#### `svc.status`
```jsonc
// Riesgo: 🟢 read-only
{ "name": "winx-speech" }
// Retorno: { "status": "running", "pid": 2345, "uptime_seconds": 3600 }
```

#### `svc.start` / `svc.stop` / `svc.restart`
```jsonc
// Riesgo: 🟡 write  (servicios críticos: confirmación)
{ "name": "winx-speech" }
// Retorno: { "success": true, "new_status": "running" }
```

---

### 4.6 `pkg.*` — Gestor de paquetes

#### `pkg.list`
```jsonc
// Riesgo: 🟢 read-only
{ "channel": "stable" }   // stable | beta | nightly | all
// Retorno: paquetes instalados con versión, arch, fecha instalación
```

#### `pkg.search`
```jsonc
// Riesgo: 🟢 read-only  (consulta índice local; no contacta red sin permiso)
{ "query": "navegador", "limit": 10 }
```

#### `pkg.install`
```jsonc
// Riesgo: 🔴 destructive (modifica sistema)  — siempre requiere confirmación
{
  "name": "firefox-esr",
  "version": "latest",    // o versión específica "115.0"
  "channel": "stable"
}
```

#### `pkg.remove`
```jsonc
// Riesgo: 🔴 destructive  — siempre requiere confirmación
{ "name": "firefox-esr" }
```

#### `pkg.update`
```jsonc
// Riesgo: 🟡 write  — actualiza todos los paquetes instalados
{ "dry_run": false }   // dry_run = true: lista lo que actualizaría sin hacer nada
```

---

### 4.7 `display.*` — Pantalla

#### `display.info`
```jsonc
// Riesgo: 🟢 read-only
{}
// Retorno: lista de monitores con resolución actual, disponibles, HDR, frecuencia, posición
```

#### `display.resolution`
```jsonc
// Riesgo: 🟡 write
{ "monitor": 0, "width": 2560, "height": 1440, "refresh_hz": 144 }
```

#### `display.brightness`
```jsonc
// Riesgo: 🟡 write
{ "monitor": 0, "value": 80 }   // 0–100
```

#### `display.screenshot`
```jsonc
// Riesgo: 🟢 read-only  (pero sensible; requiere autorización)
{
  "monitor": 0,          // omitir para capturar todos
  "format": "png",       // png | jpg | webp
  "include_cursor": false
}
// Retorno: { "image_base64": "...", "width": 2560, "height": 1440 }
```

---

### 4.8 `audio.*` — Audio

#### `audio.devices`
```jsonc
// Riesgo: 🟢 read-only
{}
// Retorno: dispositivos PipeWire (sinks y sources) con estado, volumen, mute
```

#### `audio.volume`
```jsonc
// Riesgo: 🟡 write
{ "device": "default", "value": 75 }   // 0–100
```

#### `audio.mute`
```jsonc
// Riesgo: 🟡 write
{ "device": "default", "muted": true }
```

---

### 4.9 `power.*` — Energía

#### `power.status`
```jsonc
// Riesgo: 🟢 read-only
{}
// Retorno: batería (si aplica), perfil de energía, uptime, temperatura CPU
```

#### `power.suspend`
```jsonc
// Riesgo: 🔴 destructive  — siempre confirmación
{ "mode": "suspend" }   // suspend | hibernate
```

#### `power.shutdown` / `power.reboot`
```jsonc
// Riesgo: 🔴 destructive  — siempre confirmación
{ "delay_seconds": 0, "message": "Apagando por actualización" }
```

---

### 4.10 `speech.*` — Voz local (requiere `winx-speech`)

#### `speech.tts`
```jsonc
// Riesgo: 🟢 sin modificaciones de estado persistentes
{
  "text": "Hola, soy JarWinX",
  "voice": "es_ES-davefx-medium",   // ver speech.list_voices
  "rate": 1.0,                      // velocidad (0.5–2.0)
  "device": "default"               // dispositivo de audio destino
}
// Retorno: { "duration_ms": 1200, "success": true }
```

#### `speech.stt`
```jsonc
// Riesgo: 🟢  (requiere permiso micrófono)
{
  "duration_seconds": 10,    // omitir para grabación continua hasta silencio
  "language": "es",          // código ISO 639-1
  "model": "base"            // tiny | base | small | medium
}
// Retorno: { "transcript": "Texto transcrito", "confidence": 0.97, "language": "es" }
```

#### `speech.list_voices`
```jsonc
// Riesgo: 🟢 read-only
{}
// Retorno: lista de voces Piper instaladas con locale, calidad (low/medium/high)
```

---

### 4.11 `shell.*` — Shell y ejecución

#### `shell.exec`
```jsonc
// Riesgo: 🔴 destructive  — ejecución arbitraria, siempre confirmación
// Solo comandos en la whitelist de shell_exec_allowlist de aki.conf
{
  "cmd": "winxos-pkg",
  "args": ["list", "--installed"],
  "timeout_seconds": 30,
  "capture_output": true
}
// Retorno: { "stdout": "...", "stderr": "...", "exit_code": 0 }
```

#### `shell.history`
```jsonc
// Riesgo: 🟢 read-only  — historial de comandos del usuario
{ "limit": 50, "filter": "winxos-pkg" }
```

---

## 5. Modelo de permisos

### 5.1 Matriz agente × tool

El sistema de permisos es una matriz **agente × tool** con default deny-all.

```
              process.list  fs.read_file  fs.write_file  pkg.install  power.shutdown
jarwinx-shell       ✅             ✅              ✅            ✅ *           ✅ *
mi-app            ✅             ✅              ✅ (paths)    ❌             ❌
aki-cli           ✅             ✅              ❌            ❌             ❌
script-backup     ❌             ✅ (~/Docs)     ✅ (~/Backup) ❌             ❌

* = requiere confirmación interactiva del usuario
```

### 5.2 Configuración de permisos

Los permisos se gestionan desde **WinX Settings → IA/MCP** (GUI) o editando directamente `/etc/winx/aki/perms.toml`:

```toml
# /etc/winx/aki/perms.toml
# Generado y gestionado por WinX Settings; editar con cuidado.

[[agent]]
id          = "jarwinx-shell"         # agentId declarado en initialize
description = "JarWinX IA del sistema"

  [agent.tools]
  allow = [
    "process.*",      # wildcard: todas las tools del grupo
    "fs.*",
    "reg.*",
    "net.*",
    "svc.*",
    "pkg.*",
    "display.*",
    "audio.*",
    "power.*",
    "speech.*",
    "shell.*",
  ]
  # Tools destructivas: requieren confirmación interactiva incluso con allow
  require_confirmation = ["pkg.install", "pkg.remove", "power.shutdown", "power.reboot", "process.kill", "shell.exec"]

  [agent.fs]
  read_paths  = ["/"]            # acceso de lectura a todo el FS
  write_paths = ["~/", "/tmp/"]  # escritura solo en home y tmp

  [agent.net]
  allowed_hosts = ["store.winxos.eu", "update.winxos.eu", "cdn.winxos.eu"]

---

[[agent]]
id          = "com.miempresa.mi-app"
description = "Mi aplicación de notas"

  [agent.tools]
  allow = ["fs.read_file", "fs.write_file", "fs.list_dir", "notifications.send", "reg.read", "reg.write"]

  [agent.fs]
  read_paths  = ["~/Documents", "~/Desktop"]
  write_paths = ["~/Documents/mi-app", "~/.config/mi-app"]

  [agent.reg]
  allowed_keys = ["HKCU\\Software\\MiApp"]   # solo puede leer/escribir su propia clave

---

[[agent]]
id          = "aki-cli"
description = "CLI de depuración (solo devs)"
enabled     = false   # deshabilitado por defecto
```

### 5.3 Elevación y confirmación

Cuando una tool está marcada como `require_confirmation`, AKI no la ejecuta directamente. En cambio:

1. Envía al agente un error `-32004 AKI_CONFIRMATION_REQUIRED` con el contexto de la acción.
2. El agente (normalmente JarWinX Shell) muestra un diálogo nativo al usuario.
3. El usuario aprueba o rechaza.
4. Si aprueba, el agente reenvía la llamada con el token de confirmación incluido:

```jsonc
// C → S: tool call con token de confirmación
{
  "jsonrpc": "2.0",
  "id": "req-100",
  "method": "tools/call",
  "params": {
    "name": "pkg.install",
    "arguments": { "name": "firefox-esr" },
    "_aki_confirmation_token": "tok_abc123_ttl30s"
  }
}
```

Los tokens de confirmación tienen TTL de 30 segundos y son de un solo uso.

---

## 6. Audit log — Trazabilidad inmutable

### 6.1 Formato de entrada

Cada invocación de tool genera una entrada en `/var/log/winx/aki-audit.log`:

```json
{
  "ts":        "2026-05-20T14:32:01.123456Z",
  "seq":       42,
  "agent":     "jarwinx-shell",
  "tool":      "fs.read_file",
  "args_hash": "blake2s:a3f1b2c4...",  // hash BLAKE2s de los argumentos (no el valor)
  "status":    "ok",                   // ok | denied | error | confirmed
  "result_code": 0,
  "duration_ms": 3,
  "prev_hash": "blake2s:00000000...",  // hash de la entrada anterior
  "this_hash": "blake2s:d4e5f6a7...",  // hash de esta entrada completa
  "node_sig":  "ed25519:sig..."        // firma del nodo (clave en /etc/winx/aki/node.key)
}
```

### 6.2 Verificar la integridad del log

```bash
# Herramienta de verificación incluida en winxos-pkg
aki-audit verify /var/log/winx/aki-audit.log

# Resultado:
# Verificando 1247 entradas...
# ✓ Hash chain íntegra (ninguna entrada modificada)
# ✓ Firma de nodo válida en todas las entradas
# ✓ Sin saltos de secuencia
# Primera entrada: 2026-05-01T08:00:12Z
# Última entrada:  2026-05-20T14:32:01Z
```

### 6.3 Consultar el log

```bash
# Ver las últimas 20 invocaciones
aki-audit tail --lines 20

# Filtrar por agente
aki-audit query --agent "jarwinx-shell" --since "2026-05-20" --tool "fs.*"

# Exportar a JSON para análisis
aki-audit export --format json --out /tmp/aki-export.json
```

### 6.4 Garantías de inmutabilidad

- El archivo tiene `chattr +a` (solo-append). Ni root puede truncar ni modificar entradas.
- Cada entrada referencia el hash de la anterior (chain). Borrar o modificar una entrada rompe todas las siguientes.
- La firma Ed25519 del nodo protege contra manipulación si el atacante obtiene permisos de escritura al archivo.
- Para limpiar el log legítimamente: `aki-audit rotate` archiva el log actual (firmando el archivo final) y crea uno nuevo.

---

## 7. JarWinX Shell — El agente IA de WinX

### 7.1 ¿Qué es JarWinX?

**JarWinX** es el nombre de la IA integrada en WinX: un asistente conversacional + agente de tareas que vive en Tier 3 y usa el AKI como su interfaz con el sistema. No es un chatbot: es un **agente capaz de ejecutar acciones reales en el sistema operativo**.

```
Usuario ──────────────────────────────────────────────────────
          "instala Firefox y ponlo como navegador default"
                              │
                              ▼
                       JarWinX Shell (jarwinx-shell)
                       fork de opencode (MIT)
                              │
                  ┌───────────┼───────────────┐
                  ▼           ▼               ▼
            winx-models   /run/winx/      jarwinx.sock
           (LLM local)    aki.sock        (speech)
                  │           │
           Llama 3 8B     AKI Broker
           Qwen 2.5 7B        │
                          pkg.install("firefox-esr")
                          reg.write(HKCU\...\default_browser)
                              │
                          ✓ Firefox instalado y configurado
```

### 7.2 Modelos LLM locales

JarWinX Shell usa **`winx-models`** (llama.cpp + shim API compatible con
Ollama en `http://127.0.0.1:11434`) para gestionar los modelos de lenguaje
locales:

| Modelo | Parámetros | VRAM recomendada | Uso |
| --- | --- | --- | --- |
| `llama3` (Llama 3 8B) | 8B | 6 GB | Conversación general, tasks del sistema |
| `qwen2.5:7b` (Qwen 2.5) | 7B | 6 GB | Generación de código, scripts |
| `llama3:70b` | 70B | 48 GB | Razonamiento avanzado (GPU potente) |
| `phi4` (Phi-4) | 14B | 10 GB | Alternativa ligera para código |
| `gemma3:4b` | 4B | 3 GB | Equipos con poca RAM/VRAM |

```bash
# Ver modelos disponibles en el equipo
aki-cli call ai.list_models

# Cargar un modelo en memoria
aki-cli call ai.load_model '{"model": "llama3"}'

# Consultar desde terminal (modo rápido)
jarwinx ask "¿Cuánto espacio libre tengo en disco?"

# Modo conversacional interactivo
jarwinx chat
```

### 7.3 Ciclo de razonamiento del agente (ReAct)

JarWinX Shell implementa el patrón **ReAct** (Reasoning + Acting): el LLM alterna entre razonar sobre qué hacer y llamar tools AKI:

```
Usuario: "Muéstrame los 5 procesos que más CPU usan"

JarWinX (razonamiento interno del LLM):
  → Necesito obtener la lista de procesos con uso de CPU
  → Usaré process.list

JarWinX → AKI: process.list {}
AKI → JarWinX: [{"pid":1234,"name":"firefox","cpu":45.2}, ...]

JarWinX (razonamiento):
  → Tengo la lista, la ordeno por CPU descendente y tomo los 5 primeros
  → Formateo para mostrar al usuario

JarWinX → Usuario:
  Los 5 procesos con mayor uso de CPU son:
  1. firefox-esr (PID 1234)  — 45.2% CPU
  2. winx-llama-server (PID 5678) — 22.1% CPU
  3. winxos-compositor (PID 90)—  8.5% CPU
  4. jarwinx-shell (PID 1011)  —  3.2% CPU
  5. bun (PID 1213)          —  2.8% CPU
```

El número de pasos de razonamiento está limitado por configuración (default: 10 tool-calls por turno) para evitar bucles infinitos.

### 7.4 Modos de JarWinX Shell

```bash
# Modo asistente (Q&A sobre el sistema)
jarwinx ask "¿Qué versión de WinX tengo instalada?"

# Modo agente de tareas (ejecuta acciones)
jarwinx do "actualiza todos los paquetes instalados"

# Modo pair-programming (con contexto de archivo)
jarwinx code --file src/App.tsx "refactoriza este componente para usar hooks"

# Modo pipeline (entrada desde stdin)
cat error.log | jarwinx explain "¿qué error es este y cómo lo arreglo?"

# Panel embebido en winx-terminal
# (Ctrl+Shift+A dentro de winx-terminal)
```

### 7.5 Contexto de JarWinX Shell

JarWinX Shell mantiene un **contexto de sesión** que incluye:
- Historial de la conversación actual.
- Estado del sistema (última snapshot de `process.list`, espacio en disco, etc.).
- Archivos abiertos o referenciados en la sesión.
- Modo de trabajo activo (asistente / agente / código).

El contexto se persiste entre reinicios de JarWinX Shell (opcional):

```toml
# ~/.config/winx/jarwinx-shell/config.toml
[session]
persist_context  = true       # guarda contexto entre sesiones
max_history_turns = 50        # turnos a mantener en memoria
context_window_kb = 128       # ventana de contexto del LLM (128K tokens)

[llm]
default_model  = "llama3"
fallback_model = "gemma3:4b"  # si llama3 no está disponible
temperature    = 0.7
max_tokens     = 4096

[tools]
# Herramientas habilitadas para el agente JarWinX (subset de lo que permite AKI)
enabled = ["process.*", "fs.*", "reg.*", "svc.*", "pkg.*", "display.*", "audio.*"]
```

---

## 8. Interacción con LLM — API `ai.*`

Las tools `ai.*` del AKI exponen la inferencia local directamente. Son las tools que permiten a cualquier app `.wxapp` o script usar IA sin depender de JarWinX Shell:

### 8.1 `ai.chat`

```jsonc
{
  "jsonrpc": "2.0",
  "id": "req-200",
  "method": "tools/call",
  "params": {
    "name": "ai.chat",
    "arguments": {
      "messages": [
        { "role": "system", "content": "Eres un asistente técnico de WinX." },
        { "role": "user", "content": "¿Cómo reinicio el servicio de audio?" }
      ],
      "model": "llama3",
      "temperature": 0.7,
      "max_tokens": 512,
      "stream": false   // true para streaming (ver §8.2)
    }
  }
}

// Respuesta:
{
  "result": {
    "content": [{
      "type": "text",
      "text": "Para reiniciar el servicio de audio en WinX ejecuta:\n\n```\njarwinx-shell do \"reinicia el servicio de audio\"\n```\n\nO directamente desde la terminal:\n```\nwinx-services restart Audiosrv\n```"
    }],
    "model": "llama3",
    "usage": {
      "prompt_tokens": 45,
      "completion_tokens": 68,
      "total_tokens": 113
    }
  }
}
```

### 8.2 `ai.chat` con streaming

Cuando `stream: true`, el AKI envía un stream de notificaciones MCP con cada chunk de texto:

```jsonc
// Primera notificación: inicio del stream
{ "jsonrpc": "2.0", "method": "notifications/message",
  "params": { "id": "req-200", "type": "stream_start" } }

// Notificaciones de tokens
{ "jsonrpc": "2.0", "method": "notifications/message",
  "params": { "id": "req-200", "type": "stream_chunk", "delta": "Para " } }
{ "jsonrpc": "2.0", "method": "notifications/message",
  "params": { "id": "req-200", "type": "stream_chunk", "delta": "reiniciar " } }
// ... más chunks ...

// Notificación de fin
{ "jsonrpc": "2.0", "method": "notifications/message",
  "params": { "id": "req-200", "type": "stream_end",
    "usage": { "prompt_tokens": 45, "completion_tokens": 68 } } }
```

### 8.3 `ai.list_models`

```jsonc
// Argumentos: {}
// Retorno:
{
  "models": [
    {
      "name": "llama3",
      "display": "Llama 3 8B",
      "size_gb": 4.7,
      "loaded": true,
      "vram_used_mb": 5800,
      "context_length": 131072,
      "capabilities": ["chat", "code", "tools"]
    },
    {
      "name": "qwen2.5:7b",
      "display": "Qwen 2.5 7B",
      "size_gb": 4.4,
      "loaded": false,
      "capabilities": ["chat", "code"]
    }
  ]
}
```

### 8.4 `ai.load_model` / `ai.unload_model`

```jsonc
// Cargar modelo en memoria (puede tardar segundos)
{ "name": "llama3" }

// Descargar modelo (libera VRAM)
{ "name": "llama3" }
```

### 8.5 Embeddings (v1.1)

```jsonc
// ai.embed — genera vector de embeddings para búsqueda semántica
{
  "text": "Cómo reiniciar el servicio de audio",
  "model": "bge-small-en"
}
// Retorno: { "embedding": [0.012, -0.453, ...], "dimensions": 384 }
```

---

## 9. Cliente TypeScript `@winxos/aki`

### 9.1 Instalación y setup

```bash
# En el monorepo de apps
bun add @winxos/aki    # o "workspace:*" si trabajas dentro de apps/
```

### 9.2 Uso básico

```ts
import { AKI } from "@winxos/aki";

const aki = new AKI({
  socket: "/run/winx/aki.sock",   // default; no necesario cambiarlo
  agentId: "com.miempresa.mi-app",
  timeout: 5000,                  // ms por llamada
});

await aki.connect();

// Llamada simple
const result = await aki.call("fs.read_file", { path: "~/Documents/nota.txt" });
console.log(result.content[0].text);

// Con manejo de errores
try {
  await aki.call("pkg.install", { name: "gimp" });
} catch (e) {
  if (e.code === "AKI_PERMISSION_DENIED") {
    console.error("La app no tiene permiso para instalar paquetes");
  } else if (e.code === "AKI_CONFIRMATION_REQUIRED") {
    // El usuario debe confirmar la acción destructiva
    const confirmed = await showConfirmDialog("¿Instalar GIMP?");
    if (confirmed) {
      await aki.call("pkg.install", { name: "gimp" },
        { confirmationToken: e.confirmationToken });
    }
  }
}

await aki.disconnect();
```

### 9.3 Hook React `useAKI`

```tsx
import { useAKI } from "@winxos/aki";
import { useEffect, useState } from "react";

function SystemInfo() {
  const aki = useAKI();  // gestiona connect/disconnect automáticamente
  const [processes, setProcesses] = useState([]);

  useEffect(() => {
    aki.call("process.list", {}).then((r) => setProcesses(r.processes));
  }, []);

  return (
    <ul>
      {processes.map(p => (
        <li key={p.pid}>{p.name} — {p.cpu_percent.toFixed(1)}% CPU</li>
      ))}
    </ul>
  );
}
```

### 9.4 Verificar disponibilidad de tools

```ts
const aki = useAKI();

// Verifica antes de llamar (evita errores en sistemas sin el servicio)
if (await aki.isToolAvailable("speech.tts")) {
  await aki.call("speech.tts", { text: "Operación completada" });
}

// Listar tools disponibles para el agente actual
const tools = await aki.listTools();
// [{ name: "fs.read_file", description: "...", inputSchema: {...} }, ...]
```

### 9.5 Streaming de IA desde TypeScript

```ts
import { useAKI } from "@winxos/aki";
import { useState } from "react";

function AIChat() {
  const aki = useAKI();
  const [response, setResponse] = useState("");

  const ask = async (question: string) => {
    setResponse("");

    const stream = aki.stream("ai.chat", {
      messages: [{ role: "user", content: question }],
      model: "llama3",
      stream: true,
    });

    for await (const chunk of stream) {
      setResponse((prev) => prev + chunk.delta);
    }
  };

  return <div>{response}</div>;
}
```

### 9.6 Suscripción a eventos del sistema

```ts
const aki = useAKI();

// Observar cambios en el filesystem
const unsubscribe = aki.subscribe("fs.watch", { path: "~/Documents" }, (event) => {
  console.log(`Cambio en ${event.path}: ${event.event}`);
});

// Observar notificaciones del sistema (battery, network, etc.)
aki.on("system.battery_low", (data) => {
  console.warn("Batería baja:", data.percent);
});

// Limpiar al desmontar el componente
useEffect(() => () => unsubscribe(), []);
```

---

## 10. `aki-cli` — Interfaz de línea de comandos

Herramienta de depuración incluida en el entorno de desarrollo. Solo disponible cuando el agente `aki-cli` está habilitado en `perms.toml`.

```bash
# Habilitar aki-cli (solo desarrollo)
winxos-settings set aki.agents.aki-cli.enabled true

# Listar todas las tools disponibles
aki-cli list-tools

# Invocar una tool directamente
aki-cli call process.list
aki-cli call fs.read_file '{"path": "~/Documents/nota.txt"}'
aki-cli call ai.chat '{"messages":[{"role":"user","content":"hola"}],"model":"llama3"}'

# Monitorizar el audit log en tiempo real
aki-cli audit tail

# Verificar estado del módulo
aki-cli status
# AKI module: loaded
# Socket: /run/winx/aki.sock (active, 3 connected agents)
# Agents connected: jarwinx-shell, mi-app, aki-cli
# Tools dispatched today: 1247
# Errors today: 3 (2x PERMISSION_DENIED, 1x CONFIRMATION_REQUIRED)

# Sesión interactiva REPL
aki-cli repl
# aki> process.list { filter: "jarwinx" }
# aki> fs.search { query: "presupuesto", path: "~/Documents" }
# aki> ai.chat { messages: [...], model: "llama3" }
```

---

## 11. Crear tools MCP personalizadas

Las apps `.wxapp` pueden **registrar sus propias tools MCP** en el AKI. Esto permite que otros agentes (JarWinX Shell, scripts, otras apps) invoquen funcionalidades de tu app.

### 11.1 Registrar una tool desde TypeScript

```ts
// En main.tsx o un módulo de inicialización
import { registerTool } from "@winxos/aki";

registerTool({
  name: "mi-app.get_recent_notes",
  description: "Obtiene las notas recientes de Mi App. Útil para que JarWinX Shell proporcione contexto al LLM.",
  inputSchema: {
    type: "object" as const,
    properties: {
      limit: {
        type: "number",
        description: "Número máximo de notas a devolver",
        default: 10,
      },
      since: {
        type: "string",
        description: "ISO 8601 fecha desde la que filtrar",
      },
    },
    required: [],
  },
  // El handler se ejecuta en el proceso de tu app (no en el kernel)
  handler: async ({ limit = 10, since }) => {
    const notes = await getNotesfromLocalDB(limit, since);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(notes),
        },
      ],
    };
  },
});
```

### 11.2 Declarar la tool en el manifiesto

```toml
# manifest.winx.toml — tools que expone esta app al sistema
[provides.mcp_tools]
"mi-app.get_recent_notes" = {
  description = "Notas recientes de Mi App (para contexto en JarWinX Shell)",
  safe         = true    # true = no requiere confirmación para ser invocada
}
```

### 11.3 Cómo funciona el dispatch de tools custom

Cuando un agente llama `mi-app.get_recent_notes` a través del AKI:

```
Agente → AKI (aki.sock)
         AKI: ¿tool "mi-app.get_recent_notes" registrada?
         AKI: ¿agente tiene permiso? (perms.toml)
         AKI: envía la llamada vía IPC al proceso de mi-app
mi-app:  ejecuta el handler → devuelve resultado
AKI:     retransmite el resultado al agente
```

La app debe estar **ejecutándose** para que su tool sea invocable. AKI no lanza la app automáticamente (en v1.0); esta funcionalidad se añade en v1.1 (`auto_start` en el manifiesto).

---

## 12. AKI en JarWinX Server (modo web)

Cuando una app `.wxapp` se ejecuta en modo web (servida por `jarwinx-serverd`), el acceso al AKI se realiza a través del **AKI Bridge** de JarWinX Server, no del socket UNIX directamente:

```
App web (navegador)
    │  window.postMessage  (protocolo @winxos/web-bridge)
    ▼
JarWinX Web Shell (iframe parent)
    │  WebSocket WSS /api/aki
    ▼
jarwinx-serverd (Rust/Axum)
    │  Validación: ¿tool en [aki.whitelist]?
    │  Validación: ¿path en [aki.path_allowlist]?
    ▼
/run/winx/aki.sock  (conexión local al equipo WinX)
    ▼
AKI Module
```

**Las restricciones en modo web son adicionales** a las del propio AKI:

1. Solo tools en `[aki.whitelist]` de `jarwinx-server.toml` son invocables remotamente.
2. Las rutas de FS están restringidas al `[aki.path_allowlist]`.
3. Ninguna tool destructiva está disponible remotamente por defecto.
4. Cada llamada queda en `/var/log/winx/jarwinx-server-aki.log` (además del audit log del AKI).

Desde el punto de vista del código de la app, el API es idéntico (`@winxos/aki`) — `@winxos/web-bridge` gestiona el transporte de forma transparente.

---

## 13. JarWinX Meet — integración AKI para transcripción y contexto

JarWinX Meet (Tier 3, v1.2) es un caso de uso avanzado del AKI que ilustra cómo varios servicios colaboran:

```
Audio de reunión (PipeWire loopback)
         │
         ▼
winx-speech (whisper.cpp)  ← stt via aki.sock
         │
         ▼  transcript
jarwinx-meetd
         │  aki.call("fs.search", { query: transcript })  ← RAG en documentos locales
         │  aki.call("ai.chat", { context: docs + transcript })  ← LLM local
         │
         ▼
jarwinx-meet UI (.wxapp)  ← muestra sugerencias al usuario en overlay flotante
```

Las tools MCP que expone `jarwinx-meet`:

| Tool | Descripción |
| --- | --- |
| `meet.transcript_get` | Transcripción de la sesión actual |
| `meet.session_summarize` | Resumen IA de la reunión |
| `meet.mode_set` | Cambiar modo de asistencia (técnico, ejecutivo, ...) |

---

## 14. JarWinX Mesh — federación de agentes MCP entre equipos

`jarwinx-mesh` (Tier 3, v1.3) permite que el AKI de un equipo WinX sea accesible por agentes en otro equipo, sin exponer el socket UNIX a la red:

```
Equipo A (tu laptop)              Equipo B (tu workstation)
─────────────────                 ────────────────────────
jarwinx-shell                       jarwinx-meshd
    │                                   │
    │ aki.call("process.list")          │ wxmesh/1 (mTLS+Noise)
    ▼                                   ▼
jarwinx-meshd ───────── LAN ──────► jarwinx-meshd
    │                                   │
    │                             /run/winx/aki.sock
    │                                   │
    ▼                             AKI (Equipo B)
resultado ◄─────────────────────────────┘
```

Solo tools en la capability whitelist del peer se pueden federar. Todo queda en los audit logs de **ambos** equipos.

---

## 15. Seguridad — resumen de la superficie AKI

| Vector de ataque | Mitigación |
| --- | --- |
| Acceso al socket desde proceso no autorizado | Socket modo `0660 root:winx`; solo usuarios del grupo `winx` pueden conectar |
| Escalada de privilegios via tools | Modelo permisos deny-all; tools destructivas requieren confirmación |
| Exfiltración de datos via tool `fs.read` | Path allowlist por agente; rutas de sistema bloqueadas |
| Inyección de comandos via `shell.exec` | Allowlist de comandos; timeout y cgroup limits |
| Denegación de servicio (rate exhaustion) | Rate limiting por agente (configurable en perms.toml) |
| Acceso remoto no autorizado | UNIX socket únicamente; sin TCP/UDP posible en el módulo |
| Manipulación del audit log | `chattr +a` + hash-chain + firma Ed25519 |
| Modelo LLM con "jailbreak" para ejecutar tools maliciosas | Cada tool invocada por el LLM pasa por el motor de permisos AKI igualmente |
| Sniffing del socket | UNIX socket; no viaja por red; cifrado en reposo (LUKS) |

---

## 16. Referencia rápida — comandos y rutas

```bash
# ─── Estado del módulo AKI ──────────────────────────────────────────────────
lsmod | grep aki                         # verificar que está cargado
ls -la /run/winx/aki.sock               # verificar socket activo
aki-cli status                          # estado completo

# ─── Gestión de módulo ──────────────────────────────────────────────────────
modprobe aki                            # cargar módulo
rmmod aki                               # descargar módulo (seguro, cierra conexiones)

# ─── Permisos ───────────────────────────────────────────────────────────────
cat /etc/winx/aki/perms.toml            # ver configuración actual
winxos-settings set aki.agents.mi-app.tools.allow '["fs.*"]'  # via CLI

# ─── Audit log ──────────────────────────────────────────────────────────────
tail -f /var/log/winx/aki-audit.log     # seguir el log en tiempo real
aki-audit verify                        # verificar integridad de la chain
aki-audit query --agent jarwinx-shell --since 1h  # últimas 1h de jarwinx-shell

# ─── JarWinX Shell ────────────────────────────────────────────────────────────
jarwinx ask "cuánta RAM libre tengo"      # pregunta rápida
jarwinx do "reinicia el servicio de audio" # tarea
jarwinx chat                              # sesión interactiva
jarwinx code --file App.tsx "añade dark mode"  # pair-programming

# ─── Modelos LLM ────────────────────────────────────────────────────────────
aki-cli call ai.list_models             # modelos disponibles
winx-models pull qwen2.5:1.5b           # descargar nuevo modelo (verifica sha256)
aki-cli call ai.load_model '{"model":"qwen2.5:1.5b"}'  # cargar en memoria

# ─── Debug tools ────────────────────────────────────────────────────────────
aki-cli list-tools                      # todas las tools disponibles
aki-cli call fs.list_dir '{"path":"~/Documents"}'  # prueba rápida
aki-cli repl                            # sesión interactiva de herramientas
```

**Rutas del sistema:**

| Ruta | Contenido |
| --- | --- |
| `/run/winx/aki.sock` | UNIX socket del AKI (0660 root:winx) |
| `/run/winx/jarwinx.sock` | Socket de JarWinX Shell (STT/wake word) |
| `/etc/winx/aki/perms.toml` | Configuración de permisos por agente |
| `/etc/winx/aki/node.key` | Clave Ed25519 del nodo (para firmar audit log) |
| `/var/log/winx/aki-audit.log` | Audit log inmutable (chattr +a) |
| `/var/log/winx/jarwinx-server-aki.log` | Audit log de llamadas AKI via JarWinX Server |
| `~/.config/winx/jarwinx-shell/config.toml` | Config de JarWinX Shell por usuario |
| `~/.local/share/winx/jarwinx-shell/` | Estado persistente de JarWinX Shell |

---

## 17. Hoja de ruta AKI — v1.x

| Versión | Feature | Descripción |
| --- | --- | --- |
| v1.0 | 40 tools core | Catálogo base congelado RF3 (ADR-0008) |
| v1.2 | **43 tools** | +clipboard.* (0017), +process.write/resize (0060), +jarwinx.aiml_match (0057). **Vigente.** 43/43 reales / 0 ENOSYS (`reg.*` y `speech.*` ahora reales) |
| v1.1 | `ai.embed` + RAG nativo | Embeddings locales, búsqueda semántica sobre docs del usuario |
| v1.1 | MCP Resources | Exposición de datos del sistema como Resources MCP (no solo Tools) |
| v1.1 | MCP Prompts | Plantillas de prompt del sistema (ej. "analiza este log") |
| v1.1 | `shell.exec` sandbox | Cgroup + seccomp jail para ejecución de comandos permitidos |
| v1.1 | `@winxos/storage` SDK | Abstracción unificada sobre Registry + SQLite + FS |
| v1.2 | `ai.vision` | Análisis de imagen local (LLaVA, Qwen-VL) |
| v1.2 | `ai.code_complete` | Completado de código inline vía LSP (modelo Qwen 2.5 Coder) |
| v1.2 | JarWinX Meet tools | `meet.*` tools disponibles para todas las apps |
| v1.3 | `jarwinx-mesh` | Federación inter-equipo de tools MCP (ADR-0016 pendiente) |
| v1.3 | `@winxos/web-bridge` | Bridge dual nativo/web completo para todos los `@winxos/*` |
| v1.4 | AKI tool marketplace | Distribución de tool-packs custom via WinX Store |

---

**Última actualización**: 18 de junio de 2026
**Versión**: 1.0-draft
**Tier afectado**: Tier 0 (módulo kernel AKI) · Tier 3 (JarWinX Shell, servicios IA)
**ADRs relacionados**: [ADR-0010](../../decisions/ADR-0010-aki-mcp-broker-tier0.md) · [ADR-0007](../../decisions/ADR-0007-rebranding-winxos-jarwinx.md) · [ADR-0003](../../decisions/ADR-0003-privacy-by-design.md)
