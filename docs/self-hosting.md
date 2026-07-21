<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 WinX OS Project Contributors -->

# Self-hosting progresivo — plan y sonda (ADR-0006)

> WinX OS adopta **self-hosting progresivo**: capacidad de construirse a sí mismo.
> Es un objetivo **post-v1.0** por stages (ADR-0006). El build de referencia hoy
> ocurre en WSL Ubuntu / runners Linux; este documento traza el camino y la sonda
> que mide la preparación.
>
> **Build-gated**: los stages 1–2 exigen un **toolchain nativo WinX** (clang/cargo/
> cmake/ninja + kbuild/llvm-mingw/zig sobre WinX) que no se puede construir fuera de
> una instalación WinX. La sonda `tools/self-hosting/check-self-hosting.py` audita
> qué falta en un host dado (no compila).

## Stages (ADR-0006)

| Stage | Meta | Herramientas | Estado |
| --- | --- | --- | --- |
| **0** | Apps `.wxapp` sobre WinX (v0.5) | `winx-jr` + `winx-devkit-apps` (Bun) | ⏳ depende de winx-jr v1.0 |
| **1** | Tier 1/2/3 sobre WinX (v1.0) | `winx-devkit-userspace` (clang/cargo/qt6/cmake/ninja) + `winx-devkit-iso` | ⏳ userspace; kernel aún cross |
| **2** | Tier 0 reproducible (post-v1.0) | Stage 1 + kbuild + llvm-mingw + zig; hash bit-identical | ⏳ post-v1.0 |

## Reglas vinculantes (aplican ya)

1. Toda spec Tier 1/2/3 nueva documenta cómo se construye sobre WinX (§7/§4).
2. `winx-devkit-*` es el **único** canal de self-hosting.
3. El formato `.wxpkg` incluye `[build_depends]` **obligatorio** para paquetes con
   build local. La sonda lo audita (Regla 3).
4. Cada stage tiene un CI gate bloqueante `verify-reproducible-self-hosted`
   (bit-identical vs. build Linux de referencia).
5. Multi-arch obligatorio: cada stage en x86_64 **y** aarch64 (ADR-0002).
6. Caché Tier 0 (ADR-0012) reutilizada: el runner WinX consume `winx-tier0-*.tar.zst`
   firmado sin reconstruir el kernel (excepto Stage 2).

## Sonda de preparación

`tools/self-hosting/check-self-hosting.py` (advisory; alimenta el gate de la Regla 4):

```sh
python tools/self-hosting/check-self-hosting.py --stage all      # informe legible
python tools/self-hosting/check-self-hosting.py --stage 1 --json # para CI
python tools/self-hosting/check-self-hosting.py --selftest        # autovalidación
```

Comprueba: (a) presencia de las herramientas de cada stage en el host, (b) que los
manifests `.wxpkg` con build local declaren `[build_depends]` (Regla 3). `exit 0`
si el stage está listo; `exit 1` si falta algo.

## CI

Añadir un job **advisory** que corra `--selftest` (siempre) y `--stage 0` en el
runner estándar; cuando exista el runner WinX, promoverlo a
`verify-reproducible-self-hosted` bloqueante por stage (Regla 4).

## Referencias

- ADR-0006 (self-hosting), ADR-0002 (multi-arch), ADR-0012 (caché Tier 0),
  ADR-0045 (reproducible + firma), `specs/winx-devkit.md`, `specs/wxpkg-format.md`.
