# Spec — Tier 4: VSCodium (port WinX)

> **Estado**: borrador v0.1
> **Tier**: 4
> **Owner**: maintainers ports

---

## 1. Identidad

- Nombre: `vscodium` (kebab) · `VSCodium` (UI, upstream) · `vscodium` (código).
- Lenguaje: TypeScript + Electron (heredado).
- Base: **fork mínimo upstream VSCodium** (build de VS Code OSS sin telemetría Microsoft).
- Licencia: MIT (VSCodium) + MIT (parches WinX).
- Posición: addon Tier 4.

## 2. Responsabilidades

- Editor de código completo (LSP, debugger, git, extensiones).
- Marketplace **Open VSX** (ya default en upstream VSCodium).
- Integraciones WinX: extensión `winx-tools` (preinstalada) con comandos `winxos-pkg`, `winx-jr dev`, AKI debugging.
- **No** se conecta a marketplace Microsoft.

## 3. Interfaces

- CLI `vscodium`/`code` (compat alias).
- URL scheme `vscode://` (compat extensions).
- Extensión WinX expone comandos `winx.*` en command palette.

## 4. Dependencias

- Runtime: Electron (paquete `winx-electron.wxpkg` o fork incluido), `winx-libc`, `winxos-compositor`.
- Build: `winx-devkit-userspace` + node 20 + yarn + Python 3.12.

## 5. Configuración

- `~/.config/VSCodium/User/settings.json` (estándar upstream).
- WinX overlay: `~/.config/VSCodium/winx-defaults.json` (telemetry OFF forzado, updates check OFF por default).

## 6. Privacidad y seguridad

- Telemetría Microsoft: **deshabilitada por defecto** (heredado VSCodium).
- Updates check: **OFF por default WinX**; usuario activa explícitamente.
- Marketplace Open VSX (sin auth cuenta).
- Extensiones sandboxed según Electron context isolation.

## 7. Empaquetado

- `.wxpkg`: `vscodium` (binario fork).
- Multi-arch (x86_64 + aarch64; Electron tiene soporte ambos).
- Reproducible: best-effort (Electron complica; ver gap V.2).

## 8. Tests

- Smoke: abrir, editar fichero, instalar extensión Open VSX, debug Python hello-world.
- Auditoría: cero egress a `*.microsoft.com` / `*.visualstudio.com`.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Startup cold | <3 s |
| RAM idle 1 ventana | <400 MB |

## 10. Gaps

- V.1: Política sync con VSCodium upstream (cadencia rebase).
- V.2: Reproducibilidad Electron — best-effort v1.0, hard goal v1.x.
- V.3: Extensión `winx-tools` ALPHA — diseñar y empacar.

## 11. Referencias

- [../04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md).
- [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
