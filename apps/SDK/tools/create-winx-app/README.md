# create-winx-app

Scaffolder CLI. Copia una plantilla de `SDK/templates/` a un directorio nuevo,
aplica reemplazos de tokens y opcionalmente inicializa git.

## Uso

```bash
bun create winx-app mi-app --template desktop-app
cd mi-app
bun install
bun run dev
```

## Opciones

| Flag | Descripción |
| ---- | ----------- |
| `--template <t>` | `desktop-app` (default) · `applet` · `mcp-tool` · `ai-assistant-app` |
| `--name <s>` | Nombre legible de la app (default: derivado del slug) |
| `--id <s>` | App id reverse-DNS (default: `com.<author>.<slug>`) |
| `--author <s>` | `"Nombre <email>"` (default: `$WINX_AUTHOR` o genérico) |
| `--description <s>` | Descripción corta |
| `--dir <path>` | Directorio destino (default: `./<slug>`) |
| `--no-git` | No ejecutar `git init` + commit inicial |
| `--force` | Permitir un directorio destino no vacío |
| `-h`, `--help` | Ayuda |

## Cómo personaliza una plantilla

Cada plantilla puede incluir un `.scaffold.json` en su raíz (no se copia al
proyecto generado) con dos mapas:

- `replace`: `literal -> plantilla` aplicado al contenido de todos los archivos
  de texto. La plantilla admite tokens `{{appSlug}}`, `{{appName}}`,
  `{{appId}}`, `{{author}}`, `{{authorName}}`, `{{authorSlug}}`,
  `{{description}}`, `{{year}}`.
- `rename`: `literal -> plantilla` aplicado a los nombres de archivos y
  directorios.

Los literales se aplican de más largo a más corto para evitar que un substring
(p. ej. el slug) pise a un id más completo. Las extensiones binarias
(`.png`, `.woff2`, `.wasm`, …) se copian intactas. Los directorios
`node_modules`, `dist`, `.git`, `build`, `target` y `.turbo` nunca se copian.

Ver el esquema en [`scaffold.schema.json`](scaffold.schema.json).
