# Directrices del Proyecto — Proyecto WinX

> Este archivo es la fuente de verdad para **cualquier agente IA o desarrollador** (humano o automatizado) que contribuya al repositorio WinX. Léelo completo antes de la primera contribución y revísalo periódicamente.

---

## 1. Contexto del proyecto

**WinX** es un sistema operativo de escritorio profesional construido con tres tecnologías:

1. **Kernel Linux 6.12 LTS** parcheado (base estable, drivers, scheduler, networking).
2. **WinX-NT**: subsistema NT propio clean-room (PM, MM, IO, OB, RM, SRM) basado en ReactOS, que aporta semántica NT y syscalls Windows-compatibles.
3. **Wine 9.x forkeado** como capa Win32 → WinX-NT, permitiendo ejecutar apps Windows nativamente.

**Objetivos no negociables**:

- Privacidad total: cero telemetría, inferencia LLM 100% local, firewall deny-all.
- Multi-arquitectura desde el día uno: **x86-64 (Intel/AMD)** + **ARM64 (aarch64)**.
- Reproducible builds verificables (mkosi + SOURCE_DATE_EPOCH).
- ABI estable a partir de v1.0.

**Documentación de referencia obligatoria** (leer antes de tocar código):

- [README.md](../README.md) — overview
- [01_Arquitectura_Kernel.md](../docs/01_Arquitectura_Kernel.md) — Tier 0
- [02_Sistema_Base.md](../docs/02_Sistema_Base.md) — Tier 1
- [03_Desktop_y_Servicios.md](../docs/03_Desktop_y_Servicios.md) — Tier 2+3
- [04_Aplicaciones_Addons.md](../docs/04_Aplicaciones_Addons.md) — Tier 4
- [05_ISO_v1_MVP.md](../docs/05_ISO_v1_MVP.md) — scope v1.0 y roadmap
- [06_Fuentes_OSS.md](../docs/06_Fuentes_OSS.md) — dependencias OSS
- [07_WinX_StoreAndUpdate.md](../docs/07_WinX_StoreAndUpdate.md) — backend Store Server + System Update Server (VPS Ubuntu)
- [08_InterWinX_com.md](../docs/08_InterWinX_com.md) — JarWinX Mesh (federación entre equipos WinX)
- [09_JarWinX_Server.md](../docs/09_JarWinX_Server.md) — JarWinX Server (acceso remoto vía navegador)
- [10_Catalogo_Servicios.md](../docs/10_Catalogo_Servicios.md) — catálogo canónico de componentes
- [11_UpstreamSyncPolicy.md](../docs/11_UpstreamSyncPolicy.md) — política de sync con upstream OSS
- [12_FileSystem.md](../docs/12_FileSystem.md) — layout FS, namespace virtual, NT mapping
- [Estructura_WinX_SRC.md](../docs/Estructura_WinX_SRC.md) — scaffolding del repositorio
- [decisions/](../docs/decisions/) — ADRs (decisiones arquitectónicas)

---

## 2. Modelo de tiers — REGLA DE ORO

WinX está estrictamente separado en 4 tiers. **Esta separación nunca se rompe**:

| Tier                                                                                                                                                                                                                                                                                                                                                                                                                                           | Contenido                                               | Regla                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| **0 KERNEL**                                                                                                                                                                                                                                                                                                                                                                                                                                   | Linux + WinX-NT + HAL + AKI                             | Ring 0. C/Rust. Solo dependencias kernel-space. |
| **1 SISTEMA BASE**                                                                                                                                                                                                                                                                                                                                                                                                                             | ntdll, DLLs Win32, csrss, winxos-init, libc, cmd, pkg     | Userspace mínimo. **No** asume GUI.             |
| **2 DESKTOP**                                                                                                                                                                                                                                                                                                                                                                                                                                  | Compositor, Settings, Explorer, Terminal, Applets       | GUI esencial. **No** asume servicios IA.        |
| **3 SERVICIOS**                                                                                                                                                                                                                                                                                                                                                                                                                                | JarWinX Shell, Speech, JS Runtime, Firewall GUI, JarWinX Meet | Daemons opcionales. No bloquean boot.           |
| **4 ADDONS**                                                                                                                                                                                                                                                                                                                                                                                                                                   | VSCodium, LibreOffice, JarWinX Tweaks, etc.                | `.wxpkg` instalables. Fuera de ISO base.        |
| **Infraestructura externa (no es un tier WinX)**: el backend del Store Server y el System Update Server viven en repos hermanos (`winx-store-server`, `winx-update-server`) desplegados en VPS Ubuntu. Ver [07_WinX_StoreAndUpdate.md](../docs/07_WinX_StoreAndUpdate.md). Las APIs que exponen son **contratos congelados v1** (OpenAPI 3.1) y los clientes Tier 1/Tier 3 (`winxos-pkg`, `winxos-update`, `winxos-store`) deben respetar esos contratos. |                                                         |                                                 |
| **Antes de añadir un componente, identifica su tier**. Si dudas → pregunta o documéntalo y propón en PR.                                                                                                                                                                                                                                                                                                                                       |                                                         |                                                 |

