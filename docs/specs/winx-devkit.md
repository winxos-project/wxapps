# Spec — `winx-devkit-*` (metapaquetes de self-hosting)

> **Estado**: borrador inicial (v0.1 spec)
> **Ámbito**: Tier 4 (addons) — metapaquetes `.wxpkg` que materializan el Perfil F descrito en [../HOSTS.md](../HOSTS.md) §11.
> **Tracking**: gaps F1–F8 en [../PENDIENTES.md](../ROADMAP.md) §9.1.
> **No es ADR**: este documento describe **qué** se construye y **cómo**. La decisión de adoptar el modelo self-hosting está formalizada en [ADR-0006](../decisions/ADR-0006-winx-self-hosting.md) (aceptado, 2026-05-25).

---

## 1. Objetivo

Definir el conjunto canónico de metapaquetes `winx-devkit-*` que convierten una instalación WinX en un host de desarrollo capaz de construir partes (o la totalidad) de WinX, de forma progresiva por *stages*, manteniendo la regla inamovible de **reproducibilidad bit-a-bit** contra la build oficial Linux (Perfil A/E).

No se entrega un único paquete monolítico: cada stage es independiente, instalable a demanda con `winxos-pkg install winx-devkit-<nivel>`, y nunca forma parte de la ISO base (`winx-minimal`).

---

## 2. Resumen de metapaquetes

| Metapaquete | Stage | Tier | Propósito | Volumen aprox. (instalado) |
|---|---|---|---|---|
| `winx-devkit-apps` | 0 | 4 | Desarrollar y firmar apps `.wxapp` (TypeScript + Bun) | ~300 MB |
| `winx-devkit-userspace` | 1 | 4 | Compilar Tier 1/2/3 nativo (Rust, C/C++, TypeScript/React+MUI sobre `winx-jr`) y empaquetar `.wxpkg` | ~3.5 GB |
| `winx-devkit-iso` | 2 | 4 | Construir rootfs (`mkosi`), ISO híbrida UEFI+BIOS y firmar release | ~5 GB |
| `winx-devkit-ci` | 3 | 4 | Agente CI WinX-on-WinX (runner, cache client, libvirt) | ~6 GB |

**Reglas de composición**:

- `winx-devkit-userspace` declara `Depends: winx-devkit-apps (>= <ver>)`.
- `winx-devkit-iso` declara `Depends: winx-devkit-userspace (>= <ver>)`.
- `winx-devkit-ci` declara `Depends: winx-devkit-iso (>= <ver>)`.
- Ningún metapaquete trae binarios propios: solo `Depends:` sobre paquetes WinX nominales. Esto permite quitar/sustituir componentes individualmente.

---

## 3. Contenido detallado por metapaquete

> El catálogo de componentes (versión upstream, paquete WinX, origen) vive en [../HOSTS.md](../HOSTS.md) §11.2 y se replicará en [../06_Fuentes_OSS.md](../06_Fuentes_OSS.md) cuando se cierre F2. Esta sección es la **declaración de dependencias** del metapaquete.

### 3.1 `winx-devkit-apps` (Stage 0)

```
Package: winx-devkit-apps
Version: 0.1.0
Tier: 4
Architecture: any
Depends:
  winx-git           (>= 2.45),
  winx-git-lfs       (>= 3.5),
  winx-bun           (>= 1.1),
  winx-minisign      (>= 0.11),
  winx-shellcheck    (>= 0.10),
  winx-vscodium      (>= 1.90)     [opcional vía Recommends]
Recommends:
  winx-vscodium,
  winx-clangd,
  winx-rust-analyzer
Conflicts: —
Build-Depends-Stage: 0
Description:
  Herramientas mínimas para desarrollar, firmar y publicar
  aplicaciones WinX en formato .wxapp (TypeScript + Bun) sobre
  un sistema WinX. No incluye toolchain nativo.
```

### 3.2 `winx-devkit-userspace` (Stage 1)

