# ADR-0021: Elección de libc — glibc vs musl para userspace WinX

- **Estado**: aceptado (aprobación humana 2026-05-29, §8.3)
- **Tier afectado**: 1 (base userspace), con impacto indirecto en 2/3/4
- **Autores**: @core-team
- **Fecha**: 2026-05-22

## Contexto

WinX userspace (Tier 1+) necesita una libc POSIX que sirva de base a:

- `winx-libc` (capa estable consumida por `ntdll`, `csrss`, `winxos-init`, `winxos-pkg`, `winxos-services`).
- Wine forkeado (Tier 2 Win32 personality).
- Toolchain cross (`x86_64-winx-linux-gnu`, `aarch64-winx-linux-gnu`).
- Binarios reproducibles bajo mkosi + SOURCE_DATE_EPOCH.

La decisión condiciona ABI, tamaño de la ISO, compatibilidad con software OSS upstream y la facilidad de empaquetar Tier 4 (`.wxpkg`). Los dos candidatos OSI-approved relevantes son:

- **glibc 2.40** (LGPL-2.1+) — referencia GNU, máxima compatibilidad.
- **musl 1.2.x** (MIT) — minimalista, static-link friendly, una sola implementación.

Otras opciones (bionic, picolibc, newlib) se descartan por nicho (Android, embedded sin POSIX completo) o licencias problemáticas para nuestros tiers.

Restricciones obligatorias:

- Multi-arch `x86_64-linux-gnu` + `aarch64-linux-gnu` (ADR-0002).
- Cero telemetría (ADR-0003) — ninguna libc añade telemetría hoy, pero el fork debe poder eliminar futuras intrusiones.
- Reproducible builds (ADR-0045) — la libc debe construirse de forma determinista.
- Compatible con Wine 11 y con software OSS upstream (LibreOffice, VSCodium, OBS Studio).
- Permitir vincular software LGPL/GPL sin contaminar componentes MIT del Tier 1.

## Decisión

**Adoptar glibc 2.40 como libc por defecto del userspace WinX** (Tier 1+), forkeado bajo `subsystems/winx-libc/` con parches mínimos publicados como serie quilt.

**musl 1.2.x se mantiene como segundo target soportado** sólo para:

- Binarios estáticos de rescate en `initramfs` (`busybox`-equivalente, `winx-rescue`).
- Imágenes "minimal" experimentales en `addons/` (no en la ISO base v1.0).

El cross toolchain primario es por tanto:

```
x86_64-winx-linux-gnu   (glibc 2.40)
aarch64-winx-linux-gnu  (glibc 2.40)
```

Con sysroots musl opcionales bajo `toolchain/cross/musl/{x86_64,aarch64}/` para builds de rescate.

`winx-libc` actúa como **capa fina** que re-exporta símbolos glibc estables y prohíbe el uso directo de extensiones GNU desde Tier 1 (excepto donde se documente explícitamente en `subsystems/winx-libc/ALLOWED_EXTENSIONS.md`).

## Alternativas consideradas

### Alternativa A — musl como única libc (rechazada)

- **Pros**:
  - Licencia MIT pura, compatible con todo el stack WinX original.
  - Codebase ~10× más pequeño que glibc, auditable.
  - Static linking trivial; binarios autocontenidos sin dependencias dinámicas.
  - Sin telemetría histórica, sin extensiones GNU "sorpresa".
- **Contras**:
  - Wine 11 asume símbolos glibc (`__libc_start_main`, NPTL specifics, `dlinfo`, `glob` con flags GNU); requiere parches no-triviales.
  - `nss`/`getaddrinfo` no resuelve mDNS, `nss-systemd`, `nsswitch.conf` con módulos arbitrarios — relevante para JarWinX Mesh y systemd-resolved.
  - Performance: `malloc` musl es ~10-20% más lento que ptmalloc/glibc bajo cargas multi-thread (LibreOffice, Bun, Wine).
  - Algunos paquetes OSS (Java, .NET 8, Chromium-based) requieren patches específicos para musl o no compilan.
  - Locales musl son un subset; UTF-8 i18n más limitado que glibc.
- **Descartada porque**: el coste de portar Wine y mantener compatibilidad con el catálogo OSS objetivo (LibreOffice, VSCodium, OBS, Bun fork) excede el beneficio en tamaño/licencia. La compatibilidad Win32-via-Wine es un objetivo central de WinX (ADR-0009).

### Alternativa B — glibc en todo el sistema (rechazada parcialmente)

