# Spec — Tier 3: WinX-JR (runtime apps `.wxapp`)

> **Estado**: borrador v0.1 · **revisión de coherencia 2026-06-24 (rc12)** — ver banner ⬇
> **Tier**: 3
> **Owner**: maintainers JR
> **Cobertura**: `winx-jr` (runtime de aplicaciones `.wxapp` basado en fork de Bun) + APIs `@winxos/*`.
> **ADR**: [../decisions/ADR-0035-bun-as-winx-jr-runtime.md](../decisions/ADR-0035-bun-as-winx-jr-runtime.md).

---

> **⚠️ Estado real (2026-06-24, rc12) — divergencias con esta spec v0.1:**
> - **`winx-jr` es scaffold**: `apps/winx-jr/upstream/` está vacío (el fork de Bun **no está importado**). En la práctica las apps Tier 2/3 se construyen y testean con **`bun` directo**. Las métricas de rendimiento de esta spec son objetivo, no medidas.
> - Tratar esta spec como diseño objetivo del runtime, no como estado implementado.

## 1. Identidad

- Nombre canónico: `winx-jr` (kebab) · `WinX-JR` (Pascal/UI) · `winx_jr` (código).
- Lenguaje: Rust + Zig + C++ (heredado de Bun upstream + nuestros parches).
- Base: **fork Bun** (upstream MIT) en `apps/winx-jr/`.
- Licencia: MIT (propio + Bun).
- Posición: runtime userspace Tier 3, opcional. Sin él, las apps `.wxapp` no se ejecutan; el resto del sistema sigue.

## 2. Responsabilidades

- Ejecutar apps **`.wxapp`** (manifest + bundle TS/JS) con runtime JavaScript/TypeScript.
- Exponer APIs WinX (`@winxos/desktop`, `@winxos/fs`, `@winxos/aki`, `@winxos/interwinx`, etc.).
- Sandbox por app (seccomp + namespaces; permisos declarados en manifest).
- Hot-reload en modo dev.
- **No**: package manager para deps NPM (las apps `.wxapp` traen bundle).

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Formato `.wxapp` (manifest.json + bundle) | **estable v1** |
| APIs `@winxos/desktop`, `@winxos/fs`, `@winxos/aki`, `@winxos/interwinx`, `@winxos/notifications` | **estable v1** semver |
| CLI `winx-jr run <app.wxapp>` / `winx-jr dev <dir>` | estable v1 |
| Socket `/run/winx-jr/<pid>.sock` para debugging | privado |

## 4. Dependencias

- Runtime: `winx-libc`, `winxos-compositor` (apps con UI), `jarwinx-shell` opcional (apps que usan IA), `aki` opcional.
- Build: `winx-devkit-userspace` con triplet `*-winx-linux-gnu` + zig 0.13 + llvm-mingw + Rust 1.79.
- Conflicts: ninguno.

## 5. Configuración

- `~/.config/winx-jr/runtime.toml`: caché de bundles, debugging port.
- `/etc/winx-jr/runtime.toml`: defaults sistema, límites memoria por app.

## 6. Privacidad y seguridad

- **Sandbox obligatorio** por app: seccomp filter + user namespace + cgroups (CPU/RAM).
- Permisos declarados en manifest `.wxapp` (`permissions: ["fs.read:~/Documents", "aki", "network:host:example.com"]`); aprobados por usuario primera vez.
- **Sin red por defecto**; cada dominio outbound debe estar en permisos.
- JarWinX Shell wake-word u otros AI prompts vía API `@winxos/aki` → pasan por AKI (auditado).
- Sin telemetría runtime.

## 7. Empaquetado y build

- `.wxpkg`: `winx-jr` (runtime) + `winx-jr-apis` (TypeScript declarations).
- Reproducible: sí.
- Multi-arch: x86_64 + aarch64.
- Toolchain: ver ADR-0006.

## 8. Tests

- Smoke: `winx-jr run hello.wxapp` → "hello world" en stdout y ventana.
- Conformance JS: tc39 test262 (heredado Bun).
- API tests `@winxos/*`: cada API tiene su suite.
- Sandbox: app sin permiso red → conexión denegada.

## 9. Métricas

| Métrica | v0.5 | v1.0 |
|---|---|---|
| Startup `hello.wxapp` | <150 ms | <80 ms |
| RAM resident runtime + app simple | <80 MB | <60 MB |
| Throughput HTTP server demo | >40k req/s | >60k req/s |

## 10. Gaps

- J3.1: Catálogo final APIs `@winxos/*` v1 (freeze) — v0.5.
- J3.2: Sandbox profile generator (defaults seguros por categoría app) — v0.5.
- J3.3: Sync con Bun upstream política (rebase trimestral, ver [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md)).
- J3.4: SDK plantillas `wxapp create` — v0.5.
- J3.5: Formato `.wxapp` formal (alias D1 desde devkit) — bloquea v0.5.

## 11. Referencias

- [../decisions/ADR-0035-bun-as-winx-jr-runtime.md](../decisions/ADR-0035-bun-as-winx-jr-runtime.md).
- [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §3.
- [winx-devkit.md §1 (apps stage)](winx-devkit.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