**Violaciones prohibidas**:

- Tier 0 NO depende de Tier 1+.
- Tier 1 NO requiere GUI.
- Tier 2 NO requiere Ollama/Speech/JS Runtime.
- Tier 3 NO bloquea el arranque.
- Tier 4 NO entra en la ISO base.

---

## 3. Estándares de código

### 3.1 Lenguajes por tier

| Tier / Componente                     | Lenguaje           | Estándar                | Toolchain                     |
| ------------------------------------- | ------------------ | ----------------------- | ----------------------------- |
| Kernel C                              | C                  | C11                     | GCC 13 + Clang 18             |
| Subsistemas NT (C++)                  | C++                | C++20                   | Clang/LLVM 18                 |
| AKI / MCP Broker                      | Rust               | edition 2021, MSRV 1.79 | cargo                         |
| winxos-init / winxos-pkg / winxos-installer | Rust               | edition 2021, MSRV 1.79 | cargo                         |
| winxos-services (SCM)                   | Rust               | edition 2021, MSRV 1.79 | cargo                         |
| Tier 2 apps GUI (panel, launcher, files, settings, taskmgr, applets, welcome) | TypeScript | React 18 + MUI v6 + TS strict (ADR-0032) | bun + biome + tsc; runtime `winx-jr` + WPE WebKit |
| Tier 2 hosts nativos (winx-panel/host, layer-shell wrappers) | Rust | edition 2021, MSRV 1.79 | cargo                         |
| Terminal Tier 2 (`jarwinx-console`)     | C                  | C11 (fork de `foot`)    | meson + ninja                 |
| WinX-JR (Bun fork)                    | Rust + Zig + C++   | Bun upstream toolchain  | llvm-mingw + zig 0.13 + cargo |
| Apps `.wxapp`                         | TypeScript         | ES2022 + TS strict      | bun                           |
| Scripts **dev-host** (Windows 11)     | PowerShell 7+      | PSScriptAnalyzer        | pwsh                          |
| Scripts **in-target** (Linux runtime) | Bash + Python 3.12 | shellcheck + black      | —                             |

### 3.2 Estilo

- **C**: kernel coding style (kernel.org docs). 8-space tabs.
- **C++**: Google C++ Style con excepciones documentadas. clang-format.
- **Rust**: `rustfmt` con config del repo. `clippy --deny warnings` obligatorio en CI.
- **TypeScript**: `biome` (fork @winxos/biome-config). `tsc --strict`.
- **PowerShell**: PowerShell 7+ (cross-platform `pwsh`), `Set-StrictMode -Version Latest`, `$ErrorActionPreference = 'Stop'`, verbos aprobados (`Get-Verb`), parámetros con `[CmdletBinding()]` y tipos explícitos. Validar con `Invoke-ScriptAnalyzer` antes de PR.
- **Bash**: solo para scripts que se ejecutan dentro del rootfs Linux (mkosi, systemd units, hooks de paquete). `set -euo pipefail` obligatorio. Validar con `shellcheck`.
- **Markdown**: línea 100 cols, sin trailing whitespace, links relativos.

### 3.3 Comentarios y docs en código

- Documentar funciones públicas con `///` (Rust) o Doxygen `/** */` (C/C++).
- Justificar `unsafe` (Rust) con bloque `// SAFETY:` obligatorio.
- TODO/FIXME llevan handle: `// TODO(@usuario): ...`.

### 3.4 Entorno de desarrollo de referencia

