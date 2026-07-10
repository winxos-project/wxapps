# ADR-0082: `winx-git` — GUI Git nativa sobre libgit2

- **Estado**: aceptado
- **Tier afectado**: 2 (app de desarrollo)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [docs/NATIVIZACION.md §3.2](../NATIVIZACION.md)

---

## Contexto

El catálogo incluye Git (CLI, GPL) pero no ofrece GUI propia. Una GUI nativa mejora la
experiencia de desarrollo en WinXOS y puede integrarse con `winx-code` (ADR futuro) y
con JarWinX Shell (modo Coder, ADR-0075). **El CLI `git` se mantiene**; se nativiza la
GUI sobre la librería `libgit2` (licencia GPL-2.0-with-linking-exception → enlazable).

## Decisión

Se crea **`winx-git`** (🦀 P1):

- **Núcleo Rust** sobre **`git2-rs`** (binding de libgit2): estado, diff, stage,
  commit, branch, merge, log, remotes.
- **UI `.wxapp`** React+MUI+Glass con vista de diff y grafo de commits.
- **Integración**: tools AKI `git.status` / `git.diff` / `git.commit` para que el
  modo Coder de JarWinX Shell (ADR-0075) opere el repositorio.
- El CLI `git` upstream sigue disponible para operaciones avanzadas.

## Alternativas consideradas

### Alternativa A — Empaquetar una GUI Git de terceros (p. ej. GitKraken)
- Pros: madura.
- Contras: propietaria o sin integración WinXOS. **Descartada**.

### Alternativa B — Llamar al CLI `git` por subprocess (sin libgit2)
- Pros: simple.
- Contras: parseo frágil de salida; peor rendimiento en repos grandes.
- **Descartada** a favor de `git2-rs`; el CLI queda como fallback para casos no cubiertos.

## Consecuencias

### Positivas
- GUI propia integrada con `winx-code` y el modo Coder de la IA; Glass DS.

### Negativas / riesgos
- Cobertura de operaciones avanzadas (rebase interactivo, submódulos) → incremental;
  fallback al CLI.

### Acciones derivadas
- [ ] Núcleo `git2-rs` (status/diff/stage/commit/branch/merge/log/remotes).
- [ ] Tools AKI `git.*` para el modo Coder (ADR-0075).
- [ ] UI `.wxapp` (diff + grafo de commits).

## Verificación

- Clona, hace stage/commit/push sobre un repo de prueba desde la GUI.
- `git.diff` vía AKI devuelve el mismo diff que `git diff`.
- Operación no soportada en GUI → indica fallback al CLI sin corromper el repo.

## Referencias

- ADRs relacionados: ADR-0078, ADR-0075 (modo Coder), ADR-0004 (licencias)
