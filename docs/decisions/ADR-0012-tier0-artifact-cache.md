# ADR-0012: Caché de artefactos Tier 0 y reutilización en builds de ISO

- **Estado**: aceptado
- **Tier afectado**: 0 (kernel) + transversal (toolchain / release)
- **Autores**: @core-team
- **Fecha**: 2026-05-25
- **Supersedes**: —
- **Extiende**: [ADR-0045](ADR-0045-reproducible-builds-and-signing.md)
- **Documentos relacionados**: [ADR-0009](ADR-0009-linux-base-and-winx-nt.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md), [kernel/README.md](../../kernel/README.md)

---

## Contexto

Tier 0 (Linux fork + WinX-NT built-in + HAL + AKI módulo) tiene un tiempo de build no trivial (~10 min con caché caliente, mucho más en limpio). Una vez que el árbol Tier 0 se estabiliza para una release o iteración:

- Las builds de **ISO** (`mkosi`) y de **System Update** consumen siempre el mismo `vmlinux` + `aki.ko` + objetos HAL.
- Los desarrolladores que iteran en Tier 1+ no necesitan rebuild de Tier 0 en cada ciclo.
- CI lanza múltiples jobs (lint, test, ISO ×6) que hoy reconstruirían Tier 0 redundantemente.

Hoy no hay política escrita sobre **reutilización de artefactos**. [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) cubre **reproducibilidad** (mismo output dado mismo input) y exige *"build hermético sin red durante build"*. Una caché de artefactos prebuilt **no contradice** ADR-0045 — precisamente porque la reproducibilidad garantiza `cache(hash(inputs)) == rebuild(inputs)` byte-a-byte — pero hay que declarar la compatibilidad explícitamente y fijar la política de cache-key, firma, retención y boundary con `mkosi`.

Alternativas evaluadas:

- **A. Sin caché, rebuild siempre.** Más simple pero coste alto en tiempo CI y DX.
- **B. Solo caché local (`ccache`/`sccache`).** Cubre incremental del dev, no compartido entre runners ni con `mkosi`. Insuficiente.
- **C. Caché de artefactos compartida (local + remota opcional), clavada por hash de entradas, firmada por clave dedicada.** **Elegida.**
- **D. Distribuir `vmlinux` como blob upstream tipo "WinX SDK".** Posible en v1.x cuando la ABI sea pública; prematuro para v1.0.

## Decisión

### 1. Capas de caché

Tres niveles, todos opcionales y reconstruibles desde fuente:

| Nivel | Para | Backend | Granularidad |
|---|---|---|---|
| **L0 — Kbuild/Make** | Incremental dev individual | `kernel/build/$ARCH/` | Por archivo objeto |
| **L1 — ccache/sccache** | Acelera recompilaciones limpias del mismo dev | `~/.cache/ccache/` (dev), `toolchain/cache/cc/` (CI) | Por traducción C/Rust |
| **L2 — Artefactos Tier 0** (nuevo) | Compartida CI ↔ dev ↔ `mkosi` ↔ Update | `toolchain/cache/artifacts/` local + MinIO opcional (`s3://winx-build-cache/`) | Por artefacto final |

### 2. Artefactos L2 cacheables

Solo intermedios y binarios Tier 0 **no firmados de release**:

```
vmlinux-$ARCH-$CACHEKEY               # kernel monolítico (winx-nt built-in)
System.map-$ARCH-$CACHEKEY
aki.ko-$ARCH-$CACHEKEY                # módulo AKI
hal-$ARCH.a-$CACHEKEY                 # static lib HAL
winx-nt-$ARCH.tar.zst-$CACHEKEY       # objetos intermedios (opcional)
modules/$ARCH/$CACHEKEY/*.ko          # otros módulos kernel
```

**Prohibido cachear**:

- ISOs (`*.iso`) y sus firmas `*.minisig`.
- SBOM SPDX firmado.
- Cualquier artefacto que entre en `out/` para release directo.

Razón: los artefactos de release se firman con `iso.key` (offline, air-gapped) por humano. Inyectarlos desde caché viola el modelo de confianza de ADR-0045.

### 3. Cache key

```
CACHEKEY = blake2b-128(
    toolchain_pin_sha          ||   # toolchain/reproducible-build/TOOLCHAIN.lock
    kernel_source_tree_sha     ||   # git rev-parse HEAD:kernel/
    linux_fork_patches_sha     ||   # sha de kernel/linux-fork/patches/*.patch
    kconfig_winx_sha           ||   # kernel/Kconfig.winx + variant config
    arch                       ||   # x86_64 | aarch64
    source_date_epoch
)
```

Trunca a 128 bits hex (32 chars). Cambio en **cualquier** entrada → cache miss → rebuild + repopulate.

### 4. Boundary con `mkosi`

`toolchain/mkosi/hooks/prepare-kernel.sh`:

```
if artifact_exists(vmlinux-$ARCH-$CACHEKEY):
    cp from cache → mkosi rootfs
else:
    make -C kernel ARCH=$ARCH
    cache populate
```

`mkosi.*.conf` declara dependencia por hash, no por ruta volátil.

### 5. Firma de artefactos cacheados

