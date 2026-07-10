# 05 — `manifest.winx.toml` (referencia)

> El manifest declara qué es tu app, qué permisos pide, qué arquitecturas soporta y cómo se publica. **Obligatorio** en toda `.wxapp`. Referencia completa con todos los campos opcionales en [wxapp_Developer_Guide.md §2.3](../../docs/manuals/developer/wxapp_Developer_Guide.md).

---

## Esquema mínimo

```toml
[app]
id            = "com.tuempresa.mi-app"        # reverse-domain, ÚNICO en el Store
name          = "Mi App"                      # display name (PascalCase, ver §3.5)
version       = "0.1.0"                       # semver
description   = "Descripción breve (máx 140 chars)"
icon          = "assets/icon.png"             # min 256×256, rec 512×512
author        = "Tu Nombre <tu@email.com>"
license       = "MIT"                         # SPDX identifier
tier_required = 2                             # 1=base, 2=desktop GUI, 3=IA/voz

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]  # AMBOS obligatorios

[entitlements]
mcp_tools = [
  "fs.read_file",
  "fs.write_file",
  "notifications.send",
]
```

---

## Bloques opcionales

### `[entitlements.fs]` — paths con acceso

```toml
[entitlements.fs]
read_paths  = ["~/Documents", "~/Desktop", "~/.config/mi-app"]
write_paths = ["~/.config/mi-app", "~/Documents/mi-app"]
# El usuario ve esta lista al instalar; si tu app intenta leer/escribir
# fuera de estas paths → AKIError("PERMISSION_DENIED")
```

### `[entitlements.net]` — endpoints HTTP permitidos

```toml
[entitlements.net]
egress_urls = [
  "https://api.mi-servicio.com/v1/*",
]
# Firewall WinX bloquea cualquier conexión fuera de esta whitelist.
# Si no declaras este bloque → tu app NO tiene acceso a internet.
```

### `[provides.mcp_tools]` — tools que TU app expone al sistema

```toml
[provides.mcp_tools]
"mi-app.get_data" = { description = "Obtiene datos para JarWinX Shell" }
"mi-app.search"   = { description = "Búsqueda dentro de Mi App" }
# Otros agentes (JarWinX Shell, otras apps) podrán invocar estas tools.
```

### `[store]` — metadata para WinX Store

```toml
[store]
category    = "productivity"     # ver categorías en docs/07_WinX_StoreAndUpdate.md
screenshots = ["assets/s1.png", "assets/s2.png", "assets/s3.png"]
homepage    = "https://github.com/tuusuario/mi-app"
support     = "https://github.com/tuusuario/mi-app/issues"
keywords    = ["notes", "productivity", "markdown"]

[store.i18n.es_ES]
description = "Descripción en español"
[store.i18n.en_US]
description = "Description in English"
```

### `[jarwinx_server]` — comportamiento en modo web

```toml
[jarwinx_server]
enabled         = true
allow_anonymous = false           # si true, exposable sin auth (kiosk)
max_clients     = 10
```

---

## Categorías de Store válidas

`productivity`, `creativity`, `development`, `media`, `games`, `education`, `utilities`, `system-tools`, `networking`, `security`, `social`, `accessibility`.

Cualquier otra categoría → rechazo en upload.

---

## Validación local antes de publicar

```bash
# El comando build llama internamente a este validador
bun run lint:manifest
# Comprueba:
#  - id válido reverse-domain único
#  - SPDX license válido
#  - paths de entitlements existen
#  - mcp_tools declaradas existen en el catálogo v1.0
#  - ambos targets compilan
#  - icon ≥ 256×256
```

---

## Convención de IDs

Formato: `com.<entidad>.<nombre-app>` o `org.<entidad>.<nombre-app>` (reverse domain).

| Patrón | Ejemplo | Uso |
| --- | --- | --- |
| `com.<empresa>.<app>` | `com.miempresa.notes` | Apps comerciales / corporativas |
| `org.<org>.<app>` | `org.eff.privacy-checker` | Apps de ONGs / fundaciones |
| `io.github.<user>.<app>` | `io.github.juanlopez.todo` | Apps personales en GitHub |
| `dev.<user>.<app>` | `dev.juanlopez.notes` | Apps personales (alternativa) |

**Reservados** (no usar):

- `org.winx.*` — solo apps oficiales del proyecto WinX.
- `org.jarwinx.*` — solo servicios oficiales JarWinX.
- `com.microsoft.*`, `com.apple.*`, `com.google.*`, etc. — sin autorización del titular.