- **Host de desarrollo oficial**: **Windows 11** (x86-64 o ARM64) con:
  - **PowerShell 7+** (`pwsh`) como shell por defecto para scripts del desarrollador en `toolchain/scripts/*.ps1`, `tools/*.ps1`, hooks locales.
  - **WSL2** (Ubuntu 24.04 LTS o Debian 13) para builds Linux nativos (`make`, `mkosi`, `cargo --target *-linux-gnu`).
  - **Git for Windows** para operaciones VCS desde PowerShell.
  - **Docker Desktop / Podman Desktop** opcional para builds aislados.
- **CI/runners**: Linux (Ubuntu 24.04 LTS) para builds reproducibles y firma. Los scripts de CI son **bash**, no PowerShell.
- **Regla de oro de scripting**:
  - Si el script lo ejecuta el **desarrollador** desde su host (clonar repos, lanzar builds locales, generar inventarios, abrir QEMU): **PowerShell** (`*.ps1`).
  - Si el script vive **dentro** del rootfs WinX, de la ISO, de un paquete `.wxpkg`, de un systemd unit, de un hook de pkg, o se ejecuta dentro de WSL/contenedor Linux: **bash** (`*.sh`).
  - Cuando un mismo flujo necesita ambos, mantener ambas versiones (`clone-repos.ps1` + `clone-repos.sh`) con feature parity, documentadas en el README del directorio.

---

## 4. Multi-arquitectura — REQUISITO TRANSVERSAL

**Toda contribución debe compilar y pasar tests en x86-64 Y aarch64**.

### 4.1 Antes de hacer commit

- Compilar localmente (o en CI) para ambos targets: `make all ARCH=x86_64` + `make all ARCH=aarch64`.
- Tests pasan en QEMU para ambas arch.
- Sin asunciones de endianness, tamaño de puntero (`sizeof(void*)`), ABI específica.
- Para código ASM: implementar ambos `x86_64/` y `aarch64/`, o documentar por qué no aplica.

### 4.2 Triplets oficiales

```
x86_64-winx-linux-gnu
aarch64-winx-linux-gnu
x86_64-winx-pe        # apps Win32 nativas WinX
aarch64-winx-pe       # apps Win32 nativas WinX (ARM)
```

### 4.3 Sin merge si rompe arch

CI bloquea merge si:

- Build falla en cualquiera de las dos arch.
- Tests pasan en una arch y fallan en otra.
- Hash reproducible-build difiere entre dos ejecuciones independientes.

---

## 5. Privacidad — REGLA CRÍTICA

- **Prohibido** añadir cualquier endpoint de telemetría, analytics, crash reporting remoto, A/B testing.
- **Prohibido** generar o transmitir HWID, UUID hardware, MAC, IMEI fuera del host.
- **Prohibido** dependencias que requieran cuenta cloud para funcionar (Google, MS, GitHub, etc.).
- **Obligatorio** todo binario respeta `WINX_TELEMETRY=OFF` (build-time).
- **Obligatorio** llamadas de red salientes solo whitelisted; nuevas requieren PR review explícito.
- **Auditoría tcpdump** en CI por release: cero bytes egress no autorizados.

Si un fork upstream introduce telemetría, el fork WinX la **elimina** y mantiene el parche.

---

## 6. Licencias

### 6.1 Código WinX original

- Licencia: **MIT** (ver [LICENSE](../LICENSE)).

- Header en cada archivo nuevo:
  
  ```
  // SPDX-License-Identifier: MIT
  // Copyright (c) 2026 WinX OS Project Contributors
  ```

### 6.2 Forks

- Mantener headers originales.
- Modificaciones a copyleft (Linux/Wine/ReactOS/glibc) heredan licencia upstream.
- Nuevos archivos en forks: dual MIT + licencia upstream cuando sea compatible.

### 6.3 Prohibido añadir

- Código bajo licencias **no OSI-approved**.
- Código con cláusulas "non-commercial".
- Código bajo GPL/AGPL en componentes Tier 0 kernel-space (afectaría binario kernel).
- Código bajo CLA exclusivos (Microsoft CLA, Oracle CLA).

### 6.4 LGPL link dinámico

JavaScriptCore (LGPL 2.1) y cualquier otro LGPL debe enlazarse **dinámicamente**. Empaquetado como `.wxpkg` separado.

---

## 7. Estructura del repositorio

Ver [Estructura_WinX_SRC.md](../docs/Estructura_WinX_SRC.md) para layout completo.

