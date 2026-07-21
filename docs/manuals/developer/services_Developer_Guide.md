# Guía del Desarrollador de Servicios WinX

> **Audiencia**: desarrolladores de sistemas que quieren construir servicios/daemons para WinX (Tier 1 o Tier 3) o extender la superficie MCP del AKI con herramientas propias.
>
> **Versión objetivo**: WinX v1.0.
>
> **Lenguaje**: Rust (edition 2021, MSRV 1.79). Los servicios críticos de Tier 0/1 pueden ser C/C++.

---

## 1. Tipos de servicio en WinX

| Tipo | Tier | Ejemplo | Registro |
| --- | --- | --- | --- |
| Servicio del sistema (SCM) | 1 | `lsass.exe`, `csrss.exe` | SCM (`services.exe`) |
| Daemon Tier 3 opcional | 3 | `jarwinx-shelld`, `winx-speechd` | SCM + unidad systemd |
| Tool MCP custom | 1–3 | Extension de AKI | `aki_register_tool()` |
| Addon de servidor | 4 | Backend de una `.wxapp` | Instalado via `.wxpkg` |

---

## 2. Estructura de un servicio Rust

```
my-service/
├── Cargo.toml
├── src/
│   ├── main.rs          # Punto de entrada, SCM handshake
│   ├── service.rs       # Lógica principal del servicio
│   └── mcp_tools.rs     # Tools MCP custom (opcional)
├── manifest.toml        # Manifiesto de servicio para SCM
└── tests/
    └── integration.rs   # Tests de integración
```

### Cargo.toml mínimo

```toml
[package]
name        = "my-service"
version     = "0.1.0"
edition     = "2021"
rust-version = "1.79"

[[bin]]
name = "my-serviced"
path = "src/main.rs"

[dependencies]
winx-service = { path = "../../subsystems/services/sdk" }
tokio        = { version = "1", features = ["rt-multi-thread", "macros"] }
tracing      = "0.1"
```

---

## 3. SCM — Service Control Manager

### 3.1 Manifest de servicio

```toml
# manifest.toml
[service]
name        = "my-service"
display_name = "My Custom Service"
description  = "Descripción del servicio"
binary      = "bin/my-serviced"
start_type  = "auto"          # auto | manual | disabled
tier        = 3               # 1 o 3 (Tier 0 y 2 usan mecanismos propios)
user        = "SYSTEM"        # SYSTEM | LocalService | user-name

[service.recovery]
first_failure  = "restart"
second_failure = "restart"
delay_ms       = 5000

[service.dependencies]
requires = ["winxos-init", "aki"]  # Servicios que deben estar activos primero
```

### 3.2 Integración SCM en Rust

```rust
// src/main.rs
use winx_service::{ServiceHandler, ServiceStatus, run_service};

struct MyService;

impl ServiceHandler for MyService {
    fn start(&self) -> Result<(), Box<dyn std::error::Error>> {
        // Inicializar, abrir sockets, arrancar hilos
        Ok(())
    }

    fn stop(&self) {
        // Limpiar recursos
    }

    fn pause(&self) { /* opcional */ }
    fn resume(&self) { /* opcional */ }
}

fn main() {
    // run_service gestiona el handshake con services.exe (SCM)
    run_service("my-service", MyService).expect("Service failed");
}
```

---

## 4. Registrar tools MCP en AKI

Los servicios pueden exponer **herramientas MCP** que los agentes IA (JarWinX Shell) invocan via el socket AKI.

### 4.1 Definir una tool MCP

```rust
// src/mcp_tools.rs
use winx_service::aki::{AkiTool, AkiToolSchema, ToolResult, Permission};
use serde_json::Value;

pub struct MyReadTool;

impl AkiTool for MyReadTool {
    // Nombre tal como lo ve el agente IA: "my.read"
    fn name(&self) -> &str { "my.read" }

    fn schema(&self) -> AkiToolSchema {
        AkiToolSchema {
            description: "Lee datos de mi-servicio",
            parameters: serde_json::json!({
                "type": "object",
                "properties": {
                    "key": { "type": "string", "description": "Clave a leer" }
                },
                "required": ["key"]
            }),
            required_permission: Permission::Read,
        }
    }

    async fn call(&self, params: Value) -> ToolResult {
        let key = params["key"].as_str().unwrap_or_default();
        // Lógica real aquí
        Ok(serde_json::json!({ "value": "resultado" }))
    }
}
```

