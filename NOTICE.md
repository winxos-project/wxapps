# NOTICE — WinX OS

WinX OS
Copyright (c) 2026 WinX OS Project Contributors

This product is licensed under the **MIT License** (see [LICENSE](LICENSE)).

## Política de dependencias (ADR-0004)

WinX OS solo incorpora componentes de terceros bajo licencias **aprobadas por la
OSI** (Open Source Initiative). No se admiten dependencias con licencias
propietarias, "source-available" no-OSI, ni cláusulas que restrinjan el uso,
estudio, modificación o redistribución. Cada componente upstream se ancla por SHA
en [`toolchain/upstream-pins.lock`](toolchain/upstream-pins.lock).

La verificación de esta política es un **gate de CI** obligatorio
([`.github/workflows/lint.yml`](.github/workflows/lint.yml), job `licenses`), que
ejecuta [`tools/lint/check-licenses.py`](tools/lint/check-licenses.py) contra el
fichero de atribuciones.

## Atribuciones de terceros

Las atribuciones completas exigidas por las licencias de los componentes upstream
incorporados a WinX OS (con SHA del pin, URL, SPDX y texto literal de licencia)
se encuentran en:

- [**THIRD-PARTY-NOTICES.md**](THIRD-PARTY-NOTICES.md) — generado de forma
  determinista por [`tools/gen-third-party-notices.py`](tools/gen-third-party-notices.py)
  desde `upstream-pins.lock` y los ficheros `LICENSE`/`COPYING` de cada
  `repos/<slug>/`.

Componentes destacados (lista no exhaustiva; ver THIRD-PARTY-NOTICES.md para el
conjunto completo y los textos): el kernel Linux (`GPL-2.0-only`), Wine
(`LGPL-2.1-or-later`), minisign (`ISC`), llama.cpp / whisper.cpp / bun (`MIT`),
DXVK (`Zlib`), Piper (`GPL-3.0-or-later`).

Los componentes de categoría `reference` (empaquetados como addons `.wxpkg`
Tier 4) llevan su propia atribución en el paquete correspondiente y no se listan
aquí (ver ADR-0058).
