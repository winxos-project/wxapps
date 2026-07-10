# Spec — formato `.wxpkg`

> **Estado**: **v1-FROZEN** (RF3 — 2026-06-01)
> **ABI**: **FREEZE v1** — cualquier ruptura requiere `WXPKG_VERSION = 2` y nuevo ADR.
> Modificaciones a este doc requieren aprobación humana (§8.3) + ADR explícito. Bloqueado por `freeze-guard.yml`.
> **Tier afectado**: 1 (consumidor: `winxos-pkg`), 3 (caso `winx-jr` apps), 4 (devkit), infra (Store/Update)
> **Cierra gaps**: D1 (devkit), S1.1 (Tier 1), J3.5 (Tier 3 / `.wxapp`), F8 (`Build-Depends`), H2 (parcial — bundles inter-tier comparten container)
> **Última actualización**: 2026-06-01 (RF3 freeze)

---

## 1. Identidad

- **Nombre**: WinX Package Format (`.wxpkg`).
- **Magic**: primeros 8 bytes del fichero = `WXPKG\x01\x00\x00` (versión major 1, reservado).
- **MIME**: `application/vnd.winx.package+zstd`.
- **Sufijo**: `.wxpkg`.
- **Granularidad**: un `.wxpkg` = **un paquete** (un nombre, una versión, una arquitectura). Multi-arch se entrega como artefactos independientes con sufijo `-{x86_64,aarch64,noarch}` en el filename, **no** dentro del mismo fichero.

### 1.1 Subformatos (no son ficheros distintos, son `Type` en el manifest)

| Type | Uso | Notas |
|---|---|---|
| `package` | Paquete clásico (binarios, libs, units, manifests). | Defecto. |
| `app` | App Tier 3 `.wxapp` (bundle JS/TS sobre `winx-jr`). | Manifest extra `wxapp.toml`. Ver §11. |
| `meta` | Metapaquete (solo `Depends`, sin contenido). | `content.tar.zst` opcional/vacío. |
| `kernel-module` | Módulo kernel out-of-tree. | Restringido a `winxos-update` y publishers verificados. |

---

## 2. Layout del fichero

Un `.wxpkg` es un **tar `.zst`** con extensión renombrada. Contiene exactamente esta estructura raíz:

```
manifest.toml            # obligatorio, UTF-8, ver §3
content.tar.zst          # obligatorio (puede ser vacío en Type=meta), ver §4
signature.minisig        # obligatorio en repos oficiales, opcional en builds locales, ver §6
sbom.spdx.json           # obligatorio (SPDX 2.3 JSON), ver §7
changelog.md             # opcional
hooks/                   # opcional, ver §5
  preinst.sh
  postinst.sh
  prerm.sh
  postrm.sh
wxapp.toml               # solo Type=app, ver §11
```

Reglas duras:

- **No** ficheros fuera de la lista anterior. `winxos-pkg verify` rechaza extras desconocidos.
- Todos los `.tar.zst` internos usan **zstd nivel 19** (compresión reproducible, dictionary OFF).
- Nombres POSIX, sin enlaces simbólicos absolutos, sin `..` ni dispositivos.
- Permisos: máscara `0755` para dirs, `0644` para ficheros normales, `0755` para ELF/scripts. Setuid prohibido en `content.tar.zst` (cualquier `chmod u+s` se aplica vía `postinst.sh` y queda auditado).

---

## 3. `manifest.toml`

Formato TOML 1.0. Codificación UTF-8 sin BOM. Final LF.

### 3.1 Schema (campos obligatorios marcados con `*`)

```toml
# --- identidad ---
name*           = "jarwinx-files"           # kebab-case, regex ^[a-z][a-z0-9-]{1,63}$
version*        = "1.0.0"                   # SemVer 2.0.0 estricto
revision*       = 1                         # entero >=1, incrementa por re-empaquetado mismo upstream
architecture*   = "x86_64"                  # x86_64 | aarch64 | noarch
type*           = "package"                 # package | app | meta | kernel-module
license*        = "MIT"                     # expresión SPDX válida
summary*        = "WinX file manager"       # ≤72 chars, una línea
description     = "..."                     # multilínea, markdown plano
homepage        = "https://winxos.eu"
source_url      = "https://github.com/winx-os/jarwinx-files"

# --- maintainer y firma ---
maintainer*     = "WinX Core <core@winxos.eu>"
publisher_id    = "winx-core"               # obligatorio en repos firmados; ver §6.2

# --- dependencias runtime ---
[depends]
"winx-libc"     = ">=1.0.0,<2.0.0"
"winx-jr"       = ">=1.0.0"

# --- dependencias build-time (solo para reproducción / self-hosting) ---
[build_depends]
"winx-devkit-userspace" = ">=0.5.0"
"gcc"                   = ">=13.0"

# --- conflictos y reemplazos ---
[conflicts]
"old-explorer" = "*"

[replaces]
"old-explorer" = "<1.0.0"

# --- archivos del payload (auto-generable; obligatorio) ---
[content]
files            = 142
total_size       = 8421376         # bytes descomprimidos
sha256           = "..."           # sha256 del content.tar.zst (no del contenido descomprimido)

# --- reproducibilidad ---
[build]
source_date_epoch = 1716595200     # entero, UNIX timestamp; obligatorio
toolchain         = "winx-devkit-userspace-0.5.0"
host              = "x86_64-winx-linux-gnu"   # triplete del host de build
target            = "x86_64-winx-linux-gnu"
build_log_sha256  = "..."          # hash del log de build (publicable por separado)

# --- tier y origen (informativo para auditoría) ---
[winx]
tier              = 2              # 0..4
origin            = "official"     # official | community | local
upstream          = "fork:wlroots@0.18.1"   # opcional
```