Resumen:

```
winx/
├── kernel/              # Tier 0
├── subsystems/          # Tier 1 (ntdll, win32 dlls, csrss, init, libc, services)
├── apps/                # Tier 2 + Tier 3
├── addons/              # manifests Tier 4 (no código upstream completo)
├── toolchain/           # cross-compile, mkosi configs, build scripts
├── packages/            # repo .wxpkg local
├── tests/               # tests integración multi-arch
├── docs/                # documentación técnica
└── .github/             # CI/CD, instructions
```

---

## 8. Workflow de contribución

### 8.1 Para agentes IA

1. **Leer** este archivo + el doc del tier afectado + Estructura_WinX_SRC.md.
2. **Identificar tier** del componente a tocar.
3. **Crear rama** `agent/<nombre>/<tier>-<descripcion-corta>`.
4. **Cambios mínimos**: no refactorizar fuera del scope del task.
5. **Tests** obligatorios: si tocas Tier 0/1, tests unit + QEMU integration. Si Tier 2/3, tests UI/headless.
6. **Multi-arch CI** debe pasar antes de PR.
7. **PR description**: rellenar template completo (incluir tier, arquitecturas testeadas, riesgo privacidad).

### 8.2 Para humanos

Igual que agentes IA + revisar PRs de agentes con escrutinio extra (especialmente cambios en Tier 0).

### 8.3 Tareas que NO debe hacer un agente sin aprobación humana

- Cambios en `kernel/winx-nt/syscalls.def` (ABI freeze v1.0).
- Cambios en `kernel/aki/` (superficie MCP del kernel).
- Cambios en política de privacidad o telemetría.
- Añadir nueva dependencia OSS (requiere PR review + actualización [06_Fuentes_OSS.md](../docs/06_Fuentes_OSS.md)).
- Cambios en `LICENSE` o headers SPDX.
- Bump de versión de release.
- Cambios estructurales en docs (`README.md`, `01_*` a `07_*`, `Estructura_WinX_SRC.md`).
- Cambios en contratos `openapi/store.v1.yaml` u `openapi/update.v1.yaml` (ABI cliente/servidor).
- Cambios en esquema de URLs publicas (`store.winxos.eu`, `update.winxos.eu`, `cdn.*`, `keys.winxos.eu`).

Cuando encuentres una tarea que requiere aprobacion, interrumpe al humano y solicita si debes continuar o no. Pero no retrases tareas por no haber solicitado la aprobacion, simplemente pregunta y espera antes de adelantar la tarea siguiente.

---

## 9. Convenciones de commits

Formato: **Conventional Commits** + tier prefix.

```
<tipo>(tier<N>/<componente>): <descripción corta>

<body opcional>

Refs: #<issue>
Tested-on: x86_64, aarch64
```

Tipos: `feat`, `fix`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `perf`, `revert`.

Ejemplos:

```
feat(tier0/aki): añadir tool MCP fs.search

fix(tier1/ntdll): corregir alignment TEB en aarch64

docs(tier3/winx-jr): documentar API @winxos/desktop

feat(infra/store): añadir endpoint /v1/publishers/{id}

fix(infra/update): corregir validacion de manifest minisign
```

Prefijos de tier validos: `tier0`, `tier1`, `tier2`, `tier3`, `tier4`, `infra/store`, `infra/update`, `infra/cdn`.

---

## 10. Política de tests

| Tier        | Test mínimo obligatorio                                                 |
| ----------- | ----------------------------------------------------------------------- |
| 0 Kernel    | gtest unit + boot QEMU x86-64 + aarch64 + KASAN/UBSAN                   |
| 1 Base      | gtest unit + cmd.exe shell smoke + winxos-pkg install/remove              |
| 2 Desktop   | Qt Test + screenshot regression (perceptualdiff)                        |
| 3 Servicios | Integración: JarWinX Shell responde, Speech STT round-trip, JS hello.wxapp |
| 4 Addons    | Smoke test instalación + lanzamiento                                    |
| ISO         | **`make vbox-test ARCH=x86_64 ISO=...`** (acceptance host dev, VirtualBox CLI) + `make qemu-test ARCH=aarch64` (VBox no soporta guest ARM en hosts x86; ver ADR-0013) |

CI obligatorio:

- `cargo test --target x86_64-unknown-linux-gnu` y `--target aarch64-unknown-linux-gnu`
- `make test ARCH=x86_64` y `make test ARCH=aarch64`
- `mkosi build` reproducible: hash idéntico en 2 runners distintos.
- Cada ISO firmada antes de release debe pasar `vbox-test` (x86_64) y `qemu-test` (ambas arch).

---

## 11. Comunicación entre agentes

Cuando varios agentes trabajan en paralelo:

- **Locks por componente**: usa labels en issues (`tier1/ntdll`, `tier3/speech`) para reservar.
- **Estados visibles**: marca PR como draft mientras trabajas; ready-for-review cuando termines.
- **Conflictos de diseño**: abrir issue tipo `design-discussion` antes de codear.
- **Memoria compartida**: usa `docs/decisions/` (ADRs) para decisiones arquitectónicas.

Formato ADR:

```
docs/decisions/ADR-NNNN-titulo-corto.md

# ADR-NNNN: Título
- Estado: propuesto | aceptado | rechazado | superseded
- Tier afectado: 0 | 1 | 2 | 3 | 4
- Autores: @agente1, @agente2
- Fecha: YYYY-MM-DD

## Contexto
...

## Decisión
...

## Consecuencias
...
```

---

## 12. Anti-patrones a evitar

| Anti-patrón                                 | Por qué prohibido | Alternativa                                      |
| ------------------------------------------- | ----------------- | ------------------------------------------------ |
| Añadir dependencia Tier 0 → Tier 1+         | Rompe boot mínimo | Re-implementar en Tier 0 o mover lógica a Tier 1 |
| Suponer x86-64 sin condicional              | Rompe ARM64       | `#ifdef __x86_64__` + impl ARM correspondiente   |
| Llamadas red sin whitelist                  | Viola privacidad  | Auditar, justificar, añadir a whitelist + docs   |
| `unsafe` Rust sin SAFETY comment            | Inseguro          | Documentar invariantes o usar safe API           |
| Hardcodear paths POSIX en código Win32      | Rompe mapping NT  | Usar API NT y resolver via Tier 1 mapper         |
| Tests solo en una arch                      | Inadmisible en CI | Tests deben pasar en ambas                       |
| Forks divergentes sin upstream sync         | Deuda técnica     | Documentar parches, intentar upstreamear         |
| Crear "ayudantes" o "wrappers" innecesarios | Sobre-ingeniería  | Implementar lo mínimo necesario al scope         |

---

## 13. Recursos para agentes

- **Build local rápido**: `make iso-x86_64-minimal && make iso-aarch64-minimal` (~10 min cada uno con caché).
- **QEMU test**: `make qemu-test ARCH=x86_64` / `make qemu-test ARCH=aarch64`.
- **VirtualBox test (ISO acceptance, x86_64 only)**: `make vbox-test ARCH=x86_64 ISO=out/winx-minimal-x86_64.iso` o directamente `pwsh ./toolchain/scripts/vbox-test.ps1 -Iso ./out/winx-minimal-x86_64.iso`. Para ARM64 usa siempre QEMU. Ver ADR-0013.
- **Lint completo**: `make lint` corre clippy + clang-tidy + shellcheck + biome.
- **Docs locales**: `mdbook serve docs/`.
- **Decisiones previas**: `docs/decisions/` (ADRs).
- **Issues abiertos por tier**: filtrar por label `tier0|tier1|tier2|tier3|tier4`.

---

## 14. Idioma

- **Documentación arquitectónica** (`README.md`, `01_*` a `06_*`, `Estructura_WinX_SRC.md`, ADRs): **Español**.
- **Comentarios en código**: **Inglés** (alineado con upstream Linux/Wine/Rust).
- **Mensajes de commit**: **Inglés**.
- **Issues y PRs**: cualquiera de los dos, preferible inglés para colaboración upstream.
- **Mensajes UI WinX**: i18n desde día uno; locales `es_ES` y `en_US` como mínimo en v1.0.

---

## 15. Contacto y escalación

- Decisiones arquitectónicas: abrir issue `design-discussion`, ping @core-team.
- Bugs de seguridad: NO abrir issue público. Email security@winx (configurar en v0.1).
- Bloqueos de agente: comentar en el issue del task con label `blocked` + razón.

---

**Última actualización**: 18 de mayo de 2026
**Versión de instrucciones**: 1.0
