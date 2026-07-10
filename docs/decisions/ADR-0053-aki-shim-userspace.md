# ADR-0053: `aki-shim` — Reimplementación userspace del AKI en Rust con contrato MCP idéntico

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: transversal (winx-runtime)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-07
- **Documentos relacionados**: [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0017](ADR-0017-aki-clipboard-tools.md), [ADR-0051](ADR-0051-winx-runtime-multiplatform.md), [ADR-0053](ADR-0053-aki-shim-userspace.md)

---

## Contexto

El AKI (AI Kernel Interface) de WinXOS es un **módulo kernel en Rust** (ADR-0010, reubicado a userspace por ADR-0071) que expone 43 tools MCP (v1.2) sobre el socket `/run/winx/aki.sock`. Es la capa mediante la cual las apps `.wxapp` acceden a recursos del sistema: sistema de archivos, procesos, registro, red, audio, display, notificaciones, etc.

En el contexto de `winx-runtime` ejecutándose en un OS host (Windows, Linux o macOS), el módulo kernel AKI **no existe ni puede existir**: es código Rust `no_std` que requiere el kernel WinXOS para cargarse.

El `aki-shim` es la respuesta a esta restricción: una reimplementación **userspace** del broker MCP de AKI que:
1. Expone exactamente las mismas 43 tools MCP (v1.2) con los mismos nombres, argumentos y tipos de retorno.
2. Las implementa delegando en las APIs nativas del OS host (libc/WinAPI/macOS frameworks) en lugar de en syscalls WinX-NT.
3. Aplica el mismo modelo de permisos deny-all del AKI kernel, pero en userspace.
4. Es opaco a las apps: el código TypeScript que usa `@winxos/aki` no necesita ningún cambio.

**Restricciones:**
- El contrato MCP (nombres de tools, argumentos, tipos de retorno) es **idéntico** al del AKI kernel. Cualquier divergencia es un bug del shim.
- El modelo de permisos es **más permisivo** estructuralmente (userspace no tiene Ring-0); esta diferencia es documentada, no ocultada.
- Las tools que no tienen equivalente en todos los OS host se implementan con fallback documentado o se marcan como `unavailable` en runtime.

---

## Decisión

### 1. `aki-shim` como crate Rust en el workspace de `winx-runtime`

```
crates/
  aki-shim/
    src/
      lib.rs          # punto de entrada, dispatch MCP
      transport.rs    # UNIX socket (Linux/macOS) + Named Pipe (Windows)
      permissions.rs  # modelo deny-all + persistence en permissions.toml
      audit.rs        # log append-only local (no hash-chain, a diferencia del AKI kernel)
      tools/
        fs.rs         # 12 tools: read_file, write_file, list_dir, stat, delete,
                      #           mkdir, move, copy, watch, get_temp, get_home, get_downloads
        process.rs    # 7 tools: start, stop, list, get_env, set_env, get_pid, get_resource_usage
        registry.rs   # 5 tools: get, set, delete, list_keys, export (→ registry-emu SQLite)
        network.rs    # 4 tools: http_request, dns_lookup, get_interfaces, ping
        services.rs   # 3 tools: list, start, stop (emulado por OS)
        display.rs    # 3 tools: get_info, set_brightness, take_screenshot
        audio.rs      # 2 tools: get_devices, set_volume
        power.rs      # 2 tools: get_status, set_sleep_timeout
        shell.rs      # 2 tools: run (allowlist), get_path
        clipboard.rs  # 2 tools: read, write (ADR-0017)
      platform/
        linux.rs      # impl específica Linux para tools que lo requieren
        macos.rs      # impl específica macOS
        windows.rs    # impl específica Windows
```

### 2. Transporte: mismo protocolo MCP, diferente socket

| OS host | Transporte | Path |
|---------|------------|------|
| Linux, macOS | UNIX socket | `$XDG_RUNTIME_DIR/winx-runtime/<app-id>/aki.sock` |
| Windows | Named Pipe | `\\.\pipe\winx-runtime-<app-id>-aki` |

El cliente TypeScript `@winxos/aki` detecta el OS y usa el transporte correcto. Esta lógica ya existe en el `@winxos/web-bridge` para el modo JarWinX Server — se reutiliza el mismo patrón.

El protocolo sobre el socket es **JSON-RPC 2.0**, idéntico al del AKI kernel. No hay diferencias de protocolo.