### 3.2 Validación

- `winxos-pkg verify <file.wxpkg>` ejecuta:
  1. `magic` correcto.
  2. `manifest.toml` parsea y todos los `*` presentes.
  3. `architecture` coincide con `uname -m` o es `noarch`.
  4. `content.sha256` coincide con sha256 real de `content.tar.zst`.
  5. `signature.minisig` válida contra `release.key` (o `publisher_id`) si está presente.
  6. SBOM presente y referencia los mismos ficheros que `content.tar.zst`.
  7. `Depends` resolubles contra el rootfs (solo para `install`, no para `verify`).

### 3.3 Campos prohibidos en v1

- `post_install_url`, `telemetry_*`, `phone_home`, `tracking_id`. El parser **falla** si los encuentra (no es ignorar-silencioso).

---

## 4. `content.tar.zst`

- Tar POSIX `ustar`, sin extensiones GNU.
- **Rutas absolutas** desde la raíz del rootfs: `./usr/bin/jarwinx-files`, `./etc/winx/files.toml`, etc. Prefijo `./` obligatorio.
- Ningún fichero fuera de los prefijos permitidos:
  - `./usr/{bin,lib,libexec,share}/…`
  - `./etc/winx/…`
  - `./var/lib/winx/<package>/…` (sólo para `app` y `meta`)
  - `./opt/<package>/…` (sólo si el manifest declara `[install] opt = true`)
- mtimes = `source_date_epoch` (reproducibilidad).
- uid/gid = `0/0` siempre (el paquete no asume usuarios; `postinst.sh` crea cuentas si hace falta).
- zstd `--long=27 -19 --no-dictID`.

---

## 5. Hooks

Ejecutables opcionales en `hooks/`. Scripts **POSIX `sh`** (no bash-isms, validados con `checkbashisms`). El runner `winxos-pkg` los ejecuta dentro de `bwrap` con:

- `--unshare-net` (sin red).
- `--ro-bind /` excepto las rutas que el paquete está modificando (whitelist explícita por hook).
- `--die-with-parent`.
- Timeout duro 60 s. Excederlo aborta la transacción.

Hooks soportados (exactos, no se admiten otros):

| Fichero | Cuándo | Entrada estándar | Variables env |
|---|---|---|---|
| `preinst.sh` | Antes de extraer `content.tar.zst`. | — | `WXPKG_NAME`, `WXPKG_VERSION`, `WXPKG_ACTION` (`install` o `upgrade`) |
| `postinst.sh` | Tras extraer y mover ficheros. | — | + `WXPKG_OLD_VERSION` si upgrade |
| `prerm.sh` | Antes de borrar ficheros (en `remove` o `upgrade`). | — | + `WXPKG_ACTION` (`remove` o `upgrade`) |
| `postrm.sh` | Tras borrar ficheros. | — | igual |

Hooks **no pueden** acceder a la red, llamar a `curl`/`wget`, ni leer `/etc/shadow`. Cualquier intento fuera del sandbox queda en `journalctl -u winxos-pkg`.

---

## 6. Firma

### 6.1 Algoritmo

- **minisign** (Ed25519). Una firma del fichero completo `.wxpkg` **antes** de añadir `signature.minisig` (firma detached calculada sobre todo lo demás concatenado en orden alfabético).
- Comentario trusted en la firma (formato minisign `trusted comment`):
  ```
  name=jarwinx-files version=1.0.0 arch=x86_64 sde=1716595200 publisher=winx-core
  ```

### 6.2 Claves y publishers

