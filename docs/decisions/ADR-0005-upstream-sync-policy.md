# ADR-0005: Upstream Sync Policy y mantenimiento de forks OSS

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: transversal (afecta a todos los componentes que forkean
  código upstream: Tier 0 kernel, Tier 1 base, Tier 2 desktop, Tier 3 servicios,
  Tier 4 addons).
- **Autores**: @core-team
- **Fecha**: 2026-05-20

## Contexto

WinX se construye sobre forks de proyectos OSS críticos: Linux Kernel, glibc,
Wine, Bun (winx-jr), wlroots, Open-Shell, Files Community, Windows Terminal,
opencode, ReactOS y varios addons Tier 4. La salud del proyecto depende de
poder **recompilar cada fork aplicando los cambios upstream** sin acumular
deuda técnica que termine bloqueando rebases.

Estado actual:

- Algunos forks documentan parcialmente su política (Linux en ADR-0009, Bun en
  ADR-0035, Wine en docs/02 §3), pero **falta una política transversal**.
- No existe **cadencia explícita** de sync por fork.
- No existe **estructura estándar** de `upstream/` + `patches/` aplicada por
  igual a todos los forks.
- No existe **CI automatizado** que intente rebase periódicamente y reporte
  conflictos antes de que se acumulen.
- No existe **lockfile congelado por release** que garantice reproducibilidad
  exacta del build años después.

Riesgos sin política:

- Forks que divergen meses → rebases imposibles → reescrituras forzadas.
- Parches portables nunca enviados upstream → mantenimiento perpetuo en WinX.
- Telemetría introducida por upstream entrando sin filtro.
- ABI rota en releases minor por bumps no congelados.

## Decisión

Adoptar una **Upstream Sync Policy** transversal, formalizada en
[`docs/11_UpstreamSyncPolicy.md`](../11_UpstreamSyncPolicy.md), con las
siguientes reglas obligatorias:

### 1. Estructura estándar por fork

Cada componente con upstream tiene el layout:

```
<componente>/
├── upstream/                # submódulo git pinned
├── patches/                 # parches NNNN-*.patch + series
├── scripts/{rebase,apply,verify}-upstream.sh
├── OWNERS                   # ≥ 2 mantenedores
├── UPSTREAM.md              # URL, licencia, cadencia, política
└── frozen-upstream.lock     # SHA + version + freeze date
```

### 2. Cadencia explícita por fork

Definida en doc 11 §2 (primarios) y §3 (secundarios). Resumen:

| Tier de fork | Cadencia típica |
| --- | --- |
| Linux Kernel | 6 semanas (post LTS minor) |
| glibc, Wine | 4–8 semanas |
| Bun (winx-jr), opencode | 2–4 semanas |
| Forks Tier 2/4 | trimestral o por release upstream |

### 3. Clasificación obligatoria de parches

Cada patch declara en su header uno de:

- `[upstream-candidate]` → enviarse upstream en ≤ 2 sprints.
- `[winx-specific]` → mantenido en fork indefinidamente.
- `[temporary]` → con fecha de expiración + issue de seguimiento.

### 4. CI automatizado

Tres jobs obligatorios:

- `upstream-sync-dry-run` (semanal): rebase automático en rama temporal +
  build x86_64/aarch64; abre PR draft si pasa, issue si conflicto.
- `upstream-divergence-report` (mensual): reporte cuantitativo por fork.
- `frozen-upstream-verify` (por PR): protege el lockfile.

### 5. Congelación por release (reproducibilidad)

Cada release publica `release/v<X.Y>/upstream-lockfile.json` con
SHA de upstream + hash de directorio de patches por componente.
`SOURCE_DATE_EPOCH` se fija al `frozen_at` agregado. Validación con
`diffoscope` entre dos runners independientes.

### 6. Detección de telemetría introducida upstream

El job `upstream-sync-dry-run` bloquea el rebase si detecta nuevos símbolos
matcheando `telemetry|analytics|crash_report|hwid|fingerprint`. Abre issue
`privacy-blocker` y obliga a auditoría del equipo de privacidad antes de
permitir el merge.

### 7. Escalación cuando rebase es imposible

Tras 2 sprints sin poder rebasar, el OWNER del fork abre ADR específico
explicando el bloqueo y plan (fork divergente largo / reescritura clean-room /
cambio de upstream). El fork queda pinned con security backports manuales y
es marcado `divergent` en el reporte mensual.

## Alternativas consideradas

### Alternativa A — Documentar caso por caso en cada ADR de fork

- Pros: granularidad máxima por componente.
- Contras: produce 10+ documentos inconsistentes, hace imposible enforcement
  CI uniforme; los forks nuevos no heredan política.
- **Descartada**: no escala.

### Alternativa B — Re-vendoring sin submódulos (copiar el código)

