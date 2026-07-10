# ADR-0006: WinX como host de desarrollo (self-hosting)

- **Estado**: aceptado
- **Tier afectado**: transversal (build / infra)
- **Autores**: @core-team
- **Fecha**: 2026-05-25
- **Supersedes**: —
- **Documentos relacionados**: [HOSTS.md](../HOSTS.md) §11, [specs/winx-devkit.md](../specs/winx-devkit.md), [specs/wxpkg-format.md](../specs/wxpkg-format.md), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md), [ADR-0012](ADR-0012-tier0-artifact-cache.md), [ADR-0002](ADR-0002-multi-architecture.md), [PENDIENTES.md](../../archivo/docs/PENDIENTES.md) §9.1 F1–F8

---

## Contexto

WinX se desarrolla hoy sobre **Windows 11 + WSL2** (host dev oficial,
PROJECT-GUIDELINES §3.4) o sobre **Linux Ubuntu/Debian** (CI runners). Esto
es una dependencia externa: el OS no puede construirse a sí mismo, lo cual:

- Limita la auditabilidad bit-a-bit (un compromiso del host upstream se
  propaga a las releases).
- Acopla la cadena de suministro a Microsoft (host dev) y a Canonical/Debian
  (runners CI).
- Bloquea la trazabilidad completa "source → bin" en la propia plataforma.

La meta documentada en [HOSTS.md](../HOSTS.md) §11 (Perfil F) es alcanzar
self-hosting completo en tres stages:

| Stage | Alcance | Hito |
|---|---|---|
| 0 | Build de apps Tier 4 (`.wxapp`) sobre WinX | v0.5 |
| 1 | Build de Tier 1/2/3 sobre WinX (kernel aún cross) | v1.0 |
| 2 | Build de Tier 0 sobre WinX, reproducible bit-a-bit | post-v1.0 |
| 3 | Runners CI oficiales corriendo sobre WinX | post-v1.0 |

El item F5 de [PENDIENTES.md](../../archivo/docs/PENDIENTES.md) requiere ADR formal que cierre
el plan. Este ADR lo hace.

## Decisión

WinX adopta **self-hosting progresivo** como objetivo arquitectónico. El plan
es vinculante en cuanto a metas; las fechas siguen siendo orientativas y
ligadas al roadmap del proyecto.

### Reglas vinculantes (aplicables desde ya)

1. **Toda spec Tier 1/2/3 nueva** debe documentar en su sección §7
   (Empaquetado) o §4 (Dependencias) cómo se construye sobre WinX cuando el
   stage correspondiente esté disponible. Si no es trivial, abrir gap.
2. El metapaquete **`winx-devkit-*`** ([specs/winx-devkit.md](../specs/winx-devkit.md))
   es el único canal soportado para self-hosting. Nada fuera de él.
3. El formato **`.wxpkg`** ([specs/wxpkg-format.md](../specs/wxpkg-format.md))
   incluye `[build_depends]` (§8.3) — campo obligatorio para paquetes que
   declaran soporte de build local. Sin él, el self-hosting no funciona.
4. Cada stage tiene un **CI gate bloqueante**: `verify-reproducible-self-hosted`
   construye en runner WinX (cuando exista) y compara hash contra el build
   Linux de referencia. Bit-identical o no se promueve el stage.
5. **Multi-arch obligatorio** ([ADR-0002](ADR-0002-multi-architecture.md)) se
   mantiene: cada stage debe alcanzarse en x86_64 **y** aarch64.
6. **Caché de artefactos Tier 0** ([ADR-0012](ADR-0012-tier0-artifact-cache.md))
   se reutiliza en builds self-hosted: el runner WinX consume `winx-tier0-*.tar.zst`
   firmado sin reconstruir el kernel cada vez (excepto en Stage 2).

### Plan por stage

#### Stage 0 — Apps `.wxapp` sobre WinX (v0.5)

- **Herramientas**: `winx-jr` + `winx-devkit-apps` (cubre TS + bundler Bun).
- **Resultado esperado**: cualquier app Tier 4 publicada como `.wxpkg` Type=app
  puede construirse y firmarse en una instalación WinX estándar sin red.
- **Bloqueantes cerrados por este ADR**: ninguno; depende sólo de cerrar
  [specs/wxpkg-format.md](../specs/wxpkg-format.md) §11 (Type=app) y de que
  `winx-jr` esté en v1.0 (gap J3.1 de su spec).

#### Stage 1 — Tier 1/2/3 sobre WinX (v1.0)

- **Herramientas**: `winx-devkit-userspace` (clang/gcc, cargo, qt6, cmake,
  ninja) + `winx-devkit-iso` (mkosi, ovmf) en modo "userspace only".
- **Kernel**: aún cross-compilado en perfil Linux; WinX importa el bundle Tier 0
  vía caché ADR-0012.
- **Checklist self-hosting** ([HOSTS.md](../HOSTS.md) §11.4 — gap F3) auditado
  como condición de salida.
- **Bloqueante**: `winxos-pkg` debe soportar `[build_depends]` (gap F8 — cerrado
  por [specs/wxpkg-format.md](../specs/wxpkg-format.md) §8.3).

#### Stage 2 — Tier 0 sobre WinX, reproducible (post-v1.0)

- **Herramientas**: stage 1 + kernel build chain completa (kbuild, llvm-mingw
  para apps Win32, zig 0.13 para cross PE).
