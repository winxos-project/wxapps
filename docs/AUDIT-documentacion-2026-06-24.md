# Auditoría de documentación WinX OS — coherencia rc12 (2026-06-24)

> **Supersede a** [`AUDIT-documentacion-2026-06-18.md`](../archivo/docs/AUDIT-documentacion-2026-06-18.md)
> (archivado). Alcance: ADRs (`decisions/`), specs (`specs/`), manuales (`manuals/`), docs raíz
> y de estado, contrastados contra el estado real del código (**rc12**, último commit
> `fd65f9be`, 2026-06-19) y `NOTAS-INGENIERIA.md`. Esta auditoría es la **base del barrido de
> saneamiento** de junio 2026: fija los valores canónicos, registra qué hallazgos del 06-18
> siguen abiertos y mapea cada acción a su fase.

## 0. Valores canónicos (fuente única de verdad — verificados contra código)

| Tema | Valor canónico | Verificación |
|---|---|---|
| Catálogo AKI | **43 tools (v1.2)** = 40 RF3 + `clipboard.*` (ADR-0017) + `process.write/resize` (ADR-0060) + `jarwinx.aiml_match` (ADR-0057) | `kernel/aki/src/tools/` + `dispatch.rs` |
| Implementación AKI | **12 reales boot-verificadas / 31 ENOSYS** | NOTAS-INGENIERIA.md §9.25-9.26 |
| Placement AKI | broker → daemon userspace **`winx-akid`** (ADR-0071); Ring 0 solo primitivas de latencia | ADR-0071, NOTAS-INGENIERIA.md §9.25 |
| Kernel | **Linux 6.18 LTS** (`6.18.1-winx1`, 5 parches WinX) | NOTAS-INGENIERIA.md §4.2, banner `0004-winx-kernel-banner.patch` |
| Compositor — lenguaje | **C** (no C++20) | `apps/winxos-compositor/src/*.c` (7 `.c`, 0 `.cpp`) |
| Compositor — stack | **wlroots 0.20.x + SceneFX 0.5** (glass); soft-fallback pixman; **Weston = fallback de bringup**. `repos/wlroots` 0.21.0-dev es el *prefix de build en evolución*, no lo que enlaza el compositor | `apps/winxos-compositor/CMakeLists.txt` (`wlroots-0.20`, `scenefx-0.5`), NOTAS-INGENIERIA.md §9.14/§9.23 |
| Syscalls NT | **450 entradas** (0x0001–0x01C2), congeladas RF3 — **el AUDIT 06-18 erró al decir 459** | `kernel/winx-nt/syscalls.def` = 450 líneas numeradas |
| MSRV Rust (AKI) | **1.85** (no 1.79) | NOTAS-INGENIERIA.md §8.3, ADR-0072 |
| Naming | `winx-terminal` (no jarwinx-console), `winx-panel` (no winx-shell-bar), `winx-speech`/`winx-speechd` (no jarwinx-speech), `jarwinx-files` → binario `lumex-files` | ADR-0059/0029, specs README |
| RC | **rc12** = línea actual (commit `fd65f9be`); **rc11** = última ISO firmada (2026-06-17) | git log, CHANGELOG, RELEASE-1.0 |
| Nº ADRs | **88** (0001–0088), sin huecos | `decisions/README.md` |

> **Correcciones a la auditoría previa**: (1) syscalls = **450**, no 459. (2) wlroots canónico =
> **0.20.x + SceneFX 0.5** (lo que enlaza el compositor), no "0.21 a secas". (3) Kernel = **6.18**
> sin ambigüedad (la nota "6.12@v1.0" de ADR-0009 quedó obsoleta; el código ya está en 6.18.1).

## 1. Estado de los hallazgos del 06-18

