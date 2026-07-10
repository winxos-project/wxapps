# WinX — Estrategia de hosts de desarrollo multi-tier

> **Propósito**: definir qué host (Windows / Linux / macOS / CI) es el más adecuado para cada tier WinX, qué herramientas necesita, cómo se transfieren los artefactos entre hosts, y cómo se compone una ISO al cerrar cada tier.
> 
> **Estado**: análisis vivo. Las decisiones que requieran congelarse pasarán a ADR formal cuando el equipo lo apruebe.
> 
> **Audiencia**: desarrolladores humanos y agentes IA que vayan a montar entornos locales o pipelines CI.

---

## 1. Resumen ejecutivo

WinX tiene tres realidades simultáneas que **no encajan** todas en un único host:

1. **Tier 0 (Kernel)** vive en Kbuild → exige toolchain POSIX (Linux nativo o WSL2 / contenedor Linux). **Sin alternativa práctica.**
2. **Tier 1 (Sistema base)** es código WinX (Rust + C/C++) compilable cross desde Windows o macOS, pero su *empaquetado* en `.wxpkg` y su *integración en rootfs* (mkosi) requiere Linux otra vez.
3. **Tier 2/3/4 (Desktop, servicios, addons)** son mayormente **userspace TypeScript/React+MUI (winx-jr) y Rust** que **sí** se desarrolla productivamente en Windows o macOS, y solo necesita Linux al final para empaquetar/firmar.

La estrategia recomendada es un **modelo de host segmentado por tier con artefactos firmados que cruzan fronteras**:

| Tier                                  | Host primario de **dev**                       | Host obligatorio de **build reproducible** |
| ------------------------------------- | ---------------------------------------------- | ------------------------------------------ |
| 0 — Kernel                            | Linux nativo (Ubuntu 24.04 / Debian 13) o WSL2 | Linux runner CI                            |
| 1 — Sistema base                      | Linux o WSL2                                   | Linux runner CI                            |
| 2 — Desktop (React+MUI sobre winx-jr) | **Windows 11** o **macOS 14+** (productividad) | Linux runner CI (empaquetado)              |
| 3 — Servicios                         | **Windows 11** o **macOS 14+**                 | Linux runner CI                            |
| 4 — Addons (`.wxapp` TS, `.wxpkg`)    | **Windows / macOS / Linux** indistinto         | Linux runner CI                            |
| — — Self-hosting (objetivo)           | **WinX** (Perfil F, ver §11)                   | WinX runner (post-v1.0)                    |

La clave: **el artefacto firmado y reproducible siempre se produce en Linux** (CI o WSL), pero el **desarrollo iterativo** de Tier 2+ no necesita Linux y se beneficia mucho de IDEs nativos en Windows/macOS.

---

## 2. Matriz host × tier (detallada)

Leyenda: ✅ recomendado · 🟡 viable con fricción · ❌ inviable / no soportado · 🔵 objetivo self-hosting (no disponible hoy, ver §11).

| Capacidad                                                   | Windows 11 nativo         | Windows 11 + WSL2    | macOS 14+ (Apple Silicon)                | macOS 14+ (Intel)     | Linux nativo        | **WinX (Perfil F)**          |
| ----------------------------------------------------------- | ------------------------- | -------------------- | ---------------------------------------- | --------------------- | ------------------- | ---------------------------- |
| Compilar kernel Linux 6.18.1 (Tier 0)                       | ❌                         | ✅                    | ❌ (caja Linux remota)                    | ❌ (caja Linux remota) | ✅                   | 🔵 (Stage 2)                 |
| Compilar AKI (Rust, Tier 0) cross a `*-linux-gnu`           | 🟡 (cross rustup)         | ✅                    | 🟡                                       | 🟡                    | ✅                   | 🔵 (Stage 1)                 |
| Compilar HAL ASM (`boot.S`, `svc.S`, `syscall.S`)           | ❌ (necesita binutils GNU) | ✅                    | ❌                                        | ❌                     | ✅                   | 🔵 (Stage 1)                 |
| Aplicar serie de parches WinX al kernel (`git am`)          | 🟡 (Git for Windows)      | ✅                    | 🟡                                       | 🟡                    | ✅                   | 🔵 (Stage 1)                 |
| Compilar Tier 1 Rust cross (`x86_64-winx-linux-gnu`)        | ✅                         | ✅                    | ✅                                        | ✅                     | ✅                   | 🔵 (Stage 1)                 |
| Compilar Tier 1 C/C++ cross (glibc, ntdll-shim)             | 🟡 (necesita sysroot)     | ✅                    | 🟡                                       | 🟡                    | ✅                   | 🔵 (Stage 1)                 |
| Empaquetar `.wxpkg` (formato Linux con squashfs/zstd)       | 🟡 (zstd portable)        | ✅                    | 🟡                                       | 🟡                    | ✅                   | 🔵 (Stage 1)                 |
| Construir rootfs (`mkosi`)                                  | ❌                         | ✅                    | ❌                                        | ❌                     | ✅                   | 🔵 (Stage 2)                 |
| Construir ISO híbrida UEFI+BIOS (`xorriso`, `grub-mkimage`) | ❌                         | ✅                    | ❌                                        | ❌                     | ✅                   | 🔵 (Stage 2)                 |
| Firmar con `minisign` (Ed25519)                             | ✅                         | ✅                    | ✅                                        | ✅                     | ✅                   | 🔵 (Stage 0)                 |
| Verificar reproducibilidad bit-a-bit                        | 🟡 (depende de rutas)     | ✅                    | 🟡                                       | 🟡                    | ✅                   | 🔵 (Stage 2 + bit-identical) |
| Desarrollar React+MUI (Tier 2) con IDE nativo               | ✅ VSCodium / Cursor       | ✅                    | ✅                                        | ✅                     | ✅                   | 🔵 (Stage 1)                 |
| Desarrollar TS / Bun (`winx-jr`, `.wxapp`)                  | ✅                         | ✅                    | ✅                                        | ✅                     | ✅                   | 🔵 (Stage 0)                 |
| Test ISO `x86_64` en VirtualBox CLI (ADR-0013)              | ✅                         | ✅                    | ❌ (VBox sólo guest ARM en Apple Silicon) | ✅                     | ✅                   | 🔵 (Stage 2, KVM en WinX)    |
| Test ISO `aarch64` en QEMU (ADR-0013)                       | ✅ (QEMU+TCG, lento)       | ✅                    | ✅ (HVF, nativo y rápido)                 | 🟡                    | ✅ (KVM si host ARM) | 🔵 (Stage 2)                 |
| Test kernel low-level en QEMU+KVM acelerado                 | ❌ (sin KVM en Windows)    | 🟡 (WSL2 sin nested) | ✅ (HVF)                                  | ✅ (HVF)               | ✅ (KVM nativo)      | 🔵 (Stage 2)                 |

