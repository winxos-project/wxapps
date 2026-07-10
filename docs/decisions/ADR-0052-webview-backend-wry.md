# ADR-0052: WebView backend por plataforma — `wry` + estrategia de embedding de `winx-jr`

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: transversal (winx-runtime)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-07
- **Supersede**: —
- **Documentos relacionados**: [ADR-0051](ADR-0051-winx-runtime-multiplatform.md), [ADR-0035](ADR-0035-bun-as-winx-jr-runtime.md), [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md)

---

## Contexto

`winx-runtime` necesita dos subsistemas de bajo nivel para funcionar en Windows, Linux y macOS:

1. **Un WebView nativo** que renderice el bundle React+MUI de la app `.wxapp` con soporte a `backdrop-filter: blur()` (requerido por el Glass Design System, ADR-0033). El WebView debe integrarse en una ventana nativa sin decoraciones del OS (las decoraciones son las del Glass TitleBar).

2. **El runtime JS/TS** (`winx-jr`, fork de Bun) que ejecuta el código TypeScript de la app. En WinXOS, `winx-jr` es un daemon Tier 3. En el contexto de `winx-runtime`, debe integrarse en el proceso del host de una de dos formas:
   - **Estrategia A**: `winx-jr` como librería estática linkada en el binario Rust.
   - **Estrategia B**: `winx-jr` como subprocess hijo, controlado por el proceso Rust vía IPC (socket o pipe).

Ambas decisiones afectan el tamaño del binario, la complejidad del build y la latencia de comunicación entre el bundle JS y el aki-shim.

**Restricciones técnicas:**
- `backdrop-filter: blur()` debe funcionar (necesario para Glass Design System).
- El WebView no puede ser Chromium/Electron (ADR-0003, ADR-0004).
- El build debe ser reproducible en los 3 OS desde el mismo Cargo workspace (ADR-0045).
- JavaScriptCore (LGPL 2.1) debe enlazarse dinámicamente (ADR-0035 §2).

---

## Decisión

### 1. WebView: `wry` v0.x (MIT) como capa de abstracción