### 4.2 Registrar en el servicio

```rust
// src/service.rs
use winx_service::aki::AkiRegistry;
use crate::mcp_tools::MyReadTool;

pub fn start(registry: &mut AkiRegistry) {
    registry.register(Box::new(MyReadTool));
    // ... más tools
}
```

### 4.3 Permisos en `perms.toml`

```toml
# Otorgar permiso a JarWinX Shell (agente interactivo)
[agents.jarwinx-shell]
my.read = "allow"
my.write = "deny"   # El agente no puede escribir sin elevación

# Agente externo necesita aprobación del usuario
[agents.external]
my.read = "prompt"
```

---

## 5. Sockets y comunicación

### 5.1 UNIX socket propio del servicio

```rust
use tokio::net::UnixListener;

let listener = UnixListener::bind("/run/winx/my-service.sock")?;
```

El socket debe estar en `/run/winx/` con permisos 0660 y propietario `SYSTEM:winx`.

### 5.2 Comunicar con AKI

```rust
use winx_service::aki::AkiClient;

let aki = AkiClient::connect("/run/winx/aki.sock").await?;
// Llamar una tool AKI desde el servicio:
let result = aki.call("svc.query", serde_json::json!({ "name": "my-dep" })).await?;
```

### 5.3 InterWinX bus (mensajes a apps)

```rust
use winx_service::iwx::{IwxBus, Message};

let bus = IwxBus::connect().await?;
bus.publish("my-service.event", serde_json::json!({ "status": "ready" })).await?;
```

---

## 6. Build multi-arquitectura

```bash
# x86-64
cargo build --release --target x86_64-unknown-linux-gnu

# aarch64 (cross desde WSL2)
cargo build --release --target aarch64-unknown-linux-gnu

# Dentro del Makefile del repo
make service SERVICE=my-service ARCH=x86_64
make service SERVICE=my-service ARCH=aarch64
```

El servicio compilado va a `out/services/my-serviced-{arch}`.

---

## 7. Tests

```rust
// tests/integration.rs
use winx_service::test::{ServiceTestHarness, MockAki};

#[tokio::test]
async fn test_my_read_tool() {
    let mut harness = ServiceTestHarness::new();
    let mock_aki = MockAki::new();
    
    harness.start_with_mock_aki(mock_aki).await;
    
    let result = harness.call_tool("my.read", 
        serde_json::json!({ "key": "test" })).await;
    
    assert!(result.is_ok());
}
```

Ejecutar tests:

```bash
cargo test --target x86_64-unknown-linux-gnu
cargo test --target aarch64-unknown-linux-gnu  # Ambas arch obligatorio en CI
```

---

## 8. Packaging como `.wxpkg`

```toml
# pkg/manifest.toml
[package]
name    = "my-service"
version = "0.1.0"
arch    = ["x86_64", "aarch64"]
tier_min = 1

[install]
post_install = "scripts/register.sh"

[files]
"bin/my-serviced-x86_64" = "/usr/bin/my-serviced"   # x86_64
"bin/my-serviced-aarch64" = "/usr/bin/my-serviced"  # aarch64
"manifest.toml"           = "/etc/winx/services/my-service.toml"
```

```bash
winxos-pkg pack --manifest pkg/manifest.toml --output my-service-0.1.0.wxpkg
minisign -Sm my-service-0.1.0.wxpkg -s ~/.minisign/my_key.sec
```

---

## 9. Reglas de seguridad para servicios

- **Tier 1**: corren como `SYSTEM`. Superficie mínima obligatoria.
- **Tier 3**: preferir `LocalService` o usuario dedicado (sin privilegios root).
- **Llamadas de red**: solo hosts en la whitelist del firewall. Nuevas conexiones requieren PR review explícito (ADR-0003).
- **`unsafe` Rust**: obligatorio bloque `// SAFETY:` con invariantes documentadas.
- **UNIX sockets AKI**: nunca exponer el socket AKI al exterior de la máquina.

---

## 10. Referencia rápida

| Crate / API | Propósito |
| --- | --- |
| `winx-service` | Integración SCM, run_service, ServiceHandler |
| `winx-service::aki` | AkiTool, AkiClient, AkiRegistry, permisos |
| `winx-service::iwx` | Bus InterWinX (pub/sub) |
| `winx-service::test` | Harness de tests con mocks |
| `tracing` | Logging estándar (integrado con AKI audit) |
| `tokio` | Runtime async (rt-multi-thread) |