**Conclusiones**:

- **Tier 0/1 build reproducible**: Linux (nativo o WSL2). Sin discusión.
- **macOS Apple Silicon** es la **mejor estación** para test rápido de ISOs `aarch64` (HVF acelerado).
- **Windows 11 + WSL2** es la combinación más versátil: cubre dev de Tier 2/3 con IDEs nativos + build de Tier 0/1 en WSL + test VBox `x86_64`.

---

## 3. Perfiles de host recomendados

### 3.1 Perfil A — "Kernel & base dev box" (Tier 0/1 primario)

- **OS**: Ubuntu 24.04 LTS o Debian 13 nativo (bare-metal o VM dedicada).
- **CPU recomendada**: x86_64 con VT-x/KVM **y** además acceso a runner aarch64 (físico o cloud) para multi-arch CI.
- **RAM**: ≥ 32 GB (Kbuild + LTO + ccache).
- **Disco**: ≥ 500 GB SSD NVMe (`repos/linux` + `out/` + caché ADR-0017).
- **Toolchain**:
  - `build-essential`, `gcc-13`, `clang-18`, `lld-18`, `llvm-18`.
  - `binutils-x86-64-linux-gnu`, `binutils-aarch64-linux-gnu`, `gcc-aarch64-linux-gnu`.
  - `rustup` con targets `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`.
  - `mkosi`, `xorriso`, `grub-pc-bin`, `grub-efi-amd64-bin`, `grub-efi-arm64-bin`, `ovmf`, `qemu-system-x86`, `qemu-system-arm`.
  - `ccache`, `sccache`, `b2sum` (coreutils), `minisign`, `git-lfs`, `shellcheck`.
- **Uso**: build oficial de Tier 0, generación de parches, validación reproducible, generación de ISOs minimal.
- **Quién**: maintainer kernel, agentes IA dedicados a Tier 0/1.

### 3.2 Perfil B — "Windows dev workstation" (Tier 2/3 primario)

- **OS**: Windows 11 23H2+ (x86_64 o ARM64).
- **WSL2**: distro Ubuntu 24.04 con todo el Perfil A instalado dentro.
- **Toolchain Windows nativo**:
  - PowerShell 7+ (`pwsh`), Git for Windows, VS Code o Visual Studio 2022.
  - Rust nativo con targets cross (`x86_64-pc-windows-msvc` para tooling local + cross a Linux).
  - **Qt 6.8 LTS** (msvc2022_64) para desarrollo de `winxos-settings` / `jarwinx-shell` con Qt Creator.
  - Bun (binario nativo Windows) para `winx-jr` y apps `.wxapp`.
  - **VirtualBox 7.x** para test de ISOs `x86_64` (ADR-0013).
- **Flujo típico**: editar Tier 2/3 en Windows con IDE → cross-compile (cargo cross o `wsl make`) → empaquetar `.wxpkg` en WSL → instalar en ISO de test → `VBoxManage` para boot.
- **Quién**: la **mayoría del equipo de aplicaciones**. Desarrollador Tier 2+.

### 3.3 Perfil C — "macOS Apple Silicon dev workstation" (Tier 2/3 + aarch64 QA)

