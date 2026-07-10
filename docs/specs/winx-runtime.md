# Spec — winx-runtime (Motor multiplataforma de `.wxapp`)

> **Estado**: borrador v0.1 (scaffold) · **Tier**: aplicación transversal · **Owner**: equipo runtime
> **Documento arquitectónico**: [../14_Runtime_Multiplataforma.md](../14_Runtime_Multiplataforma.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winx-runtime` — motor que ejecuta apps `.wxapp` **fuera de WinXOS** (Windows/macOS/Linux), para que el ecosistema de apps sea portable ([ADR-0051](../decisions/ADR-0051-winx-runtime-multiplatform.md)).
- Lenguaje **Rust** (host) + `winx-jr` (Bun) embebido + WebView por plataforma (`wry`, [ADR-0052](../decisions/ADR-0052-webview-backend-wry.md)).
- Ubicación: `apps/winx-runtime/`.

## 2. Responsabilidades
- Cargar un `.wxapp`, embeber `winx-jr`, renderizar la UI en WebView nativo y exponer las APIs `@winxos/*`.
- Replicar las **43 tools MCP** del AKI en userspace mediante **`aki-shim`** ([ADR-0053](../decisions/ADR-0053-aki-shim-userspace.md)); emular el registro con SQLite ([ADR-0054](../decisions/ADR-0054-registry-emulation-sqlite.md)).
- **No hace**: ejecutar binarios Win32/PE (eso requiere WinXOS Tier 0/1); las tools de hardware se simulan o degradan.

## 3. Interfaces públicas
- Mismo contrato MCP que el AKI nativo (`aki-shim` expone `/run/winx/aki.sock` equivalente por plataforma).
- APIs `@winxos/aki`, `@winxos/registry`, `@winxos/ui` idénticas a las de WinXOS. ABI: consume el catálogo congelado v1.2.

## 4. Dependencias
- Runtime: `winx-jr`, `wry` (WebView), `aki-shim`, SQLite.
- Build: toolchain Rust + bun; empaquetado por plataforma ([ADR-0055](../decisions/ADR-0055-distribution-strategy.md)).

## 5. Configuración
- Config por plataforma en el dir estándar del usuario; el `aki-shim` define qué tools están disponibles/simuladas.

## 6. Privacidad y seguridad
- Telemetría: **cero**. La política de red sigue la del `.wxapp` (deny-all salvo declaración).
- `aki-shim` aplica el mismo modelo de permisos por tool que el AKI nativo.

## 7. Empaquetado y build
- Instaladores nativos por plataforma (no `.wxpkg`): MSI/DMG/AppImage; firma por plataforma. Multi-arch donde aplique.

## 8. Tests
- Paridad de las 43 tools vía `aki-shim` (las de HW simuladas); `hello.wxapp` end-to-end en las 3 plataformas.

## 9. Métricas de éxito
- Una `.wxapp` simple corre sin cambios en Windows/macOS/Linux; arranque < 1.5 s; UI indistinguible de WinXOS.

## 10. Gaps / roadmap
- v0.1: core runtime + 15 tools más usadas (ver [14_Runtime_Multiplataforma.md](../14_Runtime_Multiplataforma.md)). v0.5: aki-shim completo (43 tools). v1.0: distribución firmada por plataforma.

## 11. Referencias
- [14_Runtime_Multiplataforma.md](../14_Runtime_Multiplataforma.md), [ADR-0051](../decisions/ADR-0051-winx-runtime-multiplatform.md)–[ADR-0055](../decisions/ADR-0055-distribution-strategy.md).