```
Package: winx-devkit-userspace
Version: 0.1.0
Tier: 4
Architecture: any
Depends:
  winx-devkit-apps   (>= 0.1.0),
  winx-gcc           (>= 13.2),
  winx-llvm          (>= 18.1),
  winx-binutils      (>= 2.42),
  winx-rust          (>= 1.79),
  winx-zig           (>= 0.13),
  winx-glibc-dev     (>= <ver-rootfs>),
  winx-kernel-headers (>= <ver-kernel>),
  winx-nt-sdk        (>= 1.0),
  winx-make          (>= 4.4),
  winx-cmake         (>= 3.28),
  winx-ninja         (>= 1.11),
  winx-meson         (>= 1.4),
  winx-autotools     (>= 20240101),
  winx-pkg-config    (>= 0.29),
  winx-ccache        (>= 4.10),
  winx-sccache       (>= 0.8),
  winx-jr-dev        (>= 1.0),
  winx-openssl-dev   (>= 3.3),
  winx-python3       (>= 3.12),
  winx-perl          (>= 5.38)
Recommends:
  winx-gnupg,
  winx-qtcreator
Description:
  Toolchain completa para compilar Tier 1/2/3 sobre WinX:
  Rust, C/C++, TypeScript/React+MUI (winx-jr), Python, Perl, autotools/CMake/Meson/Ninja.
  Suficiente para empaquetar .wxpkg de cualquier tier excepto
  el propio kernel y la ISO.
```

### 3.3 `winx-devkit-iso` (Stage 2)

```
Package: winx-devkit-iso
Version: 0.1.0
Tier: 4
Architecture: any
Depends:
  winx-devkit-userspace (>= 0.1.0),
  winx-mkosi            (>= <pin>),
  winx-systemd-tools    (>= 256),
  winx-xorriso          (>= 1.5),
  winx-grub-tools       (>= 2.12),
  winx-mtools           (>= 4.0),
  winx-dosfstools       (>= 4.2),
  winx-squashfs         (>= 4.6),
  winx-zstd             (>= 1.5),
  winx-cpio             (>= 2.15),
  winx-xz               (>= 5.6),
  winx-ovmf             (>= <pin>),
  winx-qemu             (>= 9.0),
  winx-bwrap            (>= 0.10),
  winx-podman           (>= 5.1)
Description:
  Construcción de rootfs WinX (mkosi), ISO híbrida UEFI+BIOS
  (xorriso + GRUB) y test de la ISO en QEMU. Incluye sandbox
  rootless (bwrap, podman) para builds aislados y reproducibles.
  NO se distribuye en la ISO base.
```

### 3.4 `winx-devkit-ci` (Stage 3)

```
Package: winx-devkit-ci
Version: 0.1.0
Tier: 4
Architecture: any
Depends:
  winx-devkit-iso   (>= 0.1.0),
  winx-libvirt      (>= 10.0),
  winx-ci-runner    (>= 0.1)        [paquete propio WinX, ver §6]
Description:
  Agente CI WinX-on-WinX: ejecuta builds reproducibles, publica
  caché L2 (ADR-0017) y firma artefactos de release (requiere
  release.key custodiada fuera del paquete).
```

---

## 4. Origen de cada componente

Cada paquete listado en §3 entra en una de tres categorías. F2 (PENDIENTES) consolidará el catálogo en `docs/06_Fuentes_OSS.md`.

