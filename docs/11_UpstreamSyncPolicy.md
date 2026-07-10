# 11 — Upstream Sync Policy y mantenimiento de forks

> **Propósito**: garantizar que cada fork de software open source que WinX
> mantiene pueda **recompilarse aplicando los cambios upstream** de forma
> **predecible, reproducible y trazable**, sin acumular deuda técnica ni
> divergir hasta hacer imposible el merge.

## 0. TL;DR

- WinX mantiene **forks primarios** (Linux, glibc, Wine, Bun) y **forks
  secundarios** (Open-Shell, foot, ReactOS applets, opencode).
  wlroots se consume como **librería** pinned (no fork). JarWinX Files es
  **greenfield React+MUI** sobre `winx-jr` (ADR-0034) — no fork de Files Community.
- Cada fork sigue una **estructura estándar** (`upstream/` submódulo + `patches/`
  numerados + `scripts/rebase-upstream.sh` + `OWNERS`).
- **Cadencia explícita** de sync por fork; CI ejecuta el intento de rebase
  semanalmente y reporta conflictos.
- **Política de upstreaming**: parches portables se envían al upstream;
  WinX-specific se mantienen en el fork numerados.
- Cada release WinX **congela** las versiones de upstream (`SOURCE_DATE_EPOCH`
  + commit SHA en `frozen-upstream.lock`).
- Formalizado en [ADR-0005](decisions/ADR-0005-upstream-sync-policy.md).

---

## 1. Estructura estándar de un fork

Cualquier componente con código upstream sigue este layout dentro del repo
monolítico WinX:

```
<componente>/                        # ej: kernel/linux-fork/, subsystems/winx-libc/
├── upstream/                        # submódulo git apuntando al commit upstream pinned
├── patches/
│   ├── 0001-<descripcion-corta>.patch
│   ├── 0002-<descripcion-corta>.patch
│   ├── ...
│   └── series                       # orden explícito (quilt-style)
├── scripts/
│   ├── rebase-upstream.sh           # bump submódulo + reapply patches
│   ├── apply-patches.sh             # aplica patches/ sobre upstream/
│   └── verify-build.sh              # build + tests en x86_64 y aarch64
├── OWNERS                           # @maintainer-1, @maintainer-2
├── UPSTREAM.md                      # URL, licencia, cadencia, política upstreaming
└── frozen-upstream.lock             # commit SHA + version + fecha freeze para release
```

**Reglas**:

1. Los `patches/` están numerados con prefijo `NNNN-` (4 dígitos) y son
   **atómicos** (un cambio lógico por patch). Se aplican en orden de `series`.
2. Cada patch lleva header `From:`, `Subject:`, `Description:` con
   justificación, y etiqueta `[winx-specific]` o `[upstream-candidate]`.
3. `UPSTREAM.md` documenta: URL del repo upstream, licencia, versión pinned,
   cadencia de sync acordada, política de upstreaming, contactos.
4. `OWNERS` lista los mantenedores responsables del fork (mínimo 2).
5. `frozen-upstream.lock` se actualiza una vez por release y se incluye en
   el bundle reproducible.

---

## 2. Forks primarios — cadencia y SLA

| Fork | Ubicación | Cadencia rebase | Cadencia upstreaming | Owner | SLA conflictos |
| --- | --- | --- | --- | --- | --- |
| **Linux 6.18.1 LTS** | `kernel/linux-fork/` | Cada release LTS minor (~6 semanas) | Trimestral | @kernel-team | 72 h |
| **glibc 2.40** | `subsystems/winx-libc/` | Cada release upstream (~8 semanas) | Solo cambios genéricos | @runtime-team | 1 semana |
| **Wine 11** | `subsystems/<dll>/upstream/` (ntdll, kernel32, user32, gdi32, advapi32, msvcrt) | Cada release Wine estable (~2-4 semanas) | Continuo (auto-PR) | @win32-team | 1 semana |
| **Bun (winx-jr)** | `apps/winx-jr/` | Cada release estable (~2-4 semanas) | Solo cambios genéricos | @jr-team | 1 semana |

**SLA conflictos** = tiempo máximo desde detección de un conflicto de rebase
hasta que el equipo responsable propone resolución o documenta el bloqueo.

---

## 3. Forks secundarios — cadencia