| # | Hallazgo 06-18 | Estado 06-24 | Fase |
|---|---|---|---|
| H1 | NOTAS-INGENIERIA.md ↔ ADR (conteo/§7) | parcial (NOTAS-INGENIERIA.md fuera de alcance docs/; refs corregidas) | — |
| H2 | Specs "25 may / borrador v0.1" | **abierto** — refrescar cabeceras y contenido | 3 |
| H3 | tier0 AKI "12 tools/.ko" | **abierto** — 43 tools / `winx-akid` / patches / MSRV 1.85 (syscalls=450 OK) | 2,3 |
| H4 | tier2 wlroots 0.18 vs real | **abierto** — fijar 0.20.x+SceneFX 0.5, compositor C | 2,3,4 |
| H5 | intelligence/AIML sin spec | **resuelto** — `specs/tier3-intelligence.md` existe (aceptado) | — |
| H6 | winx-jr spec sin runtime | **abierto** — marcar scaffold | 3 |
| H7 | Manual AKI catálogo imaginario | **abierto** — reescribir al catálogo real | 4 |
| H8 | Enlaces rotos (PROGRESS/ROADMAP/UX) | **abierto** — repuntar a `archivo/` o nuevo `ROADMAP.md` | 2,5 |
| H9 | Drift de RC (rc4/7/8) | **abierto** — rc11/rc12 según contexto | 2 |
| H10 | SECURITY.md 6.12 | fuera de alcance docs/ (parent, en curso) | — |
| H11 | Conteo tools 40/42/43/50 | **abierto** — unificar a 43 en cuerpos de ADR + arquitectura | 2 |

## 2. Acciones (mapa a fases del barrido)

- **Fase 1** — Crear `00_WinXOS_y_JarWinX.md` (definición canónica WinXOS vs JarWinX).
- **Fase 2** — Propagar la tabla §0 a cuerpos de ADR (0008/0010/0016/0017/0051/0053), docs 01/05/14/16/Arranque, y reparar las 6 referencias rotas.
- **Fase 3** — Refrescar las 27 specs + crear las ~14 specs de apps de `specs/README §1.8`.
- **Fase 4** — Reescribir manual AKI, actualizar manuales de arquitectura/usuario, crear manuales de apps faltantes.
- **Fase 5** — Consolidar los 5 roadmaps en `ROADMAP.md` único; compactar raíz (intermedia).
- **Fase 6** — Archivar histórico (incl. este AUDIT y el de 06-18) a `archivo/docs/`.

## 3. Verificación de cierre

Gates de grep = 0 (fuera de `archivo/`): `40 tools`/`40 herramientas`, `wlroots 0\.18`,
`C\+\+20` (compositor), `\b6\.12\b` (salvo nota histórica), `jarwinx-console`, `winx-shell-bar`,
`jarwinx-speech`, `MSRV.*1\.79`. Link-check sin enlaces relativos rotos. `decisions/README.md`
= 0001–0088. `specs/README` sin §1.8 pendiente para las creadas.

### Resultado (cierre 2026-06-24)

✅ **Todos los gates en verde.** Aplicado el saneamiento completo (Fases 0–6):
- Definición canónica [00_WinXOS_y_JarWinX.md](00_WinXOS_y_JarWinX.md) y [ROADMAP.md](ROADMAP.md) únicos creados.
- 43 tools / `winx-akid` / 6.18.1 / compositor C + wlroots 0.20.x+SceneFX / naming `winx-terminal`·`winx-panel`·`winx-speech` propagados a docs vivos.
- 13 specs de apps creadas; `specs/README` completo. 4 manuales de apps nuevos + manual de terminal reescrito.
- 14 documentos históricos movidos a [`../archivo/docs/`](../archivo/docs/) (índice en su `README.md`).
- **Link-check**: 0 enlaces relativos rotos en docs vivos (los restantes viven en `decisions/archive/` no vinculante y en placeholders de plantilla).

> Nota de alcance: `NOTAS-INGENIERIA.md`, `SECURITY.md`, `CHANGELOG.md` (raíz del repo `d:\`) quedan **fuera**
> de este saneamiento (en curso por otra vía); solo se corrigieron las referencias a ellos desde `docs/`.

---
*Auditoría documental; no se ejecutaron builds. Conteos reflejan código y notas de sesión a rc12.*
