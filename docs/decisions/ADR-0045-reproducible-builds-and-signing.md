# ADR-0045: Builds reproducibles con mkosi + SOURCE_DATE_EPOCH + firma minisign

- **Estado**: aceptado
- **Tier afectado**: transversal (build / release)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [05_ISO_v1_MVP.md §3](../05_ISO_v1_MVP.md), [07_WinXOS_StoreAndUpdate.md §7](../07_WinX_StoreAndUpdate.md), [ADR-0044](ADR-0044-store-and-update-server.md)

---

## Contexto

Un SO orientado a privacidad y compliance debe permitir que **terceros independientes verifiquen** que el binario distribuido procede del código fuente publicado. La cadena de suministro moderna (xz-utils CVE-2024-3094, SolarWinds, etc.) demuestra que sin reproducibilidad no hay forma escalable de detectar manipulaciones.

Opciones de packaging de ISO evaluadas:

- **A. debootstrap + scripts ad-hoc.** Histórico, frágil, no determinista.
- **B. mkosi (systemd).** Declarativo, soporta reproducible builds, multi-arch nativo, firmas integradas.
- **C. Yocto.** Muy potente pero complejo, curva alta, overkill para nuestro perfil.
- **D. Bazel hermetic builds.** Excelente para deltas pequeños pero introduce Bazel como dependencia transversal, demasiada superficie.

Opciones de firma:

- **GPG**: estándar pero superficie de ataque grande (claves long-lived, agentes, formato complejo).
- **minisign / signify**: simple, Ed25519, sin agente, formato fácil de auditar. **Elegida** (alineado con [ADR-0044](ADR-0044-store-and-update-server.md) que ya la usa para Store/Update).

## Decisión

### 1. mkosi como ISO builder oficial

- Configs en `toolchain/mkosi/`:
  - `mkosi.defaults`
  - `mkosi.x86_64.conf`
  - `mkosi.aarch64.conf`
  - `variants/{minimal,desktop,ai}.conf`
- Variantes:
  - **minimal**: Tier 0 + Tier 1 + winx-cmd.
  - **desktop**: + Tier 2.
  - **ai**: + Tier 3 JarWinX Shell + Ollama + modelos opcionales.
- Cada release oficial produce **6 ISOs**: `{x86_64, aarch64} × {minimal, desktop, ai}`.

### 2. Reproducibilidad

- **`SOURCE_DATE_EPOCH`** fijado por release (`toolchain/reproducible-build/SOURCE_DATE_EPOCH`).
- Toolchain pinned: GCC 13.x, Clang/LLVM 18, Rust 1.79+ (MSRV), Zig 0.13, todos con versión exacta congelada por release.
- Build hermético: sin red durante la fase de build (excepto descarga inicial de submódulos por hash). Caché local de fuentes en `toolchain/sources/` con SHA-256 verificado.
- Determinismo:
  - `strip` con `--enable-deterministic-archives`.
  - `tar` con `--sort=name --mtime=@$SOURCE_DATE_EPOCH --owner=0 --group=0 --numeric-owner`.
  - `zstd` con flags deterministas.
  - `mksquashfs` con `-fixed-time $SOURCE_DATE_EPOCH -all-root`.
- **Verificación CI obligatoria**: `toolchain/reproducible-build/build-twice.sh` y `compare-runners.sh` deben producir el **mismo hash SHA-256** para los 6 artefactos. Bloquea release si falla.
- **diffoscope** en caso de divergencia (`toolchain/reproducible-build/diffoscope.sh`).

### 3. Firma minisign

- Algoritmo: **Ed25519** (minisign).
- Tres pares de claves separadas, todas offline:
  - `iso.key` / `iso.pub` — firma ISOs WinX.
  - `store.key` / `store.pub` — firma metadatos y paquetes del Store (ver [ADR-0044](ADR-0044-store-and-update-server.md)).
  - `update.key` / `update.pub` — firma manifests del System Update.
- Claves privadas en **host air-gapped** (laptop dedicado, sin red, cifrado disco completo, llave física en caja fuerte).
- Claves públicas pinnedas en cliente: `toolchain/signing/public-keys/` + servidas en `https://keys.winxos.eu/` para usuarios.
- **Rotación**: documentada por release; cross-sign de la nueva con la anterior durante 90 días.
- Modelo de confianza: **TUF-lite** (root/targets/snapshot/timestamp) para Store/Update; ISOs son `*.iso.minisig` directos.

### 4. SBOM (Software Bill of Materials)

- Cada ISO publica un **SBOM SPDX 2.3 JSON** firmado adjunto: `winx-{variant}-{arch}-{ver}.spdx.json.minisig`.
- Generado por `syft` o equivalente sobre el rootfs final.
- Incluye versión exacta, licencia y SHA-256 de cada componente.