- **OS**: macOS 14+ (Sonoma o superior), Apple Silicon M1/M2/M3.
- **Toolchain nativo**:
  - Homebrew con `llvm@18`, `rustup`, `bun`, `qt@6`, `minisign`, `xorriso`, `qemu`.
  - **QEMU con HVF** → test ISOs `aarch64` a velocidad casi nativa (gran ventaja vs Windows/Linux x86).
  - VirtualBox 7.1+ (guest ARM solo en Apple Silicon; guest x86 también disponible).
- **Linux para build reproducible**: opciones por orden de preferencia:
  1. **OrbStack / Lima / Colima** (VMs Linux ligeras, casi-WSL2 en macOS).
  2. **Docker Desktop** con `Dockerfile` reproducible.
  3. Runner remoto (Perfil A) accedido por SSH.
- **Quién**: QA de aarch64, dev Tier 2/3 con preferencia Mac, validación ISOs ARM antes de release.

### 3.4 Perfil D — "Linux ARM64 dev box" (Tier 0/1 nativo ARM)

- **OS**: Ubuntu 24.04 LTS aarch64 nativo (Ampere Altra, Raspberry Pi 5, AWS Graviton, Mac mini M2 con Asahi, etc.).
- **Uso**: build nativo Tier 0/1 para aarch64 sin penalización de emulación; runner CI dedicado a la rama ARM.
- **Quién**: CI dedicado, no es estación dev habitual.

### 3.5 Perfil E — "Runner CI"

- **OS**: Ubuntu 24.04 LTS, **dos matrices**: `x86_64` y `aarch64` (KVM nativo en cada arquitectura, no emulación).
- **Reproducibilidad**: imágenes fijas con SHA, `SOURCE_DATE_EPOCH` por commit, sin acceso a internet salvo registries whitelisted.
- **Capacidades**: build + firma + test + publicación caché L2 (ADR-0017).
- **Quién**: GitHub Actions self-hosted o equivalente.

### 3.6 Perfil F — "WinX self-hosting" (objetivo, no disponible hoy)

Ver §11 para el plan completo, stages y herramientas obligatorias. Resumen:

- **OS**: WinX ≥ v1.0 (Tier 0 + Tier 1 + Tier 2 cerrados) con paquete `winx-devkit` instalado.
- **Disponibilidad**: Stage 0 alcanzable en v0.5 (build de Tier 4 `.wxapp` sobre WinX); Stage 1 en v1.0 (build de Tier 1/2/3 sobre WinX, kernel aún cross); Stage 2 post-v1.0 (build reproducible de Tier 0 sobre WinX, **objetivo final** self-hosting completo).
- **Quién**: desarrolladores que quieran trabajar exclusivamente en WinX; runners CI WinX-on-WinX una vez maduro.

---

## 4. Flujo de artefactos entre hosts

```
┌────────────────────────┐
│ Perfil A o B (WSL)     │ ── git push ──► CI (Perfil E)
│   Tier 0/1 build       │                     │
│   vmlinux, aki.ko,     │                     │ build reproducible
│   System.map, hal.a    │                     │ minisign con iso.key
└────────────────────────┘                     ▼
                                       ┌──────────────────────┐
                                       │ Artefactos firmados  │
                                       │ kernel/out/*.tar.zst │
                                       │ + .minisig           │
                                       └──────────┬───────────┘
                                                  │ publicar
                                       ┌──────────▼───────────┐
                                       │ Almacén compartido   │
                                       │ (release tag / S3)   │
                                       └──────┬──────┬────────┘
                                              │      │
                          ┌───────────────────┘      └────────────────────┐
                          ▼                                                ▼
                 ┌─────────────────┐                              ┌─────────────────┐
                 │ Perfil B Windows│                              │ Perfil C macOS  │
                 │ Tier 2/3 dev    │                              │ Tier 2/3 dev    │
                 │ consume kernel/ │                              │ consume kernel/ │
                 │ Tier 1 firmado  │                              │ Tier 1 firmado  │
                 │ para componer   │                              │ para componer   │
                 │ ISO local en    │                              │ ISO local en    │
                 │ WSL             │                              │ Lima/Orb        │
                 └─────────────────┘                              └─────────────────┘
```

**Regla de oro**: un host de desarrollo Tier 2+ **nunca** recompila Tier 0 desde fuentes para su día a día. Descarga los artefactos firmados producidos por CI (o por Perfil A) y los compone con sus cambios locales. Eso es lo que materializa el objetivo del usuario: *"trasladar Tier 0 o Tier 1 a los hosts donde se desarrolla el resto"*.

---

## 5. Mecanismo de "trasladar Tier N a otro host"

### 5.1 Bundle de artefactos firmados (propuesta)

Cada tier produce un bundle reproducible:

