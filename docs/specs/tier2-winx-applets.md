# Spec — Applets nativos `.wxapp` (`winx-calc`, `winx-paint`, `winx-regedit`)

> **Estado**: borrador v0.1
> **Tier**: 2 (applets de escritorio)
> **Owner**: equipo apps nativas
> **ADR**: [../decisions/ADR-0084-reactos-applets-defork.md](../decisions/ADR-0084-reactos-applets-defork.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

Agrupación funcional evidente (regla 6 del [índice de specs](README.md)): el de-fork
de los applets de usuario de ReactOS a `.wxapp` nativos. Cubre los **nuevos**
(`winx-calc`, `winx-paint`, `winx-regedit`); `notepad`→`winx-notes` y
`taskmgr`→`winx-taskmgr` ya están hechos; `wordpad` se absorbe en `winx-notes`;
`winx-charmap`/`winx-snipping` se mantienen (se les añade OCR). Manual de usuario:
[../manuals/apps/applets.md](../manuals/apps/applets.md).

---

## 1. Identidad

- Nombres canónicos: `winx-calc`, `winx-paint`, `winx-regedit` (kebab) · `WinX Calc` /
  `WinX Paint` / `WinX Registry Editor` (UI) · `winx_calc`… (código).
- Lenguaje: **TypeScript** (`.wxapp` React+MUI sobre `winx-jr`); `winx-regedit` con
  sidecar Rust opcional para el backend de registro.
- Origen: **propio** (MIT), de-fork de los applets ReactOS (GPL); no son forks.
- Posición: apps Tier 2; alias legacy (`calc.exe`, `mspaint.exe`, `regedit.exe`).

## 2. Responsabilidades

- **`winx-calc`**: modos estándar, científico, programador (HEX/DEC/OCT/BIN, bitwise)
  y conversiones (sin red — tasas locales).
- **`winx-paint`**: editor de mapa de bits (pincel, formas, texto, recorte) sobre
  Canvas/WebGL; formatos BMP/PNG/JPG/GIF/TIFF.
- **`winx-regedit`**: explorar/editar el registro NT (hives `HKLM`/`HKCU`/…),
  importar/exportar `.reg`, búsqueda; **asistente IA AKI** que explica claves y
  advierte de cambios peligrosos.
- **No hacen**: tocar el subsistema NT (clean-room); `winx-regedit` no implementa el
  almacén de registro (usa el backend, ADR-0054).

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Alias legacy `calc.exe` / `mspaint.exe` / `regedit.exe [/e …]` | estable v1 |
| `winx-regedit`: backend de registro vía `@winxos/registry` (ADR-0054) | estable v1 |
| Tools AKI `reg.read`/`reg.write`/`reg.list` (asistente de `winx-regedit`) | estable v1 |
| Formatos: `.reg` (import/export), BMP/PNG/JPG/GIF/TIFF (paint) | externo, estable |
| Manifest `.wxapp` (permisos por applet: `fs.*`, `aki`, `clipboard.*`) | estable v1 |

## 4. Dependencias

- **Runtime**: `winx-jr`, `winxos-compositor`, `aki`; `winx-regedit` → backend de
  registro (`registry-emu` SQLite / Registry Manager NT, ADR-0054). `@winxos/ui` (ADR-0078 §3.P3).
- **Build**: `winx-devkit-userspace`, toolchain TS del devkit; Rust 1.79 para el
  sidecar de `winx-regedit` (si aplica).
- **Conflictos**: sustituyen a los applets ReactOS homónimos (alias preservados).

## 5. Configuración

- Preferencias por applet en `~/.config/winx-<applet>/ui.toml`.
- Sin estado en `/etc`; el registro lo gestiona su backend (ADR-0054).

## 6. Privacidad y seguridad

- **Telemetría: cero** (ADR-0003).
- **Red saliente: ninguna** (todo local; `winx-calc` sin tasas online).
- `winx-regedit`: ediciones destructivas con confirmación; el asistente IA pasa por
  AKI (auditado, ADR-0016) y advierte antes de cambios peligrosos.
- Sandbox `.wxapp` por permisos declarados en manifest (ADR-0035).

## 7. Empaquetado y build

- Formato: `.wxapp` (en `winx-applets`/Tier 2 de la ISO Desktop) o `.wxpkg` en Store.
- Hash reproducible (ADR-0045): **sí**.
- Firma: `release.key` (minisign) para distribución Store.
- Multi-arch: **x86_64 + aarch64** (UI arch-agnóstica; sidecar regedit en ambas).

## 8. Tests

- Alias: `calc.exe` / `regedit.exe` lanzan el `.wxapp` (no el binario ReactOS).
- `winx-calc`: corrección de modos (programador bitwise, conversiones).
- `winx-paint`: round-trip de formatos (PNG/BMP) sin pérdida.
- `winx-regedit`: import/export `.reg`; `reg.*` vía AKI == backend; confirmación en escrituras.
- `grep` de fuentes → cero código GPL de ReactOS en applets de usuario.

## 9. Métricas de éxito

- Paridad funcional con los applets legacy (ver [manuals/apps/applets.md](../manuals/apps/applets.md)).
- Arranque de cada applet < 400 ms en winx-jr.
- Cero GPL en el código de applets de usuario.

## 10. Gaps / roadmap

- **v0.1**: `winx-calc` (estándar/científica/programador).
- **v0.5**: `winx-paint` (Canvas/WebGL) + `winx-regedit` (navegación + import/export).
- **v1.0**: asistente IA de `winx-regedit`; absorción RTF/DOCX en `winx-notes`; OCR en
  `winx-snipping`; alias legacy completos; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0084](../decisions/ADR-0084-reactos-applets-defork.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0054](../decisions/ADR-0054-registry-emulation-sqlite.md), [ADR-0007](../decisions/ADR-0007-rebranding-winxos-jarwinx.md)
- Docs: [MEJORAS.md Apéndice B](../ROADMAP.md), [NATIVIZACION.md](../NATIVIZACION.md), [manuals/apps/applets.md](../manuals/apps/applets.md), [10_Catalogo_Servicios.md §11.9](../10_Catalogo_Servicios.md)