| Fork | Ubicación | Cadencia rebase | Owner |
| --- | --- | --- | --- |
| wlroots (librería pinned) | `repos/wlroots/` (submódulo pinned, no fork) | Con cada release estable wlroots (~3 meses) | @desktop-team |
| Open-Shell → `winx-shell` | `apps/winx-shell/upstream/` | Cada release upstream | @desktop-team |
| xterm.js → `winx-terminal` | `apps/winx-terminal/` (vendored npm) | Trimestral | @desktop-team |
| jarwinx-files (greenfield) | `apps/jarwinx-files/` (no upstream/, diseño propio React+MUI sobre winx-jr) | N/A — añadir deps `@mui/*` y `winx-jr` on-demand | @desktop-team |
| ReactOS (cmd, applets) | `subsystems/winx-cmd/`, `apps/{notepad,calc,...}/` | Semestral o on-demand | @win32-team |
| opencode → `jarwinx-shell` | `apps/jarwinx-shell/upstream/` | Cada release upstream | @ai-team |
| VSCodium (Tier 4) | `packages/wxpkg/vscodium/` | Cada release upstream | @addons-team |

---

## 4. Procedimiento de rebase

```bash
# 1) Ejecutar desde la raíz del componente
cd kernel/linux-fork

# 2) Actualizar submódulo upstream al tag/commit objetivo
git -C upstream fetch --tags
git -C upstream checkout v6.18.1

# 3) Intentar reaplicar patches
./scripts/rebase-upstream.sh
#   - Itera patches/series en orden
#   - Si patch aplica limpio: continúa
#   - Si patch falla: deja conflict markers + entra en modo interactivo
#   - Si patch es ya upstream (3-way merge dice "nothing to do"):
#       lo mueve a patches/upstreamed/ y lo retira de series

# 4) Build + tests en ambas arquitecturas
./scripts/verify-build.sh
#   - ARCH=x86_64 make defconfig + winx-config + build
#   - ARCH=aarch64 make defconfig + winx-config + build
#   - Boot QEMU x86_64 hasta userspace
#   - Boot QEMU aarch64 hasta userspace

# 5) Actualizar lockfile y commit
./scripts/freeze-upstream.sh > frozen-upstream.lock
git add upstream patches frozen-upstream.lock
git commit -m "build(tier0/linux-fork): rebase to v6.18.1"
```

---

## 5. CI: jobs automatizados

### 5.1 Job `upstream-sync-dry-run` (semanal)

- Schedule: cada lunes 04:00 UTC.
- Por cada fork:
  1. `git -C upstream fetch`.
  2. Detecta nuevo tag estable.
  3. Crea rama temporal `auto/upstream-sync/<fork>-<tag>`.
  4. Ejecuta `scripts/rebase-upstream.sh` en modo no interactivo.
  5. Si éxito → ejecuta `verify-build.sh`. Si tests pasan → abre PR draft.
  6. Si conflicto → publica issue con label `upstream-conflict` + asigna a OWNERS.

### 5.2 Job `upstream-divergence-report` (mensual)

- Schedule: día 1 de cada mes.
- Genera reporte por fork:
  - Versión upstream actual vs. pinned WinX.
  - Número de commits upstream desde último rebase.
  - Número de patches WinX activos.
  - Patches marcados `[upstream-candidate]` aún sin enviar.
- Resultado: issue mensual `docs(infra): upstream divergence report YYYY-MM`.

### 5.3 Job `frozen-upstream-verify` (por PR)

- En cada PR que toque un fork, verifica:
  - `frozen-upstream.lock` no se modifica salvo que el PR sea explícitamente
    un rebase upstream.
  - El SHA del submódulo `upstream/` coincide con el declarado en
    `frozen-upstream.lock`.

---

## 6. Política de upstreaming

Para cada patch en `patches/`, el header debe declarar uno de:

- `[upstream-candidate]`: el cambio es **portable** y debería enviarse upstream.
  El owner del fork tiene el compromiso de:
  1. Enviarlo al upstream en máximo **2 sprints** desde su creación.
  2. Trackear el estado en `patches/UPSTREAMING.md`.
  3. Cuando el upstream lo acepte, mover a `patches/upstreamed/`.
- `[winx-specific]`: el cambio es **específico de WinX** (targets, paths,
  syscalls, removal de telemetría) y se mantiene indefinidamente en el fork.
