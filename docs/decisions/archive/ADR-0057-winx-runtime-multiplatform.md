# ADR-0057: `winx-runtime` — Motor de ejecución multiplataforma de aplicaciones `.wxapp`

- **Estado**: propuesto
- **Tier afectado**: transversal (nuevo componente independiente de WinXOS)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-07
- **Documentos relacionados**: [ADR-0006](ADR-0006-bun-as-winx-jr-runtime.md), [ADR-0008](ADR-0008-license-and-osi-only-dependencies.md), [ADR-0032](ADR-0032-tier2-ui-toolkit-react-mui.md), [ADR-0056](ADR-0056-glass-design-system.md), [ADR-0005](ADR-0005-aki-mcp-broker-tier0.md), [spec winx-runtime](../../mejoras/WinXOS_Runtime_Multiplataforma.md)

---

## Contexto

Las aplicaciones `.wxapp` son hoy **exclusivas de WinXOS**: requieren el compositor Wayland (`winxos-compositor`), el módulo kernel AKI (`/run/winx/aki.sock`) y el runtime `winx-jr` ejecutándose sobre un kernel WinX. Esta exclusividad crea tres fricciones concretas:

1. **Barrera de desarrollo**: un desarrollador en Windows o macOS no puede probar su `.wxapp` sin arrancar una VM o disponer de hardware con WinXOS. El developer guide actual recomienda WSL2 como workaround — solución incompleta.

2. **Ciclo de iteración lento**: cualquier cambio de UI o lógica requiere un entorno WinXOS completo activo. No hay equivalente al `bun run dev` del ecosystem web.

3. **Barrera de adopción para usuarios finales**: un usuario interesado en WinXOS no puede probar las apps del ecosistema antes de comprometerse a instalar el SO completo.

El proyecto necesita un motor de ejecución de `.wxapp` que funcione en Windows, Linux y macOS sin WinXOS, manteniendo un contrato de compatibilidad total con el entorno nativo.

**Restricciones que se mantienen (ninguna es negociable):**
- Cero telemetría (ADR-0003).
- Solo dependencias OSI-approved (ADR-0008).
- El formato `.wxapp` y `manifest.winx.toml` son idénticos — sin extensiones de runtime.
- Una app funcional en `winx-runtime` debe funcionar sin cambios en WinXOS nativo.
- Licencia MIT para todo el código propio de `winx-runtime`.

---

## Decisión

Se crea **`winx-runtime`** como un **repositorio independiente** (no dentro de `winx-os`), distribuido como binario único auto-contenido para Windows, Linux y macOS (x86-64 y aarch64).

### 1. Repositorio y estructura

- Repo: `github.com/winxos/winx-runtime` (independiente de `winx-os`)
- Workspace Cargo (Rust) + npm workspace (TypeScript)
- Versioning independiente con semver; compatibilidad declarada contra versiones de WinXOS
- CI: GitHub Actions — build y test en ubuntu-latest, windows-latest, macos-latest

### 2. Componentes principales

| Componente | Lenguaje | Descripción |
|------------|----------|-------------|
| `winx-runtime-cli` | Rust | CLI: `run`, `dev`, `studio`, `package`, `doctor` |
| `wxapp-loader` | Rust | Parser y validador de `manifest.winx.toml` + extractor de bundle |
| `webview-host` | Rust (`wry`) | Ventana nativa sin decoraciones + WebView por plataforma |
| `aki-shim` | Rust | 40 tools MCP del AKI en userspace (sin módulo kernel) |
| `winx-jr-embedded` | Rust+Zig+C++ | Runtime winx-jr integrado como subprocess o librería |
| `registry-emu` | Rust | Emulación del Registry NT en SQLite |
| `permissions-ui` | React + MUI | Diálogos de consentimiento MCP |

### 3. Contrato de compatibilidad

- El `manifest.winx.toml` es **idéntico** al de WinXOS. Sin campos adicionales, sin campos opcionales exclusivos del runtime.
- Las APIs `@winxos/*` expuestas en el runtime son **el mismo paquete npm** que en WinXOS, misma versión.
- Las diferencias de implementación (aki-shim vs AKI kernel, WebView vs wlroots) son **opacas a la app**. Si la app detecta diferencias de comportamiento, es un bug del runtime.
- Suite de tests de compatibilidad `compat/runtime/` ejecutada en CI tanto en WinXOS como en `winx-runtime`.

### 4. Ciclo de vida y sincronización con WinXOS