| Tier | Archivo bundle                    | Contenido                                                                                                            | Verificación                               |
| ---- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 0    | `winx-tier0-<ver>-<arch>.tar.zst` | `vmlinux`, `System.map`, módulos `.ko` (incluido `aki.ko`), `hal.a`, `cpu_ops.h`, headers UAPI, `winx-nt-syscalls.h` | `.minisig` con `cache.pub` o `release.pub` |
| 1    | `winx-tier1-<ver>-<arch>.tar.zst` | `winxos-init`, `winxos-pkg`, ntdll, csrss, libc, `.wxpkg` base                                                       | `.minisig`                                 |
| 2    | `winx-tier2-<ver>-<arch>.tar.zst` | `jarwinx-shell`, `winxos-settings`, explorer, terminal (binarios + assets)                                           | `.minisig`                                 |
| 3    | `winx-tier3-<ver>-<arch>.tar.zst` | servicios opcionales (`jarwinx-meetd`, `speechd`, etc.)                                                              | `.minisig`                                 |

### 5.2 Comandos previstos (Makefile raíz, **no creados aún**)

```
# producir bundle (sólo en hosts capaces de buildear ese tier)
make bundle TIER=0 ARCH=x86_64        # ejecuta en Perfil A/B
make bundle TIER=1 ARCH=aarch64       # ejecuta en Perfil A/B

# consumir bundle (en cualquier host: Windows, macOS, Linux)
make import-bundle TIER=0 ARCH=x86_64 SRC=./downloads/winx-tier0-...tar.zst
# → verifica minisig, descomprime en out/imported/<tier>/<arch>/

# componer ISO usando lo importado + lo construido localmente
make iso ISO=desktop ARCH=x86_64 USE-IMPORTED=0,1
# → Tier 0 y 1 vienen del bundle firmado; Tier 2+ se compila local
```

> Estos targets **aún no existen**; se registran en [PENDIENTES.md](../archivo/docs/PENDIENTES.md) §4 como gap del Makefile raíz.

### 5.3 Reglas de seguridad de los bundles

- Firma **obligatoria** con `release.pub` (no con `cache.pub` que es para optimización ADR-0017).
- Verificación **antes** de descomprimir; rechazo si falta o falla la firma.
- Hash reproducible debe coincidir con el publicado en el release tag del repo.
- Nunca consumir un bundle sin verificar `version` ≥ versión mínima compatible declarada por el tier consumidor.

---

## 6. Estrategia por tarea de desarrollo

### "Estoy tocando el kernel"

→ **Perfil A** (o Perfil B en WSL2). Sin alternativa.

### "Estoy escribiendo `winxos-init` (Tier 1 Rust)"

→ Perfil A, B (WSL) o cualquier Linux. macOS funciona si cross-compila a `*-linux-gnu`. Editor en Windows/macOS nativo, build en WSL/Lima.

### "Estoy desarrollando JarWinX Shell o WinX Settings (React+MUI sobre winx-jr)"

→ **Perfil B (Windows + Qt Creator)** o **Perfil C (macOS + Qt Creator)** para iteración rápida con preview nativo. Para QA final, compilar `*-winx-linux-gnu` en WSL y probar en ISO real.

### "Estoy escribiendo una `.wxapp` en TypeScript + Bun"

→ Cualquier host. Bun corre nativo en Windows/macOS/Linux. Test en `winx-jr` requiere un kernel WinX (QEMU/VBox con ISO importada).

### "Estoy probando una ISO completa antes de release"

→ Perfil B para `x86_64` (VirtualBox CLI, ADR-0013).
→ Perfil C o cualquier ARM Linux para `aarch64` (QEMU+HVF/KVM).
→ Nunca aceptar release sin que ambas pasen.

### "Estoy haciendo el build de release oficial"

→ **Perfil E (CI Linux)**. Punto. Ningún workstation produce binarios oficiales firmados.

---

## 7. ¿Vale la pena un host **dedicado** sólo para Tier 0?

**Sí**, si:

- Hay un equipo de ≥ 2 personas tocando kernel + AKI con frecuencia diaria.
- Se necesita disponibilidad inmediata de KVM para iterar boot tests.
- Se quiere aislar la cadena de firma de release de las estaciones de uso general (reducción de superficie de ataque a `release.key`).

**No es necesario** si:

- El equipo es pequeño y WSL2 cubre el throughput.
- La ISO se firma siempre en CI (recomendado de todas formas).

Recomendación: **al menos 1 Perfil A como referencia** (puede ser una VM cloud `c7i.4xlarge` o equivalente Hetzner / Scaleway) que actúe como "kernel reference build host" además de los runners CI.

---

## 8. Acciones pendientes derivadas de este análisis

Se trasladan a [PENDIENTES.md](../archivo/docs/PENDIENTES.md) (sección a añadir) como gaps de infraestructura:

| #   | Acción                                                                                                              | Tier             | Trigger                        |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------ |
| H1  | Makefile raíz con targets `bundle` / `import-bundle` / `iso`                                                        | infra            | Al cerrar Tier 0               |
| H2  | Formato bundle `winx-tierN-<ver>-<arch>.tar.zst` formalizado en spec                                                | infra            | Antes de H1                    |
| H3  | Procedimiento de generación y custodia de `release.key` (≠ `cache.key`, ≠ `iso.key`, ≠ `store.key`, ≠ `update.key`) | infra / SECURITY | Antes del primer release       |
| H4  | Scripts cross-platform `tools/bootstrap-host-{a,b,c,d}.{sh,ps1}` que dejan cada perfil listo                        | infra            | Cuando exista `tools/`         |
| H5  | Documentar en `docs/05_ISO_v1_MVP.md` el flujo "Tier 0 importado + Tier 2 local → ISO"                              | docs             | Próxima revisión doc 05        |
| H6  | ADR formal "Modelo de hosts segmentados y bundles firmados inter-tier" si el equipo lo aprueba                      | governance       | Tras revisión de este análisis |
| H7  | Decidir si los runners CI `aarch64` son self-hosted o cloud (Graviton, Oracle ARM, Hetzner ARM)                     | infra            | Cuando se monte CI             |
| H8  | Política de "qué versión de Tier N consume qué versión de Tier N+1" (matriz compat)                                 | governance       | Antes de v0.2                  |

---

## 11. Self-hosting: WinX como host de desarrollo (Perfil F)

**Objetivo estratégico**: un usuario de WinX puede clonar el repo, abrir una terminal y reconstruir WinX entero — incluyendo kernel + ISO firmada bit-a-bit idéntica a la oficial — sin Linux, Windows ni macOS subyacentes. Es la prueba de madurez del sistema operativo.

Es un objetivo a **largo plazo** porque exige cerrar antes Tier 0/1/2 y portar/empaquetar toda la cadena de herramientas. Se aborda por **stages incrementales**.

### 11.1 Problema del bootstrap

WinX **no puede construirse a sí mismo en t0**: el primer kernel WinX se compila en Linux nativo (Perfil A). A partir de ahí se puede empaquetar progresivamente la toolchain dentro del propio WinX y mover el build, hasta llegar a un build 100% nativo y reproducible.

Fases (análogas al bootstrap de cualquier OS nuevo, p.ej. Linux From Scratch o el self-hosting de Rust):

| Stage                       | Qué puede hacer WinX como host                                                                                                                                                | Qué sigue requiriendo Linux externo |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **0** — "App dev"           | Desarrollar y compilar `.wxapp` TypeScript + Bun; firmar con `minisign`; instalar `.wxpkg` ya construidos                                                                     | Todo binario nativo (Tier 0/1/2/3)  |
| **1** — "Userspace dev"     | Compilar y empaquetar Tier 1/2/3 (Rust, C/C++, TypeScript/React+MUI sobre winx-jr) **para la misma arch de la máquina WinX**; generar `.wxpkg`; cross-compilar a la otra arch | Kernel + rootfs + ISO               |
| **2** — "Full self-hosting" | Compilar kernel WinX + AKI + HAL, construir rootfs con `mkosi`, generar ISO híbrida UEFI+BIOS, firmar release, verificar reproducibilidad bit-a-bit                           | — (nada)                            |
| **3** — "CI self-hosting"   | Runners CI corriendo sobre WinX que producen las releases oficiales                                                                                                           | —                                   |

Gate crítico entre stages: el resultado producido en WinX debe ser **bit-identical** al producido en Perfil A/E para el mismo commit. Mientras no se cumpla, el stage no se considera alcanzado.

### 11.2 Componentes a portar/empaquetar para Perfil F

Todos van como `.wxpkg` firmados, agrupados bajo el metapaquete **`winx-devkit`** (Tier 4). Origen = forks o repackaging de upstream existente; cuando sea posible, **mismo binario** que el usado en Perfil A (cross-compilado para WinX).

#### 11.2.1 Toolchain de compilación (mínimo para Stage 1)

| Componente          | Versión                 | Paquete WinX                           | Notas                                                                                                            | Stage |
| ------------------- | ----------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----- |
| GCC                 | 13.x                    | `winx-gcc`                             | C/C++ + libgcc + libstdc++; targets `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu`                           | 1     |
| Clang / LLVM        | 18.x                    | `winx-llvm`                            | clang, clang++, lld, llvm-objcopy, llvm-ar, llvm-nm, llvm-strip; necesario para Rust y para HAL aarch64 con ACLE | 1     |
| binutils GNU        | 2.42+                   | `winx-binutils`                        | as, ld, ar, ranlib, objdump, readelf, strip; cross para ambas arch                                               | 1     |
| Rust toolchain      | edición 2021, MSRV 1.79 | `winx-rust`                            | rustc, cargo, rustup-init local; targets `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu`                      | 1     |
| Zig                 | 0.13                    | `winx-zig`                             | requerido por Bun upstream y útil como cross-compiler universal                                                  | 1     |
| Bun                 | upstream pin del repo   | `winx-bun` (alias `winx-jr-toolchain`) | runtime + bundler para `.wxapp`                                                                                  | 0     |
| glibc dev headers   | matching kernel         | `winx-glibc-dev`                       | imprescindible para compilar contra el sysroot WinX                                                              | 1     |
| Kernel headers UAPI | 6.18.1 + parches WinX   | `winx-kernel-headers`                  | `linux/*.h` + `winx-nt/*.h` + `aki/*.h` públicos                                                                 | 1     |
| WinX-NT SDK         | v1                      | `winx-nt-sdk`                          | declaraciones de syscalls NT, `ntdll.lib` import, headers `ntstatus.h`, ejemplo PE WinX                          | 1     |