| Categoría | Significado | Ejemplos |
|---|---|---|
| **A — Cross-compilado desde Perfil A** | Mismo source que upstream; binario reproducible compilado en Linux y empaquetado `.wxpkg` para WinX. Sin fork. | `winx-gcc`, `winx-llvm`, `winx-binutils`, `winx-make`, `winx-cmake`, `winx-ninja`, `winx-meson`, `winx-autotools`, `winx-python3`, `winx-perl`, `winx-git`, `winx-xorriso`, `winx-grub-tools`, `winx-squashfs`, `winx-zstd`, `winx-ovmf`, `winx-qemu`, `winx-bwrap`, `winx-podman`, `winx-libvirt`, `winx-openssl-dev`, `winx-minisign`, `winx-shellcheck`, `winx-ccache`, `winx-sccache`, `winx-jr-dev`, `winx-vscodium` |
| **B — Fork WinX necesario** | Requiere parches específicos para integrarse con WinX-NT, AKI o el formato `.wxpkg`. Mantenido en repo hermano (ver ADR-0016). | `winx-mkosi` (config + hooks WinX), `winx-systemd-tools` (rama WinX), `winx-bun` (alias `winx-jr-toolchain`, ya hay fork por ADR-0006), `winx-rust` (rama con target triplet `*-winx-linux-gnu` registrado), `winx-zig` |
| **C — Propio WinX (sin upstream)** | Código WinX original. | `winx-glibc-dev` (headers del sysroot WinX), `winx-kernel-headers` (UAPI + winx-nt/aki publicados desde Tier 0), `winx-nt-sdk` (declaraciones syscalls NT, `ntdll.lib` import lib, headers `ntstatus.h`), `winx-ci-runner` |

**Reglas para categoría A**:

- Versión upstream se fija con SHA exacto en `toolchain/pins.toml` (no existe aún, gap derivado).
- Build se ejecuta dentro del entorno reproducible mkosi de WinX (mismo `SOURCE_DATE_EPOCH` que el rootfs base).
- Parches admisibles solo si son **build fixes** (rutas, sysroot, libdir); cualquier cambio funcional pasa a categoría B y requiere repo fork hermano.

**Reglas para categoría B**:

- Fork vive en `github.com/winx-os/<componente>` siguiendo [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md).
- Skeleton inicial: `tools/templates/fork-skeleton/` (registrado en ADR-0016).
- Política de sync upstream: rebase trimestral mínimo.

**Reglas para categoría C**:

- Spec del paquete documentada junto al código en su tier de origen (Tier 0 para `winx-kernel-headers`; Tier 1 para `winx-glibc-dev`; específica para `winx-nt-sdk`).
- Versión = versión del tier que la produce.

---

## 5. Formato `.wxpkg` — campos requeridos por devkit

El formato `.wxpkg` se especificará completo en su propio doc (gap F8). Para devkit, los campos mínimos que deben existir:

- `Package`, `Version`, `Tier`, `Architecture` (`x86_64-winx-linux-gnu` | `aarch64-winx-linux-gnu` | `any`).
- `Depends:` con resolución transitiva.
- **`Build-Depends:`** — paquetes necesarios solo durante la build (no en runtime). Crítico para Perfil F.
- **`Build-Depends-Stage:`** — entero 0/1/2/3 que indica el stage devkit mínimo para construir este paquete (gate de auto-bootstrap).
- `Recommends:`, `Suggests:`, `Conflicts:`, `Replaces:` (Debian-like).
- `Architecture: any` válido solo para metapaquetes vacíos y para apps `.wxapp` puramente JS/TS.
- Firma minisign obligatoria con `release.key` (no `cache.key`).
- Hash reproducible publicado en el manifiesto.

---

## 6. `winx-ci-runner` (paquete propio, Stage 3)

Componente nuevo, no documentado en otro sitio. Su responsabilidad:

- Recibir jobs (pull desde un broker, no daemon expuesto).
- Ejecutar `mkosi build` dentro de `bwrap`/`podman` rootless con `SOURCE_DATE_EPOCH` controlado.
- Reportar hash del artefacto.
- Verificar contra hash esperado (gate `verify-reproducible-self-hosted`).
- Publicar a caché L2 (ADR-0017) si está habilitado.

Diseño detallado fuera del scope de este doc. Se registra como gap aparte en PENDIENTES (ver §9 de este doc).

---

## 7. Política de instalación y desinstalación

