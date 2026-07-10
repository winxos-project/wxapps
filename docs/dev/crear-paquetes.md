# Guía developer — crear paquetes `.wxpkg` y apps `.wxapp`

> Contrato canónico (CONGELADO v1, §8.3): [specs/wxpkg-format.md](../specs/wxpkg-format.md).
> Esta guía es el camino práctico; ante conflicto, manda el spec.

## 1. Anatomía de un `.wxpkg`

Un `.wxpkg` es un contenedor tar (exterior sin comprimir) con:

```
manifest.toml        # identidad + dependencias (TOML, ver spec §3)
content.tar.zst      # el payload (árbol de archivos, zstd)
signature.minisig    # firma minisign del content.tar.zst
```

Un paquete = un nombre + una versión + una arquitectura
(`x86_64` | `aarch64` | `noarch`). Multi-arch ⇒ artefactos separados.

## 2. Crear tu primer paquete

```
mi-paquete/
├── manifest.toml
├── usr/bin/mi-herramienta
└── post-install.sh        # opcional
```

`manifest.toml` mínimo (campos completos en el spec §3.1):

```toml
name        = "mi-paquete"          # kebab-case
version     = "0.1.0"               # SemVer estricto
arch        = "x86_64"              # x86_64 | aarch64 | noarch
license     = "MIT"                 # expresión SPDX (solo licencias OSI, ADR-0008)
depends     = []
provides    = ["mi-paquete"]
mcp-tools   = []                    # tools AKI que tu app necesita (vacío = ninguna)

[install]
post = "post-install.sh"           # opcional; corre tras extraer
```

Empaquetar y firmar con el CLI del sistema:

```bash
# desarrollo (sin firma — el sistema instalará con WARN)
winxos-pkg pack mi-paquete/ --unsigned

# release (firma minisign; el password via MINISIGN_PASSWORD o prompt)
winxos-pkg pack mi-paquete/ --sign-key ~/.keys/mi-publisher.key
# → mi-paquete-0.1.0-x86_64.wxpkg
```

Probar en local:

```bash
winxos-pkg info    mi-paquete-0.1.0-x86_64.wxpkg
winxos-pkg verify  mi-paquete-0.1.0-x86_64.wxpkg --pubkey-file mi-publisher.pub
sudo winxos-pkg install ./mi-paquete-0.1.0-x86_64.wxpkg
```

El contenido se instala bajo `/var/lib/winx/pkg/<name>/` y queda registrado
en la base local (`winxos-pkg list`).

## 3. Apps `.wxapp` (Tier 3, JS/TS sobre winx-jr)

Una `.wxapp` es un `.wxpkg` con `type = "app"` y un manifest extra
`wxapp.toml` en la raíz (spec §11): UI declarada (React + MUI vía
`@winxos/ui`), permisos AKI explícitos y entrypoint para `winx-jr`.

Reglas clave:

- **Declara cada tool AKI** que uses en `mcp-tools` — el broker valida la
  lista contra `aki.listTools()` y deniega lo no declarado.
- Solo dependencias con licencia OSI (ADR-0008); CI lo verifica.
- Privacidad por diseño (ADR-0003): nada de telemetría ni llamadas a red no
  declaradas — el firewall deny-all las cortará de todos modos.
- UI: usa los componentes Glass (`@winxos/ui` v1.1: GlassButton, GlassCard,
  GlassDialog…) para integrarte con el tema claro/oscuro del sistema.

Ejemplos reales en el árbol: `apps/winx-applets/` (notepad, calc, mspaint,
regedit, wordpad) y `addons/jarwinx-tweaks/`.

## 4. Publicar en el Store

1. Registra tu publisher (clave minisign propia) — alta vía
   `POST /v1/publishers` del Store (requiere aprobación; ver
   `docs/07_WinX_StoreAndUpdate.md`).
2. `winxos-pkg pack ... --sign-key tu-clave.key`
3. Sube con `POST /v1/publish` (multipart) — el servidor verifica firma,
   SHA-256 y manifest antes de aceptar.

> El Store de producción (`store.winxos.eu`) entra en servicio con v1.0.
> Para desarrollo: `infra/store-server` corre en local
> (`cargo run -- --bind 127.0.0.1:8080`) y `winxos-pkg repo add` lo apunta.

## 5. Checklist antes de publicar

- [ ] `manifest.toml` parsea y pasa `winxos-pkg info`
- [ ] SemVer correcto; `revision` incrementada si re-empaquetas el mismo upstream
- [ ] Licencia SPDX válida y OSI; THIRD-PARTY si redistribuyes binarios
- [ ] `mcp-tools` mínimos necesarios (principio de mínimo privilegio)
- [ ] Header SPDX en archivos nuevos: `// SPDX-License-Identifier: MIT`
- [ ] Firmado con tu clave de publisher (nunca la clave del Store)