| Clave | Uso | Custodia |
|---|---|---|
| `release.key` | Paquetes oficiales del core (`winx-*`, `jarwinx-*` Tier 0–3 y Tier 4 propios). | WinX Core, offline (HSM o air-gapped). |
| `publisher-<id>.key` | Paquetes de terceros publicados en `store.winxos.eu`. | El publisher; clave pública subida al Store en onboarding (ver [infra-store-server.md](infra-store-server.md) §3). |

`winxos-pkg verify` exige una firma válida contra **al menos una** clave conocida:

1. `release.key` (precargada en `/etc/winx/keys/release.pub`).
2. Claves publishers descargadas vía `winxos-pkg update-publishers` (cacheadas en `/var/lib/winx/keys/publishers/`).
3. `--allow-unsigned` solo permitido si el rootfs está en modo `devmode` (flag `/etc/winx/devmode` legible solo root).

### 6.3 Revocación

- El Store publica `revoked.list` firmada con `release.key`. `winxos-pkg update` la sincroniza.
- Paquete con `publisher_id` revocado → `winxos-pkg verify` falla; `winxos-pkg install` solo permitido con `--force-revoked` + confirmación interactiva.

---

## 7. SBOM

- `sbom.spdx.json` obligatorio, **SPDX 2.3 JSON** (no SPDX-Lite).
- Debe enumerar:
  - Cada fichero binario instalado (path, sha256, licencia detectada o declarada).
  - Cada dependencia upstream del build (nombre, versión, licencia).
- Generado por `winxos-pkg build` automáticamente a partir del manifest + `content.tar.zst` + `cargo-sbom` / `syft` (según el lenguaje del paquete).
- Auditoría en CI: `winxos-pkg sbom-check <file.wxpkg>` valida que ninguna licencia esté en la blocklist de [ADR-0004](../decisions/ADR-0004-license-and-osi-only-dependencies.md).

---

## 8. Resolución de dependencias

### 8.1 Operadores semver permitidos

`=`, `!=`, `>=`, `>`, `<`, `<=`, `~>` (compatible con minor), `^` (compatible con major no-cero), `*` (cualquiera). Composición con `,` (AND) y `|` (OR). Prohibido `*` en `release.key` paquetes (debe ser rango cerrado).

### 8.2 Algoritmo

- SAT solver determinista (libsolv-style). Resultados estables: misma entrada → mismo plan, sin orden de instalación dependiente del filesystem.
- `winxos-pkg install <pkg>` calcula y muestra el plan; requiere `-y` para ejecutar.

### 8.3 `Build-Depends`

- Necesarios sólo para `winxos-pkg build`. No bloquean `install` runtime.
- Cubren el caso self-hosting (ADR-0018): los runners WinX resuelven `Build-Depends` localmente y construyen reproduciblemente.

---

## 9. Reproducibilidad

- `SOURCE_DATE_EPOCH` propagado a:
  - tar mtimes.
  - zstd headers (no incluye timestamp por defecto).
  - manifest `build.source_date_epoch`.
  - Compiladores (`gcc -frandom-seed`, `cargo --locked` con `Cargo.lock` checked in).
- **Hash determinista**: dos builds independientes del mismo source tree y mismo toolchain producen `sha256(.wxpkg)` idéntico. CI lo verifica con `verify-reproducible` (cubre `release.key` paquetes; community es best-effort).
- Ver [ADR-0045](../decisions/ADR-0045-reproducible-builds-and-signing.md), [ADR-0012](../decisions/ADR-0012-tier0-artifact-cache.md) y [ADR-0006](../decisions/ADR-0006-winx-self-hosting.md).

---

## 10. Privacidad

- `winxos-pkg verify|install` **no** envía telemetría. Lecturas de Store/Update se anonimizan (ver [infra-update-server.md](infra-update-server.md) §6, [infra-store-server.md](infra-store-server.md) §6).
- Manifest prohíbe campos de tracking (§3.3).
- Hooks corren sin red (§5).

---

## 11. Subformato `Type = app` (`.wxapp` materializado)

Cuando `type = "app"`:

- `content.tar.zst` instala bajo `./var/lib/winx/apps/<name>/`:
  - `manifest.json` (manifest app-level, distinto de `manifest.toml`)
  - `bundle.js` (compilado Bun, ESM, sin externals)
  - `assets/`
  - `icons/`
- Manifest extra obligatorio `wxapp.toml` en la raíz del `.wxpkg`:

  ```toml
  [app]
  id           = "org.winx.notepad"            # reverse-DNS
  display_name = "WinX Notepad"
  icon         = "icons/256.png"
  runtime      = "winx-jr"                     # único valor v1
  runtime_version = ">=1.0.0"

  [app.permissions]
  filesystem   = ["read:home", "write:home/Documents"]
  network      = []                            # default deny
  aki          = ["fs.read", "fs.write"]       # tools MCP permitidas
  ```