#### 11.2.2 Build systems y dependencias de compilación

| Componente                                          | Paquete WinX                  | Stage |
| --------------------------------------------------- | ----------------------------- | ----- |
| GNU Make 4.4+                                       | `winx-make`                   | 1     |
| CMake 3.28+                                         | `winx-cmake`                  | 1     |
| Ninja 1.11+                                         | `winx-ninja`                  | 1     |
| Meson 1.4+                                          | `winx-meson`                  | 1     |
| autotools (autoconf, automake, libtool, pkg-config) | `winx-autotools`              | 1     |
| ccache, sccache                                     | `winx-ccache`, `winx-sccache` | 1     |
| Bun 1.2+ fork (`winx-jr`) + WPE WebKit + Biome      | `winx-jr-dev`                 | 1     |

#### 11.2.3 Herramientas de rootfs e ISO (necesarias para Stage 2)

| Componente                                                              | Paquete WinX                     | Notas                                                   |
| ----------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------- |
| `mkosi`                                                                 | `winx-mkosi`                     | builder oficial de rootfs WinX, ver ADR-0007            |
| `systemd` userspace tools (`systemctl`, `journalctl`, `systemd-nspawn`) | `winx-systemd-tools`             | requerido por mkosi y para containers de build aislados |
| `xorriso`                                                               | `winx-xorriso`                   | construcción ISO híbrida UEFI+BIOS                      |
| `grub-mkimage`, `grub-install`, módulos GRUB                            | `winx-grub-tools`                | bootloader                                              |
| `mtools`, `dosfstools`                                                  | `winx-mtools`, `winx-dosfstools` | particiones FAT EFI                                     |
| `squashfs-tools` (mksquashfs), `zstd`                                   | `winx-squashfs`, `winx-zstd`     | compresión rootfs y `.wxpkg`                            |
| `cpio`, `gzip`, `xz-utils`                                              | `winx-cpio`, `winx-xz`           | initramfs                                               |
| OVMF / EDK2 firmware blobs                                              | `winx-ovmf`                      | testing UEFI en QEMU                                    |

#### 11.2.4 Containers y aislamiento para builds reproducibles

Obligatorio para que un build en Perfil F sea **bit-identical** al de Perfil A/E.

| Componente                | Paquete WinX                        | Notas                                         |
| ------------------------- | ----------------------------------- | --------------------------------------------- |
| `systemd-nspawn`          | dentro de `winx-systemd-tools`      | aislamiento mínimo, opción preferida          |
| `bubblewrap`              | `winx-bwrap`                        | sandbox sin privilegios                       |
| Podman (rootless)         | `winx-podman`                       | alternativa OCI, sin daemon                   |
| OverlayFS (módulo kernel) | habilitado en `kernel/Kconfig.winx` | requisito sine qua non para overlays de build |

**No** se empaqueta Docker daemon (modelo client-server con root, fricción con privacidad y con el modelo permissionless de WinX). Podman rootless cubre el caso.

#### 11.2.5 Virtualización y testing

| Componente                                                         | Paquete WinX               | Stage                                                                                                    |
| ------------------------------------------------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------- |
| KVM (módulo kernel)                                                | habilitado en Kconfig.winx | 0                                                                                                        |
| QEMU 9.x (`qemu-system-x86_64`, `qemu-system-aarch64`, `qemu-img`) | `winx-qemu`                | 2 (necesario para QA y boot-test ISO)                                                                    |
| libvirt + virsh (opcional)                                         | `winx-libvirt`             | 2                                                                                                        |
| VirtualBox 7.x                                                     | **no portado**             | VirtualBox no tiene release para WinX; no es objetivo. Para test VBox seguir usando Perfil B (ADR-0013). |

#### 11.2.6 Control de versiones y firma

| Componente                             | Paquete WinX                       | Stage                 |
| -------------------------------------- | ---------------------------------- | --------------------- |
| Git 2.45+                              | `winx-git`                         | 0                     |
| Git LFS                                | `winx-git-lfs`                     | 0                     |
| `minisign`                             | `winx-minisign`                    | 0 (firma de `.wxapp`) |
| `openssl` / `libssl-dev`               | `winx-openssl-dev`                 | 1                     |
| `gnupg2` (verificar tarballs upstream) | `winx-gnupg`                       | 1                     |
| `b2sum` (coreutils), `sha256sum`       | parte de `winx-coreutils` (Tier 1) | 0                     |

#### 11.2.7 Lenguajes auxiliares y scripts