- `[temporary]`: workaround temporal. Debe llevar fecha de expiración y
  acción de seguimiento (issue número).

---

## 7. Reproducibilidad y congelación por release

Cada release WinX (v0.1 → v1.0 → v1.x):

1. Congela en `frozen-upstream.lock` de cada componente:
   ```
   upstream_url = https://github.com/torvalds/linux
   upstream_ref = v6.18.1
   upstream_sha = a1b2c3d4...
   frozen_at    = 2026-08-15T12:00:00Z
   patches_sha  = sha256-of-patches-directory
   ```
2. Publica un agregado global `release/v1.0/upstream-lockfile.json`
   con todos los forks.
3. `SOURCE_DATE_EPOCH` se fija al `frozen_at` del release.
4. Cualquier rebuild del mismo release (incluso 5 años después) usando
   el lockfile produce binarios bit-identicos (validado con `diffoscope`).

---

## 8. Cuando upstream introduce telemetría

Caso documentado en [PROJECT-GUIDELINES §5](../.github/PROJECT-GUIDELINES.md):

> Si un fork upstream introduce telemetría, el fork WinX la **elimina** y
> mantiene el parche.

Procedimiento:

1. El job `upstream-sync-dry-run` detecta nuevos archivos / símbolos
   matcheando heurísticas (`analytics`, `telemetry`, `crash_report`, …).
2. Bloquea el rebase automático y abre issue `privacy-blocker`.
3. El equipo de privacidad audita el cambio y, si confirma telemetría:
   - Añade `patches/NNNN-disable-<feature>-telemetry.patch` marcado
     `[winx-specific]`.
   - Documenta en `UPSTREAM.md` el módulo upstream afectado.
   - Añade asserción a `tests/privacy/no-telemetry-<fork>.test`.

---

## 9. Cuando rebase resulta imposible

Si tras 2 sprints un fork no consigue rebasear (cambios upstream incompatibles
con la arquitectura WinX):

1. El OWNER abre ADR específico (ej. ADR-NNNN) explicando:
   - Qué cambió upstream.
   - Por qué no podemos adoptarlo.
   - Plan: fork divergente largo, reescritura clean-room, o cambio de upstream.
2. Mientras tanto, queda pinned en la última versión estable + parches
   de seguridad backporteados.
3. CI marca el fork como `divergent` en el reporte mensual.

---

## 10. Tabla resumen — estado v1.0 de cada fork

| Fork | Versión pinned | Cadencia | Owner | Estado |
| --- | --- | --- | --- | --- |
| Linux | 6.18.x LTS | 6 semanas | @kernel-team | activo |
| glibc | 2.40 | 8 semanas | @runtime-team | activo |
| Wine | 9.x | 2-4 semanas | @win32-team | activo |
| Bun (winx-jr) | upstream estable | 2-4 semanas | @jr-team | activo |
| wlroots (librería pinned) | upstream estable | trimestral | @desktop-team | planificado |
| Open-Shell | upstream estable | trimestral | @desktop-team | planificado |
| xterm.js (winx-terminal) | upstream estable | trimestral | @desktop-team | planificado |
| jarwinx-files (greenfield) | N/A | on-demand deps React+MUI | @desktop-team | planificado |
| opencode | upstream estable | mensual | @ai-team | planificado |
| ReactOS (cmd/applets) | upstream estable | semestral | @win32-team | planificado |

---

## 11. Referencias

- [ADR-0016: Upstream Sync Policy](decisions/ADR-0005-upstream-sync-policy.md) (formaliza este documento)
- [06 — Catálogo de Fuentes OSS](06_Fuentes_OSS.md)
- [Estructura_WinX_SRC.md](Estructura_WinX_SRC.md)
- [.github/PROJECT-GUIDELINES.md](../.github/PROJECT-GUIDELINES.md) (§5 privacidad, §6 licencias)
- [ADR-0004 Linux fork strategy](decisions/) · [ADR-0006 WinX-JR](decisions/) · [ADR-0007 reproducible builds](decisions/)

---

**Anterior**: [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) · **Documentos relacionados**: [01](01_Arquitectura_Kernel.md), [02](02_Sistema_Base.md), [06](06_Fuentes_OSS.md), [Estructura_WinX_SRC.md](Estructura_WinX_SRC.md)
