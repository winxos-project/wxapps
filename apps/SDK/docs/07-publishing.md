# 07 — Publicación: `.wxpkg`, firma minisign y WinX Store

> Cómo empaquetar y publicar tu `.wxapp`. Documento canónico del Store: [docs/07_WinX_StoreAndUpdate.md](../../docs/07_WinX_StoreAndUpdate.md). Esto es un resumen operativo.

---

## Flujo completo

```
src/  ──► bun build ──► dist/*.wxapp ──► winxos-pkg pack ──► packages/*.wxpkg ──► winxos-pkg store publish
                                                                    │
                                                              firma minisign
```

---

## 1. Build de los binarios

```bash
bun run build:native
# Genera:
#   dist/mi-app-x86_64.wxapp
#   dist/mi-app-aarch64.wxapp
# (Y opcionalmente dist/web/ para JarWinX Server)
```

Ambas arquitecturas son **obligatorias** para publicar.

---

## 2. Generar claves minisign (una sola vez)

```bash
minisign -G \
  -p ~/.config/winx/dev.pub \
  -s ~/.config/winx/dev.key
# Te pedirá una passphrase. RECUÉRDALA.
```

Guarda `dev.key` con cuidado (no la commitees). `dev.pub` la subes al Store al registrar tu cuenta de desarrollador.

---

## 3. Empaquetar como `.wxpkg`

```bash
bun run package
# Equivalente a:
winxos-pkg pack \
  --app dist/mi-app-x86_64.wxapp \
  --arm64 dist/mi-app-aarch64.wxapp \
  --web dist/web/ \
  --manifest manifest.winx.toml \
  --sign ~/.config/winx/dev.key \
  --out packages/mi-app-0.1.0.wxpkg

# Produce:
#   packages/mi-app-0.1.0.wxpkg
#   packages/mi-app-0.1.0.wxpkg.minisig
```

Estructura interna de un `.wxpkg`:

```
mi-app-0.1.0.wxpkg (zip)
├── manifest.winx.toml
├── arch/
│   ├── x86_64/mi-app.wxapp
│   └── aarch64/mi-app.wxapp
├── web/                       # opcional, para JarWinX Server
└── assets/
    ├── icon.png
    └── screenshots/
```

---

## 4. Verificar localmente

```bash
# Verifica firma + integridad + manifest
winxos-pkg verify packages/mi-app-0.1.0.wxpkg

# Instala localmente para testing (sin Store)
winxos-pkg install packages/mi-app-0.1.0.wxpkg --local
```

---

## 5. Publicar en el WinX Store

```bash
# Login (primera vez crea cuenta; te pedirá enviar dev.pub)
winxos-pkg store login

# Publicar en canal beta primero (recomendado para releases > 0.x)
winxos-pkg store publish packages/mi-app-0.1.0.wxpkg --channel beta

# Promover a stable cuando esté listo
winxos-pkg store promote com.tuempresa.mi-app:0.1.0 --from beta --to stable
```

Canales disponibles: `stable`, `beta`, `nightly`.

---

## 6. Reproducible builds (CI)

El Store rechaza paquetes que no sean reproducibles. Asegúrate de:

```bash
# Build con timestamp determinista
SOURCE_DATE_EPOCH=$(git log -1 --pretty=%ct) bun run build
SOURCE_DATE_EPOCH=$(git log -1 --pretty=%ct) bun run package
```

El CI debe ejecutar el build dos veces en runners distintos y comparar `sha256`. Si difiere → bug. Ver [docs/decisions/ADR-0007-reproducible-builds-and-signing.md](../../docs/decisions/ADR-0007-reproducible-builds-and-signing.md).

---

## 7. Distribución sin Store (sideloading)

Para distribuir tu app fuera del Store oficial:

```bash
# El usuario descarga manualmente el .wxpkg
# y ejecuta:
winxos-pkg install ./mi-app-0.1.0.wxpkg --local

# Le pedirá confirmar la huella de tu clave pública.
# Si tu clave no está en su `~/.config/winx/trusted-keys`,
# verá un warning extra.
```

Para añadir tu repo como fuente terceros:

```bash
winxos-pkg repo add https://repo.mi-empresa.com/winx mi-empresa.pub
```

---

## 8. Política de versionado

WinX exige **SemVer estricto** (`MAJOR.MINOR.PATCH`):

- `PATCH`: bugfixes; instalación automática silenciosa.
- `MINOR`: features nuevas backward-compatible; notif al usuario.
- `MAJOR`: breaking changes; el usuario debe aprobar la actualización.

---

## 9. Actualización post-publicación

```bash
# Subir nueva versión
bun run package
winxos-pkg store publish packages/mi-app-0.1.1.wxpkg --channel beta

# Los usuarios con la app instalada reciben la update via System Update Server
# (NO requiere abrir el Store; ver docs/07 §3)
```

---

## 10. Retirar una versión

```bash
winxos-pkg store yank com.tuempresa.mi-app:0.1.0 --reason "critical bug"
# Los usuarios con esa versión instalada reciben aviso de updates obligatorio.
# El paquete sigue siendo descargable (Yank ≠ Delete) por reproducibilidad histórica.
```