- Cada release de WinXOS declara la versión mínima de `winx-runtime` compatible.
- Cuando WinXOS añade una tool MCP, `winx-runtime` tiene **30 días** para implementarla en `aki-shim`.
- `winx-runtime` **nunca adelanta** APIs que WinXOS no haya adoptado.

### 5. Distribución (detalle en ADR-0061)

Binario único auto-contenido por plataforma + 5 canales de distribución: descarga directa, Homebrew, winget, Flatpak, WinX Store.

---

## Alternativas consideradas

### Alternativa A — VM/container oficial con WinXOS
- Pros: compatibilidad 100% garantizada; nada que mantener.
- Contras: 2–8 GB de descarga; arranque lento; no es un entorno de desarrollo cómodo; no sirve para demos públicas.
- **Descartada**: la fricción es exactamente lo que intentamos eliminar.

### Alternativa B — JarWinX Server (acceso web a WinXOS remoto)
- Pros: ya existe (ADR-0028); apps accesibles desde cualquier navegador.
- Contras: requiere un WinXOS real corriendo en algún servidor; no sirve para desarrollo offline ni para distribución de apps.
- **Complementario, no sustituto**: JarWinX Server sirve apps desde un WinXOS real; winx-runtime las ejecuta localmente sin WinXOS.

### Alternativa C — Electron como host
- Pros: ecosistema enorme; probado en millones de apps.
- Contras: ~100 MB de Chromium; telemetría difícil de extirpar; incompatible con ADR-0003 y ADR-0008 (Chromium tiene dependencias non-OSI en algunos builds).
- **Descartada**: mismas razones que motivaron descartar Electron en ADR-0006.

### Alternativa D — Tauri como base
- Pros: Rust + WebView nativo; muy ligero; MIT.
- Contras: Tauri tiene su propio modelo de apps (no compatible con `.wxapp`); adaptarlo requeriría el mismo esfuerzo que construir `winx-runtime` propio, con más deuda de compatibilidad. Sí reutilizamos `wry` (la librería WebView de Tauri) como dependencia.
- **Descartada como base**; `wry` adoptado como dependencia (ver ADR-0058).

---

## Consecuencias

### Positivas
- Desarrolladores pueden crear apps `.wxapp` en cualquier OS sin VM.
- El ecosistema de apps WinXOS es demostrable antes de instalar WinXOS.
- El runtime actúa como test de compatibilidad automático para apps del Store.
- Reduce la barrera de contribución al proyecto WinXOS.

### Negativas / riesgos
- **Riesgo de divergencia**: el runtime puede introducir comportamientos que WinXOS no tiene, creando apps incompatibles. Mitigado con tests de compatibilidad compartidos y política de sync de 30 días.
- **Mantenimiento adicional**: es un repo independiente que hay que mantener en paralelo con WinXOS. Mitigado reutilizando el mismo código `@winxos/*` sin forks.
- **Superficie de seguridad en host**: el aki-shim corre en userspace del OS host. El modelo de permisos es menos estricto que el módulo kernel. Documentado claramente como diferencia.

### Acciones derivadas

- [ ] Crear repositorio `github.com/winxos/winx-runtime`
- [ ] Completar ADR-0058 (WebView), ADR-0059 (aki-shim), ADR-0060 (registry), ADR-0061 (distribución)
- [ ] Ejecutar PoC hello.wxapp en los 3 OS (semana 2 de Fase 0)
- [ ] Añadir `winx-runtime` al índice de ADRs en `docs/decisions/README.md` de winx-os
- [ ] Definir política de versioning de `winx-runtime` alineada con WinXOS releases

---

## Verificación

- CI verde en ubuntu/windows/macos para el workspace Cargo base (Fase 0).
- PoC `hello.wxapp` ejecutándose en los 3 OS con capturas de pantalla (Fase 0).
- Suite `compat/runtime/` ejecutada en CI de ambos repos a partir de Fase 1.
- Ningún campo exclusivo en `manifest.winx.toml` de apps construidas para el runtime.

---

## Referencias

- [ADR-0006: Bun como winx-jr](ADR-0006-bun-as-winx-jr-runtime.md)
- [ADR-0005: AKI / MCP Broker Tier 0](ADR-0005-aki-mcp-broker-tier0.md)
- [ADR-0032: React + MUI toolkit Tier 2](ADR-0032-tier2-ui-toolkit-react-mui.md)
- [ADR-0056: Glass Design System](ADR-0056-glass-design-system.md)
- [ADR-0008: Licencias MIT + OSI-only](ADR-0008-license-and-osi-only-dependencies.md)
- [Spec winx-runtime completa](../../mejoras/WinXOS_Runtime_Multiplataforma.md)