### 3. Modelo de permisos userspace

El `aki-shim` implementa el mismo flujo deny-all que el AKI kernel, con una diferencia estructural documentada:

```
App solicita tool MCP → aki-shim.permissions.check()
  → SI tiene permiso concedido: ejecutar
  → SI no tiene permiso:
      → SI el permiso está en manifest.winx.toml:
          → Mostrar diálogo de consentimiento (permissions-ui)
          → SI usuario acepta: persistir en permissions.toml, ejecutar
          → SI usuario deniega: retornar error MCP -32603
      → SI el permiso NO está en manifest.winx.toml:
          → Retornar error MCP -32600 (permiso no declarado — igual que AKI kernel)
```

**Diferencias documentadas vs. AKI kernel:**
- El log de auditoría local es append-only en texto plano (`~/.local/share/winx-runtime/audit.log`), **no** con hash-chain BLAKE2s del AKI kernel. La cadena hash requiere Ring-0; en userspace es falsificable por el usuario del OS. Esta diferencia es aceptable: `winx-runtime` es un entorno de desarrollo/demo, no producción.
- `chattr +a` (immutable append) no es aplicable en Windows. El log es best-effort en Windows.
- Las tools de `services.*` emulan el gestor de servicios del OS host (systemd, launchd, SCM) con semántica aproximada — no equivalencia exacta.

### 4. Implementación de las 43 tools MCP (v1.2) — estrategia por categoría

#### Filesystem (12 tools) — implementación nativa completa
Usando el crate `tokio::fs` + `notify` (para `fs.watch`). Implementación idéntica en los 3 OS; el sandbox de path se implementa con un `jail_path` que comprueba que el path resuelto esté dentro del directorio declarado en el permiso.

```rust
// Ejemplo: fs.read_file con path jail
pub async fn read_file(args: FsReadArgs, jail: &PathBuf) -> Result<String> {
    let resolved = jail.join(&args.path).canonicalize()?;
    if !resolved.starts_with(jail) {
        return Err(AkiError::PathEscape); // path traversal bloqueado
    }
    Ok(tokio::fs::read_to_string(resolved).await?)
}
```

#### Process (7 tools) — nativo con restricciones
`process.start` y `process.stop` usan `std::process::Command`. `process.list` usa `sysinfo` (MIT, multiplataforma). `process.stop` con PID 1 está bloqueado hardcoded.

#### Registry (5 tools) — delegado a `registry-emu` (ADR-0054)
Las tools de registry delegan completamente en el crate `registry-emu` (SQLite). Misma API, almacenamiento local.

#### Network (4 tools) — con allowlist obligatoria
`network.http_request` usa `reqwest` (MIT). Solo permite dominios declarados en `[entitlements.network_allowlist]` del manifest. Sin allowlist declarada: deniega toda red. `network.ping` usa ICMP con socket raw (requiere permiso en Linux; alternativa: `ping` subprocess en allowlist).

#### Services (3 tools) — emulado por plataforma
```rust
#[cfg(target_os = "linux")]
fn list_services() -> Vec<Service> { systemd_dbus::list_units() }
#[cfg(target_os = "macos")]
fn list_services() -> Vec<Service> { launchctl::list() }
#[cfg(target_os = "windows")]
fn list_services() -> Vec<Service> { windows_service::list_all() }
```

#### Display (3 tools)
`display.get_info`: `wry`/`winit` exponen información de monitores. `display.take_screenshot`: captura del WebView (no del escritorio completo — diferencia documentada). `display.set_brightness`: solo en portátiles con soporte; retorna `unavailable` si no aplica.

#### Audio (2 tools)
Usando `cpal` (Apache 2.0) para enumerar dispositivos y `rodio` para volumen. Multiplataforma.

#### Power (2 tools)
`power.get_status`: `battery` crate (MIT). `power.set_sleep_timeout`: API nativa por plataforma.

#### Shell (2 tools)
`shell.run`: ejecuta un comando de la allowlist declarada en el manifest. Si el comando no está en la allowlist, error -32600. `shell.get_path`: retorna `$PATH`.

#### Clipboard (2 tools, ADR-0017)
`clipboard.read` / `clipboard.write`: usando `arboard` (MIT + Apache 2.0, multiplataforma). Requiere entitlement `clipboard.read` / `clipboard.write` en manifest.

### 5. Tools marcadas `unavailable` en host