- Par de claves **dedicado**: `cache.key` / `cache.pub`.
- **NO** se usa `iso.key`, `store.key` ni `update.key` (separación estricta de dominios).
- `cache.key` puede vivir online en infra CI (no es air-gapped); rotación mensual o ante incidente.
- Cada artefacto cacheado se acompaña de `<artefacto>.minisig` con `cache.key`.
- Cliente (Makefile / `mkosi` hook) verifica firma antes de usar.
- Cache miss si firma inválida o clave revocada.

### 6. Verificación con ADR-0045

La caché es **optimización**. La invariante de reproducibilidad sigue siendo:

> `build-twice.sh` en runners aislados con **caché vacía** debe producir el mismo SHA-256.

CI ejecuta:

- **Jobs normales**: con caché L2 habilitada (rápido).
- **Job de verificación reproducible** (al menos uno por release): caché L2 deshabilitada (`WINX_CACHE=off`), build desde cero, compara hashes con artefactos firmados.

Si el job reproducible falla, **el release se bloquea** aunque la caché funcione.

### 7. Retención y GC

| Backend | Retención | GC |
|---|---|---|
| `toolchain/cache/artifacts/` local | 30 días | LRU por mtime |
| MinIO `winx-build-cache` remoto | 180 días | Lifecycle rule + LRU |
| Artefactos referenciados por release tag activo | indefinido | nunca purgados mientras tag exista |

### 8. Invalidación explícita

Cualquier cambio en estos paths invalida **toda** la caché Tier 0 de la arch afectada:

- `kernel/winx-nt/syscalls.def` (ABI freeze — invalida ambas arch)
- `kernel/Kconfig.winx`
- `kernel/linux-fork/patches/*.patch`
- `kernel/hal/<arch>/**`
- `toolchain/reproducible-build/TOOLCHAIN.lock`
- `toolchain/reproducible-build/SOURCE_DATE_EPOCH`

Implementación: el `CACHEKEY` ya incorpora estos hashes; el cambio fuerza miss automáticamente.

### 9. Variables de entorno

| Variable | Valores | Default | Efecto |
|---|---|---|---|
| `WINX_CACHE` | `on` \| `off` \| `read-only` | `on` | Habilita L2 |
| `WINX_CACHE_DIR` | path | `toolchain/cache/artifacts/` | Backend local |
| `WINX_CACHE_REMOTE` | `s3://...` o vacío | vacío | Backend remoto opcional |
| `WINX_CACHE_PUBKEY` | path a `cache.pub` | `toolchain/signing/public-keys/cache.pub` | Verificación |

## Consecuencias

### Positivas

- Builds de ISO ×6 reutilizan el mismo `vmlinux` por arch → reducción estimada 60-80% en wall-time CI por release.
- Devs de Tier 1+ no recompilan Tier 0 salvo cambio real en sus inputs.
- Compatible con ADR-0045: la caché es indistinguible del rebuild gracias a la reproducibilidad.
- Boundary claro de seguridad: claves separadas, artefactos de release nunca cacheados.

### Negativas / riesgos

- Superficie de cache poisoning si `cache.key` se compromete. Mitigación: rotación mensual, scope reducido (solo intermedios), job reproducible sin caché como invariante.
- Coste de mantener el `CACHEKEY` correcto al añadir nuevas entradas que afecten al build (nueva variante de Kconfig, nuevo patch). Mitigación: tests en CI que comparan `make cache-key` antes y después de un cambio esperado.
- Complejidad operativa adicional (backend MinIO, GC, rotación). Mitigación: backend remoto es **opcional**; el L2 local funciona standalone.

### Acciones derivadas

- [ ] Añadir target `cache-key` al `kernel/Makefile` (imprime `CACHEKEY` calculado).
- [ ] Añadir target `install-artifacts DEST=...` al `kernel/Makefile`.
- [ ] Documentar `ccache`/`sccache` y `WINX_CACHE_*` en `kernel/README.md`.
- [x] Crear `toolchain/cache/README.md` con layout y comandos de GC + `gc.sh` (LRU 30d, dry-run/--apply) + `.gitignore`. (2026-06-27)
- [ ] Crear hook `toolchain/mkosi/hooks/prepare-kernel.sh` (cuando exista `toolchain/mkosi/`).
- [ ] Generar par `cache.key` / `cache.pub` y publicar `cache.pub` en `toolchain/signing/public-keys/`.
- [ ] Añadir CI job `verify-reproducible-no-cache` que corre con `WINX_CACHE=off`.

## Verificación

- CI normal: hit-rate de caché reportado por release (target > 80% en builds de ISO).
- CI reproducible: `build-twice.sh` con `WINX_CACHE=off` produce hashes idénticos (bloquea release si no).
- Auditoría trimestral: rotación de `cache.key`, revisión de `winx-build-cache` por artefactos huérfanos.

## Referencias

- [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) — base de reproducibilidad que hace viable la caché.
- [ADR-0009](ADR-0009-linux-base-and-winx-nt.md) — qué es Tier 0.
- [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) — AKI es módulo separado (artefacto cacheable independiente).
- [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) — visión técnica Tier 0.
- [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md) — ISO build pipeline.
- [kernel/README.md](../../kernel/README.md) — documentación operativa kernel.
- Reproducible Builds: https://reproducible-builds.org