- **Pros**:
  - Compatibilidad máxima con upstream Linux/Wine/Rust/Bun.
  - NPTL maduro, mejor performance en multi-thread.
  - Locales y `nss` completos.
  - Ecosistema OSS asume glibc por defecto.
- **Contras**:
  - LGPL-2.1+ obliga a linking dinámico de software propietario (no aplica a WinX que es MIT, pero sí a Tier 4 addons cerrados que algún ISV pudiera empaquetar — mitigado documentando que los `.wxpkg` deben enlazar dinámicamente).
  - Tamaño: libc.so.6 + libm + libpthread + libdl ≈ 4–5 MB por arch en la ISO.
  - Codebase grande, superficie de auditoría mayor.
  - Compilación reproducible requiere `SOURCE_DATE_EPOCH` + parches conocidos (ya manejado en mkosi).
- **Descartada para initramfs/rescate** por tamaño y por la imposibilidad práctica de hacer static-link clean de glibc en binarios autosuficientes. Se acepta como **libc principal del Tier 1+** por las razones citadas en *Decisión*.

### Alternativa C — Híbrido: musl en initramfs + glibc en sistema (aceptada como parte de la decisión)

Esta es efectivamente la decisión final: glibc como base y musl como herramienta de rescate específica.

## Consecuencias

### Positivas

- Wine 11 se porta sin parches anti-musl; aceleramos Tier 2.
- Bun fork (`winx-jr`) compila contra glibc upstream sin divergir.
- JarWinX Server, JarWinX Meet y demás Tier 3 heredan locales y resolver completos.
- `winx-rescue` initramfs se mantiene <2 MiB gracias a musl static.
- Cross-toolchain `winx-linux-gnu` se alinea con triplets estándar de la comunidad.

### Negativas / riesgos

- ISO base v1.0 paga ~5 MiB extra por arch frente a un sistema musl-only.
- `winx-libc` debe documentar y vigilar el subset de extensiones GNU permitidas (riesgo de "fugas" GNUism a Tier 1 puro).
- Forks de glibc requieren disciplina de cherry-pick y CI reproducible (ya cubierto por ADR-0045 y ADR-0005).
- LGPL de glibc obliga a vendor cumplir con linking dinámico para cualquier `.wxpkg` propietario (riesgo bajo: ecosistema objetivo es OSS).

### Acciones derivadas

- [ ] Crear `subsystems/winx-libc/` con stub `Cargo.toml` (FFI) y `README.md` apuntando al fork glibc en `repos/glibc-fork/` (pendiente de vendoring upstream).
- [ ] Añadir `toolchain/cross/glibc/{x86_64,aarch64}/` con sysroots reproducibles (mkosi recipe).
- [ ] Crear `toolchain/cross/musl/{x86_64,aarch64}/` para builds de `winx-rescue`.
- [ ] Documentar `subsystems/winx-libc/ALLOWED_EXTENSIONS.md` (lista cerrada de GNUism permitidos en Tier 1).
- [ ] Añadir `repos/glibc-2.40/` como submódulo o tarball pinneado al iniciar Fase 6 (winx-libc).
- [ ] Actualizar `docs/06_Fuentes_OSS.md` con la entrada glibc 2.40 (LGPL-2.1+, dynamic-link only).
- [ ] CI: añadir job `glibc-reproducibility` que compile glibc dos veces y compare hashes.

## Verificación

- `make iso-x86_64-minimal` y `make iso-aarch64-minimal` enlazan dinámicamente contra `libc.so.6` glibc 2.40 (verificable con `readelf -d`).
- `winx-rescue.initramfs` enlaza estáticamente contra musl (`file winx-rescue` debe reportar "statically linked").
- Reproducibilidad: dos runs de `mkosi build` producen sha256 idéntico para `libc.so.6` y para `winx-rescue`.
- Compatibilidad: `wine notepad.exe` funciona en ISO base sin warnings de símbolos no resueltos.
- Auditoría de extensiones GNU: `tools/check-gnu-extensions.sh` (a crear) escanea `subsystems/winx-libc/` y reporta uso fuera de la allow-list.

## Referencias

- Documentos: [02_Sistema_Base.md](../02_Sistema_Base.md), [06_Fuentes_OSS.md](../06_Fuentes_OSS.md), [11_UpstreamSyncPolicy.md](../11_UpstreamSyncPolicy.md)
- ADRs relacionados: ADR-0002 (multi-arch), ADR-0009 (Linux base + WinX-NT), ADR-0045 (reproducible builds), ADR-0004 (licencias), ADR-0005 (upstream sync)
- Upstream: <https://sourceware.org/glibc/> · <https://musl.libc.org/>