- Sandbox aplicado por `winx-jr` al lanzar: seccomp + namespaces + cgroups según `[app.permissions]`. Cualquier permiso fuera de la lista del manifest es rechazado en runtime.
- Ver [tier3-winx-jr.md](tier3-winx-jr.md) §3 para el conjunto de APIs `@winxos/*` accesibles.

---

## 12. CLI de referencia (informativo, normativo en `winxos-pkg`)

```
winxos-pkg build <dir>              # produce <name>-<ver>-<arch>.wxpkg desde un proyecto
winxos-pkg verify <file.wxpkg>      # valida estructura + firma + SBOM
winxos-pkg install <file|name>      # instala (resuelve deps)
winxos-pkg remove <name>
winxos-pkg upgrade [<name>]
winxos-pkg sbom-check <file.wxpkg>
winxos-pkg sign <file.wxpkg> -k release.key
```

Ver [tier1-system-base.md](tier1-system-base.md) §9 (winxos-pkg) para CLI completa.

---

## 13. Tests obligatorios

| Test | Ámbito |
|---|---|
| `wxpkg-roundtrip` | `build` → `verify` → `install` → `remove` para un paquete dummy multi-arch (x86_64 + aarch64). |
| `wxpkg-reproducible` | Dos `build` independientes del mismo source → hash idéntico. |
| `wxpkg-signature` | Firma con `release.key` test + `verify` ok; alterar 1 byte → `verify` falla. |
| `wxpkg-sandbox-hook` | `postinst.sh` que intenta `curl` o leer `/etc/shadow` → aborta, transacción rollback. |
| `wxpkg-malformed` | Fuzz de `manifest.toml` (afl++) → parser nunca panic, siempre rechazo limpio. |
| `wxpkg-sbom-blocklist` | SBOM con licencia AGPL → `sbom-check` falla (ADR-0008). |
| `wxpkg-wxapp` | `.wxpkg` Type=app → `winx-jr` arranca, sandbox aplicado. |

CI los corre en x86_64 y aarch64.

---

## 14. Métricas y límites

| Métrica | Límite v1 | Notas |
|---|---|---|
| Tamaño máximo `.wxpkg` | 2 GiB | Más grande requiere paquete `kernel-module` o split. |
| `manifest.toml` | ≤64 KiB | Rechazo si excede. |
| `description` | ≤16 KiB | — |
| Profundidad de `Depends` | ≤32 niveles | El solver corta. |
| Hooks total walltime | ≤60 s por hook | bwrap timeout. |
| SBOM | ≤16 MiB | Comprimido. |
| Tiempo `verify` típico (1 paquete 50 MiB) | <500 ms en x86_64 | Benchmark CI. |

---

## 15. Gaps (numerados; trazados en [PENDIENTES.md](../ROADMAP.md))

| # | Gap | Bloquea |
|---|---|---|
| W1 | Schema JSON-Schema formal de `manifest.toml` (para validar fuera de `winxos-pkg`). | herramientas externas (Store CI) |
| W2 | Spec `Build-Depends-Stage` para self-hosting bootstrap (qué se compila con cross-toolchain, qué con devkit nativo). | F4 en HOSTS, ADR-0018 stage 1 |
| W3 | Política de "delta updates" entre versiones (`update.winxos.eu` puede servir un `.wxpatch`). | v1.1 update server |
| W4 | Spec de `publisher-<id>.key` rotación (período, ceremonia, doble firma transición). | onboarding publishers Store v0.5 |
| W5 | Conformance test suite portable (no acoplada a `winxos-pkg`) para que terceros validen sus paquetes. | v1.0 |

---

## 16. Referencias

- [docs/specs/tier1-system-base.md](tier1-system-base.md) §9 (`winxos-pkg`) y §10 (`winxos-update`).
- [docs/specs/tier3-winx-jr.md](tier3-winx-jr.md) §3 (APIs `@winxos/*`) y §6 (sandbox).
- [docs/specs/winx-devkit.md](winx-devkit.md) §5 (toolchain build).
- [docs/specs/infra-store-server.md](infra-store-server.md) §3, §6.
- [docs/specs/infra-update-server.md](infra-update-server.md) §4.
- [ADR-0045](../decisions/ADR-0045-reproducible-builds-and-signing.md), [ADR-0004](../decisions/ADR-0004-license-and-osi-only-dependencies.md), [ADR-0012](../decisions/ADR-0012-tier0-artifact-cache.md), [ADR-0006](../decisions/ADR-0006-winx-self-hosting.md).
- [docs/07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).