- **Reproducibilidad**: el gate `verify-reproducible-self-hosted` debe
  producir hash idéntico al runner Linux de referencia. Diff > 0 bytes =
  bloqueo de release.
- **Riesgo abierto**: subsistemas con generadores no-deterministas (kbuild
  timestamps, debuginfo paths) requieren parches; trazados como gaps en
  [tier0-kernel.md](../specs/tier0-kernel.md).

#### Stage 3 — CI oficial sobre WinX (post-v1.0)

- Al menos **un** runner CI oficial corriendo sobre WinX para producir
  releases. Migración gradual desde Ubuntu runners.
- Los runners legacy Ubuntu se mantienen como **referencia de
  reproducibilidad** (no se apagan; sirven de control bit-a-bit).

## Alternativas consideradas

### Alternativa A — Self-hosting "big-bang" en v1.0
- **Pros**: hito vistoso, mensaje claro.
- **Contras**: requiere madurar Tier 0/1/2/3 + devkit + CI simultáneamente.
  Alto riesgo de retrasar v1.0.
- **Descartada porque**: el roadmap actual ya está ajustado y el self-hosting
  no aporta valor de usuario final que justifique bloquear v1.0.

### Alternativa B — No-self-hosting (aceptar dependencia permanente de Linux)
- **Pros**: simplicidad operativa indefinida.
- **Contras**: contradice el objetivo de auditabilidad total y soberanía de
  cadena de suministro. Hace WinX dependiente perpetuo de Ubuntu/Debian.
- **Descartada porque**: incompatible con la filosofía del proyecto
  (privacidad, soberanía, auditoría completa source→bin).

### Alternativa C — Self-hosting basado en Linux From Scratch sin distro
- **Pros**: máxima pureza.
- **Contras**: duplica esfuerzo con `winx-devkit-*` que ya planificamos;
  fragmenta la base.
- **Descartada porque**: `winx-devkit-*` ya cumple el rol, sin necesidad de
  segundo árbol.

## Consecuencias

### Positivas

- Roadmap self-hosting **explícito y vinculante** — cada Tier que se cierre
  audita su contribución al stage correspondiente.
- Auditoría completa source→binario alcanzable en Stage 2.
- Reducción progresiva de dependencia de toolchains externos.
- Posiciona WinX como OS auditable a nivel de cadena de suministro (raro en
  desktops mainstream).

### Negativas / riesgos

- Más trabajo de empaquetado: cada componente debe declarar `[build_depends]`
  correctos (gap W2 en `wxpkg-format.md`).
- CI más complejo: hay que mantener runners Linux **y** WinX en paralelo durante
  la transición.
- Kernel build reproducible es notoriamente difícil; Stage 2 puede atrasarse.
- Onboarding de contribuidores externos se mantiene en Linux/WSL2 hasta que
  Stage 1 sea estable; durante ese tiempo dos caminos coexisten.

### Acciones derivadas

- [ ] Marcar F5 cerrado en [PENDIENTES.md](../../archivo/docs/PENDIENTES.md) §9.1.
- [ ] Reabrir tracking de F3, F4, F7, F8, W2 con triggers actualizados.
- [ ] Cada nueva spec Tier 1/2/3 debe responder explícitamente en su §7 /
  §4 cómo se compila en cada stage.
- [ ] Cuando exista la primera ISO WinX bootable con `winx-devkit-apps`,
  ejecutar Stage 0 acceptance (build de `.wxapp` real) y publicar resultado.
- [ ] Diseñar el gate CI `verify-reproducible-self-hosted` (puede vivir como
  job opcional hasta Stage 1, luego bloqueante).
- [ ] Decidir si `pwsh` se porta a WinX (gap F6) — no bloqueante para ningún
  stage; bash cubre todos los scripts in-target.

## Verificación

- **Stage 0**: en CI, build de `apps/hello-wxapp` (sample del repo) corriendo
  dentro de QEMU WinX guest, produce `.wxpkg` Type=app firmado verificable
  con `winxos-pkg verify` sobre Linux host.
- **Stage 1**: gate `verify-reproducible-self-hosted` (modo no-bloqueante)
  compila `winx-explorer` en WinX runner y compara hash con build Linux.
- **Stage 2**: el mismo gate, ahora bloqueante, cubre `linux-fork` + `winx-nt`
  + `aki` + `hal` para las dos arquitecturas.
- **Stage 3**: al menos una release oficial firmada producida íntegramente en
  runner WinX, documentada en `docs/releases/`.

Cualquier promoción de stage requiere PR con evidencia (logs, hashes,
firma del manifest del runner usado).

## Referencias

- [HOSTS.md](../HOSTS.md) §11 — análisis multi-host y Perfil F.
- [specs/winx-devkit.md](../specs/winx-devkit.md) — metapaquetes de devkit.
- [specs/wxpkg-format.md](../specs/wxpkg-format.md) §8.3 — `[build_depends]`.
- [ADR-0002](ADR-0002-multi-architecture.md) — multi-arch obligatorio.
- [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) — reproducibilidad.
- [ADR-0012](ADR-0012-tier0-artifact-cache.md) — caché Tier 0 reutilizable.
- [PENDIENTES.md](../../archivo/docs/PENDIENTES.md) §9.1 F1–F8.