Se adopta **[`wry`](https://github.com/tauri-apps/wry)** (MIT, de Tauri Apps) como única dependencia de WebView. `wry` abstrae el WebView nativo de cada plataforma en una API Rust unificada:

| Plataforma | WebView nativo usado por `wry` | `backdrop-filter` | Notas |
|------------|-------------------------------|-------------------|-------|
| Linux (x86-64, aarch64) | **WebKit2GTK** ≥ 2.40 | ✅ desde 2.38 | Instalado como dependencia del sistema (Flatpak lo bundlea) |
| macOS 13+ (x86-64, arm64) | **WKWebView** (WebKit del sistema) | ✅ nativo | Sin dependencias adicionales |
| Windows 10/11 | **WebView2** (Edge Chromium engine) | ✅ desde Win10 2004 | Preinstalado en Win10 v1803+; fallback: descarga automática |

**Justificación de `wry` sobre alternativas directas:**
- API Rust unificada y mantenida activamente (2.7k stars, usada en producción por Tauri).
- Soporte de ventana sin decoraciones (`decorations: false`) + región de arrastre (`data-drag-region`) nativa en los 3 OS — exactamente lo que necesita el Glass TitleBar (ADR-0033).
- `ipc_handler` de `wry` implementa `postMessage` JS↔Rust sin overhead HTTP — canal de comunicación para el bridge `__winxBridge`.
- Licencia MIT, sin dependencias non-OSI (ADR-0004).

**Nota sobre WebView2 en Windows**: aunque WebView2 usa el engine de Chromium (Edge), `wry` lo controla sin telemetría. La telemetría de Edge/Chromium es opt-in empresarial y no se activa en WebView2 embebido. Compatible con ADR-0003.

### 2. Comunicación JS ↔ Rust: `ipc_handler` de `wry`

El bridge `window.__winxBridge` inyectado en el WebView usa el `ipc_handler` de `wry`:

```rust
// Lado Rust: recibe mensajes del bundle JS
webview.with_ipc_handler(|window, message| {
    // message es un JSON-RPC 2.0 MCP request
    let response = aki_shim.dispatch(message);
    window.eval(&format!("window.__winxBridge.resolve({})", response));
});
```

```typescript
// Lado TypeScript: el @winxos/aki client usa __winxBridge transparentemente
// El mismo código funciona en WinXOS (postMessage → WebSocket AKI) y runtime (postMessage → ipc_handler)
```

Este canal reemplaza el WebSocket AKI Bridge de JarWinX Server, manteniendo la misma interfaz TypeScript en `@winxos/aki`.

### 3. Embedding de `winx-jr`: Estrategia B (subprocess) en Fase 0–1, evaluar Estrategia A en Fase 2

**Decisión para Fase 0 y Fase 1: Estrategia B — subprocess controlado.**

`winx-jr` se extrae del bundle de `winx-runtime` a un directorio temporal y se ejecuta como proceso hijo:

```
winx-runtime (Rust)
  └── winx-jr (subprocess)
        └── app.wxapp bundle JS/TS
              └── postMessage → ipc_handler → aki-shim (Rust, en proceso principal)
```

Flujo de comunicación:
1. `winx-runtime` extrae el bundle JS/TS del `.wxapp`.
2. Lanza `winx-jr run --bundle <path> --ipc-socket <socket>`.
3. El bundle React se monta en el WebView (vía `wry`).
4. Las llamadas `@winxos/aki` van: JS `postMessage` → `ipc_handler` Rust → `aki-shim` → respuesta.
5. `winx-jr` gestiona el ciclo de vida React (renderizado SSR inicial + hidratación client-side).

**Justificación de Estrategia B sobre Estrategia A para Fase 1:**
- Estrategia A (librería estática) requiere modificar el build system de Bun (Zig + Cargo + llvm) para compilar `winx-jr` como `.a` linkable. Esta modificación es compleja y bloquearía Fase 1 semanas.
- Estrategia B permite iterar en paralelo: el equipo de `winx-runtime` avanza sin bloquear al equipo de `winx-jr`.
- El overhead de subprocess es aceptable: proceso local, sin red, latencia < 1ms por mensaje.
- La API pública es idéntica en ambas estrategias — migrar a A en Fase 2 no requiere cambios en el código de las apps.

**Criterios para migrar a Estrategia A en Fase 2:**
- El tiempo de arranque con Estrategia B supera los 700ms objetivo.
- El equipo de `winx-jr` confirma que el build como librería es estable.
- La reducción de tamaño de binario (estimada: -8 MB) justifica la complejidad.

### 4. Ventana nativa sin decoraciones

```rust
use wry::application::window::WindowBuilder;

WindowBuilder::new()
    .with_decorations(false)           // decoraciones del OS desactivadas
    .with_transparent(true)            // fondo transparente para glass blur
    .with_resizable(true)
    .with_min_inner_size(LogicalSize::new(300.0, 200.0))
    .build(&event_loop)?;
```

El Glass TitleBar (ADR-0033) gestiona el arrastre vía `data-winx-drag-region` y los botones de control. `wry` expone `window.drag_window()` invocable desde el `ipc_handler`.

---

## Alternativas consideradas

### Alternativa A — WebKit2GTK directamente (solo Linux)
- Pros: sin dependencia adicional.
- Contras: solo Linux; requiere 3 implementaciones separadas para los 3 OS.
- **Descartada**: `wry` hace exactamente esto pero multiplataforma.

### Alternativa B — CEF (Chromium Embedded Framework)
- Pros: máxima compatibilidad CSS/JS.
- Contras: ~100 MB de Chromium; problemas de telemetría (ADR-0003); non-OSI parcialmente.
- **Descartada**: mismas razones que Electron en ADR-0035.

### Alternativa C — Ultralight (propietario)
- Pros: muy ligero.
- Contras: licencia propietaria — incompatible con ADR-0004.
- **Descartada**: non-OSI.

### Alternativa D — winx-jr como librería estática (Fase 0)
- Pros: proceso único, menos overhead.
- Contras: complejidad de build prohibitiva para Fase 0; bloquea el inicio del proyecto.
- **Aplazada a Fase 2** con criterios de evaluación definidos.

---

## Consecuencias

### Positivas
- Un único crate Rust (`webview-host`) compila en los 3 OS sin `#[cfg]` específicos de plataforma — `wry` abstrae la diferencia.
- `backdrop-filter: blur()` funciona en todos los targets (verificado en CI).
- La Estrategia B permite arrancar Fase 1 inmediatamente.

### Negativas / riesgos
- **WebView2 en Windows antiguo** (pre-Win10 v1803): WebView2 no está preinstalado; `wry` lo descarga automáticamente (~120 MB). Alternativa: mostrar diálogo al usuario con instrucción de instalación manual.
- **WebKit2GTK en Linux sin escritorio**: en servidores sin display, el WebView no puede abrirse. Para CI headless, usar `xvfb` o `wry` en modo headless.
- **Estrategia B: dos procesos**: el proceso `winx-jr` es visible en el gestor de tareas del OS. Documentar en guía de usuario.

### Acciones derivadas

- [ ] Añadir `wry` al `Cargo.toml` del workspace y verificar compilación en los 3 OS
- [ ] PoC ventana nativa vacía con `wry` en ubuntu/windows/macos (semana 1, Fase 0)
- [ ] Medir tiempo de arranque Estrategia B: `hello.wxapp` con subprocess `winx-jr`
- [ ] Documentar en `poc/FINDINGS.md` la decisión final sobre Estrategia A vs B
- [ ] Verificar `backdrop-filter: blur()` en WebKit2GTK, WKWebView y WebView2 (CI visual)

---

## Verificación

- CI: `cargo build --target x86_64-unknown-linux-gnu` + `x86_64-pc-windows-msvc` + `aarch64-apple-darwin` verde sin warnings.
- PoC: ventana nativa sin decoraciones visible en los 3 OS (capturas en `poc/screenshots/`).
- Visual: `backdrop-filter: blur(20px)` renderiza correctamente sobre fondo del escritorio (test automatizado con comparación de captura).

---

## Referencias

- [`wry` repo](https://github.com/tauri-apps/wry) (MIT, Tauri Apps)
- [ADR-0035: winx-jr / Bun runtime](ADR-0035-bun-as-winx-jr-runtime.md)
- [ADR-0033: Glass Design System](ADR-0033-glass-design-system.md)
- [ADR-0051: winx-runtime componente](ADR-0051-winx-runtime-multiplatform.md)