| Componente                        | Paquete WinX             | Notas                                                                                                                                                           |
| --------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bash (`/bin/sh` POSIX-compatible) | parte de Tier 1          | requerido por mkosi y scripts de hook                                                                                                                           |
| Python 3.12 + venv + pip          | `winx-python3`           | scripts de build, mkosi config, tests                                                                                                                           |
| Perl 5.38                         | `winx-perl`              | algunos scripts Kbuild (`scripts/kconfig/`, `scripts/checkpatch.pl`) lo requieren                                                                               |
| `shellcheck`                      | `winx-shellcheck`        | lint scripts bash de build                                                                                                                                      |
| PowerShell 7+                     | **no portado por ahora** | PowerShell es host-side (PROJECT-GUIDELINES §3.4). En WinX self-hosting los scripts equivalentes serín `.sh`. Evaluar `pwsh` para WinX en una fase posterior. |

#### 11.2.8 IDEs y editores (calidad de vida, no obligatorios para build)

| Componente                | Paquete WinX                        | Tier | Notas                         |
| ------------------------- | ----------------------------------- | ---- | ----------------------------- |
| VSCodium                  | `winx-vscodium`                     | 4    | ya planificado en docs Tier 4 |
| Vim / Neovim              | `winx-vim` / `winx-neovim`          | 4    |                               |
| Qt Creator                | `winx-qtcreator`                    | 4    | dev Tier 2 sobre WinX         |
| `clangd`, `rust-analyzer` | `winx-clangd`, `winx-rust-analyzer` | 4    | LSP                           |

### 11.3 Metapaquetes

Para reducir la fricción del usuario, agrupar en metapaquetes Tier 4:

| Metapaquete             | Stage objetivo | Contiene                                                                                                                                                                                                                                               |
| ----------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `winx-devkit-apps`      | 0              | git, bun, minisign, b2sum, vscodium, rust-analyzer                                                                                                                                                                                                     |
| `winx-devkit-userspace` | 1              | apps + gcc + llvm + binutils + rust + zig + make + cmake + ninja + meson + autotools + ccache + sccache + winx-jr-dev (Bun fork + WPE WebKit + Biome) + glibc-dev + kernel-headers + winx-nt-sdk + git-lfs + openssl-dev + python3 + perl + shellcheck |
| `winx-devkit-iso`       | 2              | userspace + mkosi + systemd-tools + xorriso + grub-tools + mtools + dosfstools + squashfs + zstd + cpio + xz + ovmf + qemu + bwrap + podman                                                                                                            |
| `winx-devkit-ci`        | 3              | iso + libvirt + runner agent + cache server client                                                                                                                                                                                                     |

Instalación esperada (CLI Tier 1):

```
winxos-pkg install winx-devkit-apps        # Stage 0
winxos-pkg install winx-devkit-userspace   # Stage 1
winxos-pkg install winx-devkit-iso         # Stage 2
winxos-pkg install winx-devkit-ci          # Stage 3
```

### 11.4 Requisitos del propio Tier 0/1 para soportar Perfil F

Para que WinX pueda **albergar** estos builds (no solo ejecutarlos como apps), el kernel y Tier 1 deben cumplir:

- **POSIX userland completo** en Tier 1: `bash` (o `dash`+`bash` compat), `coreutils`, `findutils`, `grep`, `sed`, `awk`, `tar`, `gzip`, `xz`, `bzip2`, `zstd`, `patch`, `diff`, `which`, `file`. Sin esto, `configure` scripts, Kbuild y mkosi no corren.
- **OverlayFS, FUSE, loop devices, KVM, namespaces, cgroups v2** habilitados en `kernel/Kconfig.winx`. Sin esto, mkosi/podman/nspawn no funcionan.
- **`/proc`, `/sys`, `/dev/shm`, `/tmp` (tmpfs)** correctamente montados por `winxos-init`.
- **Filesystem case-sensitive** por defecto en `/home` y `/build` (no como NTFS por defecto). Imprescindible para clonar repos upstream.
- **Locales UTF-8** funcionales (`en_US.UTF-8`, `es_ES.UTF-8` mínimo). Build de glibc, Qt, etc. los exige.
- **Kernel headers UAPI** instalables como paquete (`winx-kernel-headers`), publicados por el build de Tier 0.
- **`/etc/os-release` con `ID=winx`** (gap H5 de PENDIENTES) — mkosi y configure scripts usan esto para distinguir distro.
- **Sistema de paquetes (`winxos-pkg`) con resolución de dependencias build-time** (`Build-Depends:` en manifiestos `.wxpkg`).
- **Límite de procesos / ulimits** generosos por defecto en sesiones de usuario (Kbuild lanza miles de procesos).

Si algo de esto se omite, Perfil F queda bloqueado en el stage afectado. Auditar al cerrar Tier 1 con un checklist específico.

### 11.5 Reglas inamovibles del Perfil F

Independientemente del stage alcanzado:

- **Reproducibilidad bit-a-bit obligatoria** — un build de Tier 0 sobre WinX debe dar el mismo hash que sobre Perfil A/E para el mismo commit + `SOURCE_DATE_EPOCH`. Es el criterio que define que un stage está cerrado.
- **CI gate `verify-reproducible-self-hosted`** (análogo a `verify-reproducible-no-cache` de ADR-0017): construir en runner WinX y comparar hash contra Perfil E Linux. Bloqueante para promover el stage.
- **`winx-devkit` no entra en la ISO base** (sigue siendo Tier 4 / addon). La ISO `winx-minimal` no lleva compilador.
- **Privacidad** (ADR-0003): los paquetes del devkit no contactan servicios cloud propios (cargo, npm, etc. configurados con mirrors locales o whitelisted opt-in).
- **Compatibilidad de syscalls**: si el build necesita una syscall Linux que WinX aún no provee, **se documenta y se añade al kernel** — prohibido shimear desde userspace.
- **No usar emulación cruzada para builds de release**: un release `aarch64` se construye en WinX `aarch64` nativo, no en WinX `x86_64` con QEMU user.

### 11.6 Roadmap orientativo (no compromiso)

| Hito WinX                                               | Stage Perfil F alcanzable          |
| ------------------------------------------------------- | ---------------------------------- |
| v0.5 — Tier 0 + Tier 1 mínimo + Tier 2 básico booteable | Stage 0 (apps `.wxapp`)            |
| v1.0 — ISO base estable, Tier 2/3 completos             | Stage 1 (userspace dev sobre WinX) |
| v1.x — Devkit ISO maduro, mkosi sobre WinX              | Stage 2 (full self-hosting)        |
| v2.x — CI WinX-on-WinX en producción                    | Stage 3                            |

### 11.7 Acciones derivadas (añadir a PENDIENTES.md)

Ver sección 9 actualizada de [PENDIENTES.md](../archivo/docs/PENDIENTES.md). Resumen:

- F1: definir spec del metapaquete `winx-devkit-*` y sus `Build-Depends`.
- F2: para cada herramienta listada en §11.2, decidir origen (cross-compilada desde Linux, port directo, o fork) y registrarla en `docs/06_Fuentes_OSS.md`.
- F3: auditoría de §11.4 al cerrar Tier 1 (checklist self-hosting).
- F4: CI job `verify-reproducible-self-hosted` y runner WinX.
- F5: ADR formal "WinX como host de desarrollo (self-hosting)" cuando se apruebe el plan.
- F6: decidir si `pwsh` se porta a WinX (opcional; equivalencia con bash es suficiente para builds).

---

## 12. Restricciones que **no** cambian

Independientemente del host elegido, siguen vigentes:

- **Build oficial firmado**: siempre en Linux (CI o Perfil A). No se firma desde Windows/macOS workstation.
- **Reproducibilidad**: hash bit-a-bit verificado por `verify-reproducible-no-cache` (ADR-0017). No depende del host de origen.
- **Política asm** (kernel/README.md): aplica igual en todos los hosts.
- **§8.3 PROJECT-GUIDELINES**: las restricciones a agentes IA no cambian por host.
- **Multi-arch obligatorio** (PROJECT-GUIDELINES §4): x86_64 + aarch64 testeados antes de merge, vengan de donde vengan.
- **Privacidad** (ADR-0003): cero telemetría desde cualquier host de dev. Caché compartida opcional sólo en CI controlado.

---

## 13. Recomendación final

1. **Hoy** (sesión actual): adoptar de facto el modelo segmentado. El equipo / agentes IA dedicados a Tier 0 trabajan en Linux nativo o WSL2; el resto puede usar Windows/macOS sin penalización si consumen bundles firmados de Tier 0/1.
2. **Antes de cerrar Tier 0**: cerrar acciones H1, H2, H3 (Makefile raíz + spec de bundle + key management). Sin eso, "trasladar Tier 0 al resto de hosts" no es operativamente posible.
3. **Antes de v0.1 ISO**: scripts bootstrap (H4) y validación de compatibilidad inter-tier (H8).
4. **Cuando esté maduro**: si el modelo demuestra valor, formalizar como ADR (H6).
5. **Self-hosting (Perfil F)**: arrancar **ya** la spec del metapaquete `winx-devkit-*` (F1) y catalogar el origen de cada herramienta (F2). El resto (F3–F6) se va activando según los hitos del roadmap §11.6. No retrasar la decisión hasta v1.0: cada Tier 1/2/3 que se desarrolle debe documentar cómo se compilará sobre WinX en su momento.

---

**Última actualización**: 25 de mayo de 2026
**Owner**: equipo infra + maintainers por tier
**Documentos relacionados**: [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md), [decisions/ADR-0046-virtualbox-cli-iso-testing.md](decisions/ADR-0046-virtualbox-cli-iso-testing.md), [decisions/ADR-0012-tier0-artifact-cache.md](decisions/ADR-0012-tier0-artifact-cache.md), [PENDIENTES.md](../archivo/docs/PENDIENTES.md)