- `winxos-pkg install winx-devkit-apps` añade ~300 MB; no modifica el sistema base.
- `winxos-pkg remove winx-devkit-iso` solo quita las dependencias **exclusivas** de devkit-iso, dejando intactas las de userspace.
- `winxos-pkg purge winx-devkit-*` elimina todo el árbol devkit + caches `~/.cache/{ccache,sccache,cargo,zig}`.
- Instalación **paralela de versiones**: no soportada en v0.1 (un solo `winx-devkit-userspace` activo). Multi-versión queda para devkit ≥ v0.3.
- Espacios de trabajo recomendados: `/build/winx/` (root) para builds del sistema, `~/winx-workspace/` para builds de usuario.

---

## 8. Compatibilidad y matriz de soporte

| WinX runtime | Devkit stage soportado | Comentario |
|---|---|---|
| v0.5 (MVP) | 0 | apps `.wxapp` únicamente; userspace dev queda en Perfil A/B |
| v1.0 | 0, 1 | Tier 1/2/3 buildable nativo en WinX para la arch del host |
| v1.x | 0, 1, 2 | kernel + ISO buildable nativo, bit-identical contra Perfil E |
| v2.x | 0, 1, 2, 3 | CI WinX-on-WinX en producción |

**Cross-arch desde Perfil F**: posible desde Stage 1 vía toolchain cross (`x86_64` → `aarch64-winx-linux-gnu` y viceversa). No usar emulación QEMU user para release builds.

---

## 9. Gaps internos del propio devkit

Adicionales a F1–F8 de [../PENDIENTES.md](../ROADMAP.md):

| # | Acción | Trigger |
|---|---|---|
| D1 | Spec formal del formato `.wxpkg` (campos, manifiesto, firma, hash, transacciones) | Bloquea todo lo demás |
| D2 | `toolchain/pins.toml` con SHA exactos de cada upstream categoría A | Antes de primer build devkit |
| D3 | Diseño de `winx-ci-runner` (broker, sandbox, reporte) | Stage 3 (post-v1.x) |
| D4 | Espacios de trabajo y permisos (`/build/`, `~/winx-workspace/`) — política filesystem | Stage 1 |
| D5 | Resolver multi-versión de devkit (instalación paralela) | v0.3 devkit |
| D6 | Mirrors locales para cargo, bun, npm (privacidad ADR-0003) — sin acceso directo a internet | Stage 0 |
| D7 | Verificación de licencias en cada paquete (whitelist OSI) | CI hook, cualquier stage |
| D8 | Smoke test "hello world" por stage (compila + corre) — bloqueante para release devkit | Cada release devkit |

---

## 10. ROADMAP de creación e implantación

Las fechas son **orientativas y no contractuales**; los hitos se cierran por *trigger* (artefacto entregado y aprobado), no por fecha. Cada hito se cierra cuando los criterios de aceptación pasan en CI.

### Fase 0 — Prerequisitos (bloquean toda la fase 1)

| Hito | Criterio de aceptación | Dependencia |
|---|---|---|
| P0.1 — Cerrar gap D1: spec `.wxpkg` v1 | Documento spec + parser de referencia + 3 manifiestos de ejemplo (`winxos-init`, `winxos-pkg`, `winx-devkit-apps`) | — |
| P0.2 — `winxos-pkg` soporta `Depends`, `Build-Depends`, `Build-Depends-Stage` y resolución transitiva | Test: instalar `winx-devkit-apps` desde repo local trayendo todas las deps | P0.1 |
| P0.3 — Repo local de paquetes (`packages/`) firmado con `release.key` | `winxos-pkg update` + verificación minisign OK | P0.1, gap H3 |
| P0.4 — `toolchain/pins.toml` inicial con SHAs categoría A | Build reproducible de `winx-make` desde Perfil A da hash estable en 2 runners | — |

### Fase 1 — `winx-devkit-apps` (Stage 0) — objetivo: v0.5