- Pros: cero dependencias git externas.
- Contras: imposible saber qué upstream commit estamos usando; rebase = merge
  manual gigante; no se puede auto-rebase en CI; viola reproducibilidad.
- **Descartada**: pierde toda trazabilidad upstream.

### Alternativa C — Adoptar `quilt` puro sin scripts WinX

- Pros: herramienta estándar Linux Kernel-style.
- Contras: muy específica de C/parches de código, peor encaje con repos
  Rust/TS; nuestros scripts añaden integración multi-arch + lockfile +
  detección de telemetría.
- **Descartada**: nuestros `scripts/*.sh` ya implementan el flujo quilt
  por dentro pero añaden capas necesarias para WinX.

### Alternativa D — Distros-style (paquetes upstream, parches en spec)

- Pros: modelo conocido (Debian, Fedora).
- Contras: WinX no es una distro tradicional; necesitamos compilar dentro de
  un monorepo unificado con multi-arch CI; spec-files añaden indirección.
- **Descartada**: no encaja con el modelo monorepo + mkosi de WinX.

## Consecuencias

### Positivas

- Cualquier release WinX es **rebuildable años después** con un solo
  `make iso ARCH=<arch> RELEASE=v1.0` consumiendo el lockfile.
- Detección temprana de conflictos (semanal) en vez de tardía (release).
- Reducción de divergencia: parches `[upstream-candidate]` salen de WinX.
- Telemetría introducida upstream **no** se cuela silenciosamente.
- Onboarding más rápido de nuevos forks: existe template estándar.

### Negativas / riesgos

- Carga inicial: hay que migrar los forks existentes (Linux, glibc, Wine, Bun,
  ReactOS applets) al layout estándar y rellenar `UPSTREAM.md` + `OWNERS`.
- CI semanal por fork consume runners; mitigar con runners self-hosted.
- Falsos positivos en detección de telemetría → auditoría humana ocasional.
- Forks Tier 4 (LibreOffice, Firefox) son enormes; rebase puede tardar horas
  → CI debe permitir builds asíncronos.

### Acciones derivadas

- [ ] Crear `docs/11_UpstreamSyncPolicy.md` (HECHO en mismo PR).
- [ ] Crear plantilla `tools/templates/fork-skeleton/` con layout estándar.
- [ ] Migrar `kernel/linux-fork/` al layout estándar (rellenar UPSTREAM.md, OWNERS).
- [ ] Migrar `subsystems/winx-libc/` al layout estándar.
- [ ] Migrar `subsystems/win32/` al layout estándar.
- [ ] Migrar `apps/winx-jr/` al layout estándar.
- [ ] Implementar workflow CI `upstream-sync-dry-run` (matrix por fork).
- [ ] Implementar workflow CI `upstream-divergence-report`.
- [ ] Implementar workflow CI `frozen-upstream-verify`.
- [ ] Implementar `scripts/rebase-upstream.sh` reutilizable.
- [ ] Implementar `scripts/freeze-upstream.sh` que produce `frozen-upstream.lock`.
- [ ] Implementar generador `release/v<X.Y>/upstream-lockfile.json` en pipeline.
- [ ] Añadir asserciones `tests/privacy/no-telemetry-<fork>.test` por fork.
- [ ] Documentar política en [.github/PROJECT-GUIDELINES.md §5 + §6](../../.github/PROJECT-GUIDELINES.md).
- [ ] Crear primer `release/v0.1/upstream-lockfile.json` cuando se publique v0.1.

## Verificación

- Build reproducible: `make iso ARCH=x86_64` ejecutado en 2 runners
  independientes consumiendo `release/v1.0/upstream-lockfile.json` produce
  ISOs con hash idéntico (verificado con `diffoscope`).
- `upstream-sync-dry-run` corre los lunes y publica al menos un PR draft o
  issue por fork con upstream nuevo.
- Para cada fork existe `UPSTREAM.md` + `OWNERS` + `frozen-upstream.lock`
  (validado por job `frozen-upstream-verify`).
- Para cada patch existe header con clasificación válida (validado por
  `tools/lint-patches.py`).
- Ningún fork queda > 6 meses sin intento de rebase en CI.
- Test de privacidad: instalar simbolo `telemetry_init` en upstream simulado
  → CI lo detecta y bloquea merge.

## Referencias

- Documentos: [11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md),
  [06_Fuentes_OSS.md](../06_Fuentes_OSS.md),
  [16_Estructura_Repositorio.md](../Estructura_WinX_SRC.md)
- ADRs relacionados: ADR-0003 (privacidad), ADR-0009 (Linux fork strategy),
  ADR-0035 (winx-jr / Bun), ADR-0045 (reproducible builds), ADR-0004 (licencias OSI)
- Inspiraciones externas: Debian Source Format 3.0 (quilt),
  Yocto layer recipes, Chromium's `DEPS` lockfile.
