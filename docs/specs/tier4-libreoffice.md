# Spec — Tier 4: LibreOffice (port WinX)

> **Estado**: borrador v0.1
> **Tier**: 4
> **Owner**: maintainers ports

---

## 1. Identidad

- Nombre: `libreoffice` (kebab) · `LibreOffice` (UI) · `libreoffice` (código).
- Lenguaje: C++ + Java opcional (Base).
- Base: upstream **LibreOffice 24.x** sin fork sustantivo.
- Licencia: MPL-2.0 (heredada).

## 2. Responsabilidades

- Suite ofimática (Writer, Calc, Impress, Draw, Math, Base).
- Compat MS Office (lectura + escritura razonables).
- **No** integra Microsoft 365 / cloud accounts.

## 3. Interfaces

- CLI `libreoffice --writer/--calc/--impress/...`.
- Asociaciones MIME `.docx`, `.xlsx`, `.pptx`, ODF, etc.

## 4. Dependencias

- Runtime: `winx-qt6` (KF6 + Qt6 frontend recomendado) o GTK fallback, fuentes Liberation/Noto, Python 3.12.
- Build: `winx-devkit-userspace` + cmake + autotools + python + perl + nasm.

## 5. Configuración

- `~/.config/libreoffice/` (estándar upstream).
- WinX overlay: deshabilitar auto-update online; usar `winxos-pkg upgrade` en su lugar.

## 6. Privacidad y seguridad

- Online update check: OFF.
- Telemetría usage: OFF.
- "Suggestions"/marketplace upstream: OFF.
- Sin red salvo descargas explícitas por usuario.

## 7. Empaquetado

- `.wxpkg`: `libreoffice-core` + módulos opcionales (`libreoffice-base`, `libreoffice-extras`).
- Multi-arch.
- Reproducible: best-effort v1.0.

## 8. Tests

- Smoke: abrir/cerrar Writer + Calc.
- Importar `.docx`/`.xlsx` muestra contenido correcto (suite regresión).
- Auditoría: cero egress por defecto.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Startup Writer cold | <3 s |
| RAM Writer doc 50 páginas | <450 MB |

## 10. Gaps

- LO.1: Frontend Qt6/KF6 vs GTK por defecto — decidir v0.5.
- LO.2: Política rebase release LibreOffice (Fresh vs Still).
- LO.3: Fuentes WinX bundled (Liberation, Noto Sans/Serif).

## 11. Referencias

- [../04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