| Hito | Criterio de aceptación |
|---|---|
| 1.1 — Cross-compilar `winx-bun`, `winx-git`, `winx-git-lfs`, `winx-minisign`, `winx-shellcheck` desde Perfil A a `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu` | `.wxpkg` firmados, instalables, hash reproducible bit-a-bit |
| 1.2 — Metapaquete `winx-devkit-apps` v0.1 publicado | `winxos-pkg install winx-devkit-apps` resuelve y ejecuta sin errores |
| 1.3 — Smoke test: app TS hello-world (`bun init` + `bun build` + `minisign -S`) en WinX runtime | Salida bit-identical a Perfil A para el mismo input |
| 1.4 — Documentar el flujo en [../HOSTS.md](../HOSTS.md) §11 (cross-link al smoke test) | PR mergeado |

**Salida de fase**: cualquier desarrollador puede arrancar WinX v0.5, instalar `winx-devkit-apps` y publicar una `.wxapp` firmada sin tocar Linux.

### Fase 2 — `winx-devkit-userspace` (Stage 1) — objetivo: v1.0

| Hito | Criterio de aceptación |
|---|---|
| 2.1 — Toolchain Rust con triplet registrado `{x86_64,aarch64}-winx-linux-gnu` upstreameado o vía fork (`winx-rust`) | `rustc --print target-list` lista los triplets en `winx-rust` binario que corre en WinX |
| 2.2 — GCC 13 + binutils 2.42 + LLVM 18 cross-compilados, instalables como `winx-gcc`, `winx-binutils`, `winx-llvm` | `gcc -v` / `clang -v` correctos en WinX; hello world C compilado + ejecutado |
| 2.3 — Sysroot publicable: `winx-glibc-dev`, `winx-kernel-headers`, `winx-nt-sdk` | Compilar `winxos-init` sobre WinX da binario bit-identical al de Perfil A |
| 2.4 — Build systems (make, cmake, ninja, meson, autotools, pkg-config, ccache, sccache) empaquetados | `cmake --version`, etc. funcionan; cache hit en build incremental |
| 2.5 — `winx-jr-dev` (Bun fork + Biome + tsc + bindings WPE WebKit) | `winxos-settings` (Tier 2 React+MUI) compila y ejecuta en WinX |
| 2.6 — `winx-python3`, `winx-perl`, `winx-openssl-dev` | Necesario para Kbuild scripts y configure scripts |
| 2.7 — Metapaquete `winx-devkit-userspace` v0.1 | `winxos-pkg install winx-devkit-userspace` OK |
| 2.8 — Smoke test: clonar repo `winx`, compilar Tier 1 entero sobre WinX para la arch del host | Hash bit-identical a release Perfil E para mismo commit |
| 2.9 — Checklist self-hosting (F3 / HOSTS §11.4) auditado | OverlayFS, FUSE, KVM, namespaces, cgroups v2, locales, /etc/os-release, ulimits OK |

**Salida de fase**: un desarrollador puede trabajar Tier 1/2/3 100% sobre WinX. Tier 0 sigue requiriendo Perfil A.

### Fase 3 — `winx-devkit-iso` (Stage 2) — objetivo: v1.x

| Hito | Criterio de aceptación |
|---|---|
| 3.1 — `winx-mkosi` (fork con hooks WinX) empaquetado | `mkosi --version` OK; build mínimo de rootfs WinX termina sin errores |
| 3.2 — `winx-systemd-tools` (rama WinX) con `systemd-nspawn`, `systemctl`, `journalctl` | Containers rootless funcionando |
| 3.3 — `winx-xorriso` + `winx-grub-tools` (x86 EFI + ARM EFI + BIOS legacy) | ISO híbrida generada arranca en QEMU UEFI y BIOS |
| 3.4 — `winx-mtools`, `winx-dosfstools`, `winx-squashfs`, `winx-zstd`, `winx-cpio`, `winx-xz` empaquetados | `make iso ISO=minimal ARCH=x86_64` sobre WinX produce ISO válida |
| 3.5 — `winx-bwrap`, `winx-podman` (rootless) | Build de Tier 0 dentro de sandbox aislado |
| 3.6 — `winx-qemu` 9.x + `winx-ovmf` | Test de la ISO recién generada en QEMU |
| 3.7 — Metapaquete `winx-devkit-iso` v0.1 | `winxos-pkg install winx-devkit-iso` OK |
| 3.8 — **Smoke test crítico**: build completo de kernel + ISO `winx-minimal` sobre WinX | Hash bit-identical contra release oficial Perfil E para el mismo commit + `SOURCE_DATE_EPOCH` |
| 3.9 — CI job `verify-reproducible-self-hosted` activado (F4) | Falla bloquea release |

