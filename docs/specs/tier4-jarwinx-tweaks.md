# Spec — Tier 4: JarWinX Tweaks

> **Estado**: borrador v0.1
> **Tier**: 4
> **Owner**: maintainers JarWinX

---

## 1. Identidad

- Nombre: `jarwinx-tweaks` (kebab) · `JarWinX Tweaks` (UI) · `jarwinx_tweaks` (código).
- Lenguaje: TypeScript (React + MUI sobre `winx-jr`) con hosts Rust nativos cuando se requiera acceso privilegiado. Ver [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md).
- Base: propio.
- Licencia: MIT.
- Posición: **addon Tier 4**, fuera de ISO base; instalable vía `winxos-pkg`.

## 2. Responsabilidades

- Utilidades de personalización avanzada del desktop WinX que no caben en `winxos-settings`.
- Tweaks: animaciones, ajustes de fuentes/escalado, hotkeys avanzados, scripts de mantenimiento, ajustes per-monitor avanzados, temas y wallpapers de marca JarWinX.
- Wallpapers/iconos de la marca JarWinX (assets en paquete separado `jarwinx-tweaks-assets`).
- **No** modifica configs system-wide sin autenticación.

## 3. Interfaces

- CLI `jarwinx-tweaks --apply <profile>`.
- Plugins de tweaks `.so` en `/usr/winx/lib/jarwinx-tweaks/`.
- Profiles `.toml` exportables/importables.

## 4. Dependencias

- Runtime: `winx-jr` + WPE WebKit, lee las mismas claves que `winxos-settings`.
- Build: `winx-devkit-userspace` (bun + winx-jr) + cargo (para hosts nativos opcionales).
- Recommends: Tier 2 desktop completo.

## 5. Configuración

- `~/.config/jarwinx/tweaks.toml`.
- Profiles en `~/.local/share/jarwinx/tweaks/profiles/*.toml`.

## 6. Privacidad

- Sin red.
- Sin telemetría.
- Wallpapers locales (sin descarga automática).

## 7. Empaquetado

- `.wxpkg`: `jarwinx-tweaks` + `jarwinx-tweaks-assets`.
- Multi-arch.

## 8. Tests

- Smoke: apply profile → cambios visibles en next session.
- Revert: restablecer defaults.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| RAM resident UI | <70 MB |
| Tweaks built-in | 25 |

## 10. Gaps

- LT.1: Galería temas/wallpapers — v0.5.
- LT.2: Sincronización profile entre dispositivos (sin cloud, vía export/import manual) — v1.0.

## 11. Referencias

- [../04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md).
- [tier2-desktop.md](tier2-desktop.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