Algunas tools del AKI kernel no tienen equivalente en el OS host. Retornan un error estructurado `{ "error": "unavailable_in_runtime", "reason": "..." }`:

| Tool AKI | Comportamiento en aki-shim |
|----------|--------------------------|
| `process.stop` con PID 1 | Bloqueado hardcoded |
| `display.set_brightness` (sin HW) | `unavailable` si el OS no lo soporta |
| `power.set_sleep_timeout` (Windows < 10) | `unavailable` |
| Cualquier tool sin permiso declarado | Error -32600 (igual que AKI kernel) |

### 6. Compatibilidad de tipos con `@winxos/aki`

Los tipos TypeScript de `@winxos/aki` (`tools.d.ts`) se usan **sin cambios**. El shim produce exactamente los mismos tipos de respuesta. El modo `winx-runtime run --strict` verifica en tiempo de ejecución que ningún campo difiere del schema oficial.

---

## Alternativas consideradas

### Alternativa A — Wrapper sobre el AKI kernel real vía SSH a WinXOS
- Pros: compatibilidad 100%.
- Contras: requiere WinXOS accesible por red; no funciona offline; latencia inaceptable para UI interactiva.
- **Descartada**: elimina el propósito de winx-runtime.

### Alternativa B — WASM sandbox con APIs polyfill
- Pros: sandboxing fuerte.
- Contras: las apps `.wxapp` no están compiladas a WASM; requeriría modificar el formato.
- **Descartada**: rompe el contrato de formato `.wxapp`.

### Alternativa C — Usar el AKI de WinXOS como paquete npm (JavaScript puro)
- Pros: sin código Rust adicional.
- Contras: el AKI kernel tiene partes que requieren syscalls NT/Linux privilegiadas — imposible en JS userspace.
- **Descartada**: inviable técnicamente.

---

## Consecuencias

### Positivas
- El código TypeScript de apps `.wxapp` funciona sin cambios en winx-runtime y en WinXOS.
- El modelo de permisos deny-all protege al usuario del OS host de apps maliciosas.
- La implementación en Rust permite usar las mismas primitivas de seguridad del AKI kernel (path jail, allowlist) sin Ring-0.

### Negativas / riesgos
- **Riesgo de divergencia de comportamiento**: una tool puede comportarse de forma ligeramente distinta en el host vs. WinXOS (ej: `services.list` devuelve servicios systemd en Linux host vs. servicios WinXOS en nativo). Mitigado con tests de compatibilidad + documentación `compat-matrix.md`.
- **Log de auditoría no inmutable en Windows**: aceptado; documentado.
- **Superficie de ataque userspace**: el shim corre con los privilegios del usuario del OS host. Una app con permiso `shell.run` puede ejecutar comandos como el usuario. La allowlist en el manifest es la mitigación principal.

### Acciones derivadas

- [ ] Crear crate `aki-shim` en workspace con las 15 tools de Fase 1
- [ ] Definir schema JSON-RPC 2.0 compartido entre AKI kernel y aki-shim (en `@winxos/aki`)
- [ ] Implementar `permissions.rs` con diálogo de consentimiento (Fase 1)
- [ ] Tests de compatibilidad para las 15 tools de Fase 1 contra WinXOS real
- [ ] Completar las 43 tools en Fase 2
- [ ] Publicar `compat-matrix.md` con diferencias documentadas

---

## Verificación

- Tests unitarios de cada tool en los 3 OS (CI).
- Test de path jail: `../../etc/passwd` → error `PathEscape`.
- Test de permisos: tool sin entitlement → error -32600.
- Test de compatibilidad: mismo request a aki-shim y a AKI WinXOS produce mismo response (Fase 2+).
- `winx-runtime run --strict hello.wxapp` en CI sin errores.

---

## Referencias

- [ADR-0010: AKI / MCP Broker Tier 0](ADR-0010-aki-mcp-broker-tier0.md)
- [ADR-0017: tools MCP clipboard](ADR-0017-aki-clipboard-tools.md)
- [ADR-0051: winx-runtime componente](ADR-0051-winx-runtime-multiplatform.md)
- [`sysinfo` crate](https://github.com/GuillaumeGomez/sysinfo) (MIT)
- [`arboard` crate](https://github.com/1Password/arboard) (MIT/Apache-2.0)
- [`notify` crate](https://github.com/notify-rs/notify) (MIT/Apache-2.0)