**Salida de fase**: WinX es **self-hosting completo**. Cualquier desarrollador con `winx-devkit-iso` puede reconstruir bit-a-bit la release oficial.

### Fase 4 — `winx-devkit-ci` (Stage 3) — objetivo: v2.x

| Hito | Criterio de aceptación |
|---|---|
| 4.1 — Diseño y MVP de `winx-ci-runner` (D3) | Runner pull-mode ejecuta jobs simulados |
| 4.2 — `winx-libvirt` empaquetado | VMs orquestadas para test matrix |
| 4.3 — Integración con caché L2 (ADR-0017, gap H2) | Hit/miss correcto, firma `cache.key` válida |
| 4.4 — Metapaquete `winx-devkit-ci` v0.1 | `winxos-pkg install winx-devkit-ci` OK |
| 4.5 — Primer release oficial WinX construida en runner WinX-on-WinX | Hash bit-identical contra builder Linux de referencia; firmada con `release.key` custodiada |
| 4.6 — Documentar transición de runners Ubuntu → runners WinX en [../HOSTS.md](../HOSTS.md) | Perfil E reemplazable por Perfil F-CI |

**Salida de fase**: dependencia de Linux para producir releases oficiales **opcional**. WinX se construye a sí misma de extremo a extremo.

---

## 11. Criterios de promoción de versión del devkit

| Versión | Significado | Promoción requiere |
|---|---|---|
| `0.x` | Alpha, sin compromiso de compatibilidad | Smoke tests del stage pasan |
| `1.0` | Producción, ABI/manifest congelados para el stage | Stage 2 cerrado (self-hosting bit-identical demostrado en runner público); auditoría de licencias OSI (D7); ADR-0018 aceptado |
| `1.x` | Adiciones compatibles | Sin romper `winxos-pkg install` ni hashes de paquetes inmutables |
| `2.0` | Cambios incompatibles | Requiere ADR específico |

---

## 12. Restricciones inamovibles (recordatorio)

Heredadas de HOSTS.md §12, replicadas aquí para que esta spec sea auto-contenida:

- **Reproducibilidad bit-a-bit** entre Perfil F y Perfil A/E para el mismo commit + `SOURCE_DATE_EPOCH`. Es el único criterio de "stage cerrado".
- `winx-devkit-*` **nunca** entra en ISO base.
- Firma con `release.key` (≠ `cache.key`, `iso.key`, `store.key`, `update.key`).
- Privacidad (ADR-0003): mirrors locales o whitelist explícita para cargo/bun/npm; cero telemetría.
- Si un build necesita una syscall ausente en WinX → **se añade al kernel**, prohibido shimear.
- Releases `aarch64` se construyen en WinX `aarch64` nativo; emulación QEMU user prohibida para release.
- Cualquier cambio estructural a esta spec requiere PR humano (PROJECT-GUIDELINES §8.3).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Owner**: equipo infra (devkit) + maintainers Tier 0/1 (sysroot y kernel headers)
**Tracking**: F1–F8 en [../PENDIENTES.md](../ROADMAP.md) §9.1 + D1–D8 en este doc §9
**Documentos relacionados**: [../HOSTS.md](../HOSTS.md), [../11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md), [../decisions/ADR-0045-reproducible-builds-and-signing.md](../decisions/ADR-0045-reproducible-builds-and-signing.md), [../decisions/ADR-0012-tier0-artifact-cache.md](../decisions/ADR-0012-tier0-artifact-cache.md), [../06_Fuentes_OSS.md](../06_Fuentes_OSS.md)
