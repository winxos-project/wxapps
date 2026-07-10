# Spec — `winx-git`

> **Estado**: borrador v0.1
> **Tier**: 2 (app de desarrollo) + 0 (tools AKI)
> **Owner**: equipo apps nativas
> **ADR**: [../decisions/ADR-0082-winx-git-gui.md](../decisions/ADR-0082-winx-git-gui.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

GUI Git nativa sobre **libgit2** (`git2-rs`). El CLI `git` upstream se mantiene; se
reescribe la experiencia gráfica e integra con el modo Coder de JarWinX Shell
(ADR-0075). Ver [NATIVIZACION.md §3.2](../NATIVIZACION.md).

---

## 1. Identidad

- Nombre canónico: `winx-git` (kebab) · `WinX Git` (UI) · `winx_git` (código).
- Lenguaje: **Rust** (núcleo `git2-rs`) + **TypeScript** (UI `.wxapp` React+MUI).
- Origen: **propio** (MIT); enlaza `libgit2` (GPL-2.0-with-linking-exception → enlazable).
- Posición: app Tier 2 sobre `winx-jr`; núcleo Rust como sidecar.

## 2. Responsabilidades

- **Hace**: estado del repo, diff, stage/unstage, commit, branch, merge, log/grafo, remotes (fetch/pull/push), stash.
- **No hace**: reimplementar git; operaciones avanzadas no cubiertas (rebase interactivo, filter-repo) → delega en el CLI `git`.

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Tools AKI `git.status` / `git.diff` / `git.commit` / `git.log` | estable v1 |
| Sidecar socket `/run/winx-jr/winx-git.sock` | privado |
| Manifest `.wxapp` (`permissions: ["fs.read:<repo>", "fs.write:<repo>", "aki"]`) | estable v1 |
| Repositorios Git estándar (`.git`) | externo, estable |

## 4. Dependencias

- **Runtime**: `winx-jr`, `winxos-compositor`, `aki`. Integra con `winx-code` (futuro) y el modo Coder de JarWinX Shell (ADR-0075). CLI `git` como fallback.
- **Build**: `winx-devkit-userspace`, Rust 1.79, crate `git2` (libgit2), OpenSSL/`rustls` para transporte.
- **Conflictos**: ninguno (coexiste con el addon `git`).

## 5. Configuración

- Usa la configuración Git del usuario (`~/.gitconfig`); no duplica estado.
- `~/.config/winx-git/ui.toml`: preferencias de UI (tema de diff, repos recientes).

## 6. Privacidad y seguridad

- **Telemetría: cero**.
- **Red saliente**: solo a los remotes Git declarados por el usuario (sujeta al Privacy Firewall).
- Credenciales vía el helper de credenciales del sistema / `winx-vault`; nunca en claro.
- Acciones de escritura (`git.commit`, push) auditadas vía AKI.

## 7. Empaquetado y build

- Formato: `.wxpkg` (UI `.wxapp` + sidecar Rust).
- Hash reproducible (ADR-0045): **sí**.
- Firma: `release.key` (minisign).
- Multi-arch: **x86_64 + aarch64** obligatorio.

## 8. Tests

- Integración: clonar, stage/commit/push sobre repo de prueba desde la GUI.
- Contrato: `git.diff` (AKI) == `git diff` (CLI) para el mismo estado.
- Operación no soportada en GUI → indica fallback al CLI sin corromper el repo.

## 9. Métricas de éxito

- `git.status` en repo de 10k ficheros < 500 ms (ventaja de libgit2 vs parseo de CLI).
- El modo Coder de JarWinX Shell opera el repo vía tools `git.*`.

## 10. Gaps / roadmap

- **v0.1**: status/diff/stage/commit/log + tools `git.*`.
- **v0.5**: branch/merge/remotes/stash + grafo de commits.
- **v1.0**: integración con `winx-code`; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0082](../decisions/ADR-0082-winx-git-gui.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0075](../decisions/ADR-0075-jarwinx-shell-multimode-mcp-marketplace.md)
- Docs: [NATIVIZACION.md](../NATIVIZACION.md), [10_Catalogo_Servicios.md §11.8](../10_Catalogo_Servicios.md)
- `git2-rs` (binding de libgit2).
