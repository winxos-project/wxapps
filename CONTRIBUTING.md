# Contribuir a WinX

Gracias por interesarte en WinX. Antes de empezar:

1. Lee [README.md](README.md), el doc del tier que vas a tocar (`01_*..08_*.md`) y `.github/PROJECT-GUIDELINES.md`.
2. Consulta el [ROADMAP_FINAL](ROADMAP_FINAL.md) y el [PROGRESS](PROGRESS.md) actual.
3. Verifica las [ADRs](docs/decisions/README.md) relacionadas.

## Quickstart (host Windows 11 + pwsh 7+)

```powershell
# 1. Clonar
git clone https://github.com/winx-os/winx.git
cd winx

# 2. Diagnosticar entorno
pwsh ./toolchain/scripts/bootstrap.ps1

# 3. (Opcional) clonar upstream `development` — Fase 2 en adelante
#    Por defecto se clonan COMPLETOS (depth=0): los repos `development` los
#    vamos a forkear/parchar y necesitamos el historial completo.
pwsh ./toolchain/scripts/clone-repos.ps1 -Jobs 8

# 4. Ver targets de build
make help

# 5. Lint local antes de PR
make lint
```

## Quickstart (Linux / WSL2)

```bash
git clone https://github.com/winx-os/winx.git && cd winx
bash toolchain/scripts/bootstrap.sh
make help
make lint
```

## Convenciones imprescindibles

| Tema             | Regla                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------- |
| **Idioma**       | Docs en **español**, código y commits en **inglés**.                                   |
| **Commits**      | [Conventional Commits](https://www.conventionalcommits.org/) + tier prefix (ver `.github/PROJECT-GUIDELINES.md` §9). |
| **Multi-arch**   | Toda contribución a Tier 0..3 compila y testea en x86_64 **y** aarch64.                |
| **Privacidad**   | Nuevos endpoints de red **prohibidos** sin PR review explícito.                        |
| **Licencia**     | MIT para código WinX original. Headers SPDX en cada archivo nuevo.                     |
| **Tier boundary**| Tier 0 no depende de Tier 1+; Tier 1 no requiere GUI; etc.                             |
| **Reproducibilidad** | No introducir timestamps no-deterministas; respetar `SOURCE_DATE_EPOCH`.           |

## Workflow de PR

1. Crea una rama: `feat/tier<N>/<descripcion>` o `agent/<nombre>/<tier>-<descripcion>` (agentes IA).
2. Implementa con cambios **mínimos al scope**.
3. `make lint` y tests locales en verde.
4. Push y abre PR usando la plantilla.
5. Espera revisión de CODEOWNERS aplicables.

## ¿Eres un agente IA?

Lee `.github/PROJECT-GUIDELINES.md` **completo** antes de hacer cualquier cambio. En particular:

- §2 — modelo de tiers.
- §4 — multi-arch obligatorio.
- §5 — privacidad.
- §8.3 — tareas que **NO debes hacer sin aprobación humana**.
- §12 — anti-patrones.

## Reportar bugs

Issue público para bugs funcionales. Para vulnerabilidades de seguridad ver [SECURITY.md](SECURITY.md).

## Código de conducta

WinX adopta el [Contributor Covenant 2.1](https://www.contributor-covenant.org/version/2/1/code_of_conduct/). Comportamiento abusivo → ban inmediato.