### 5. Verificación end-to-end por el usuario

```bash
# Descargar ISO + firma + clave pública pinned
curl -O https://winxos.eu/releases/v1.0/winx-desktop-x86_64-v1.0.iso
curl -O https://winxos.eu/releases/v1.0/winx-desktop-x86_64-v1.0.iso.minisig
curl -O https://keys.winxos.eu/iso.pub

# Verificar firma
minisign -Vm winx-desktop-x86_64-v1.0.iso -p iso.pub

# (Opcional) Reproducir el build
git clone --branch v1.0 https://github.com/winx-org/winx
cd winx && make iso-x86_64-desktop
# El SHA-256 debe coincidir con el publicado.
```

## Alternativas consideradas

### Alternativa A — debootstrap + scripts ad-hoc
- Pros: conocido, base de muchas distros.
- Contras: no determinista; frágil ante cambios de versión de herramientas; mantenimiento costoso; sin reproducibilidad sin trabajo extra enorme.
- **Descartada**: el no-determinismo es un bloqueador fundamental.

### Alternativa B — Yocto / OpenEmbedded
- Pros: extremadamente potente; reproducibilidad integrada; usado en embedded.
- Contras: curva de aprendizaje muy alta; Yocto introduce su propia complejidad como dependencia transversal; más adecuado para embedded que para desktop completo.
- **Descartada**: overkill para el perfil de WinX; mkosi es suficiente y más simple.

### Alternativa C — Bazel hermetic builds
- Pros: excelente reproducibilidad; builds incrementales eficientes.
- Contras: Bazel es una dependencia transversal enorme; integración con el ecosistema Rust/Cargo/Zig es compleja; no hay soporte nativo de ISOs.
- **Descartada**: la complejidad de Bazel no aporta suficiente valor adicional sobre mkosi + cargo/make convencional.

### Alternativa de firma — GPG
- Pros: estándar ampliamente conocido; infraestructura PKI madura.
- Contras: claves long-lived con agentes complejos; superficie de ataque grande (keyservers, subclaves, expiración); auditabilidad del formato compleja.
- **Descartada**: minisign/Ed25519 es más simple, más seguro y más auditable para este caso de uso.

## Consecuencias

### Positivas

- Verificación independiente por terceros: cualquiera puede reproducir y comparar.
- Detección automática de tampering en CI (release bloqueado si hash diverge).
- SBOM facilita auditorías de compliance y respuesta a CVEs (incluido el escenario xz-utils).
- minisign reduce drásticamente la superficie de gestión de claves vs GPG.

### Negativas / riesgos

- Coste de mantener determinismo en cada nuevo componente (cada herramienta debe respetar `SOURCE_DATE_EPOCH`, `LC_ALL=C.UTF-8`, ordenación estable). Documentar en `toolchain/reproducible-build/README.md`.
- Algunos forks upstream introducen no-determinismo (timestamps, paths absolutos en `__FILE__`). Mitigación: parches específicos + `BUILD_PATH_PREFIX_MAP`.
- Rotación de claves minisign es operación humana, no automatizable por agentes ([.github/PROJECT-GUIDELINES.md §8.3](../../.github/PROJECT-GUIDELINES.md)).

### Acciones derivadas

- [ ] Implementar `toolchain/reproducible-build/build-twice.sh` y `compare-runners.sh`.
- [ ] Implementar `toolchain/reproducible-build/diffoscope.sh` para diagnóstico de divergencias.
- [ ] Generar par de claves `iso.key/iso.pub`, `store.key/store.pub`, `update.key/update.pub` en host air-gapped antes de v0.1 público.
- [ ] Configurar `toolchain/reproducible-build/SOURCE_DATE_EPOCH` para el primer release.
- [ ] Integrar SBOM (syft) en el pipeline de release.

## Verificación

- `toolchain/reproducible-build/compare-runners.sh v0.1` devuelve SHA-256 idéntico para las 6 ISOs desde dos runners distintos.
- `minisign -Vm winx-desktop-x86_64-v1.0.iso -p iso.pub` devuelve exit 0.
- `diffoscope winx-desktop-x86_64-{run1,run2}.iso` devuelve sin diferencias.
- `cat toolchain/reproducible-build/SOURCE_DATE_EPOCH` está fijado (valor ≤ fecha del primer commit de la release).

## Referencias

- [05_ISO_v1_MVP.md §3](../05_ISO_v1_MVP.md) — estrategia de builds.
- [07_WinXOS_StoreAndUpdate.md §7](../07_WinX_StoreAndUpdate.md) — gestión de claves Store/Update.
- [ADR-0044](ADR-0044-store-and-update-server.md) — minisign en backends.
- Reproducible Builds project: [reproducible-builds.org](https://reproducible-builds.org).
- TUF (The Update Framework): [theupdateframework.io](https://theupdateframework.io).
