# SDK/examples/ — Ejemplos completos

Apps mínimas pero funcionales que demuestran patrones reales. A diferencia de las plantillas (`SDK/templates/`), los ejemplos están **terminados** y muestran soluciones a problemas concretos.

| Ejemplo | Demuestra | LOC aprox. |
| --- | --- | --- |
| [hello-world](hello-world/) | App mínima absoluta | ~30 |
| [notes](notes/) | `fs.*` + `registry.*` + `notifications.*` + persistencia | ~250 |
| [ai-summarizer](ai-summarizer/) | `ai.chat` streaming + `speech.synthesize` + manejo de tier 3 | ~200 |

## Ejecución

Cada ejemplo es una `.wxapp` autocontenida:

```bash
cd SDK/examples/hello-world
bun install
bun run dev         # http://localhost:3000
bun run build       # genera dist/*.wxapp x86_64 + aarch64
```

## Diferencia con templates

- **Templates**: punto de partida para copiar (`cp -r`) y modificar.
- **Examples**: código terminado que **lees** para aprender un patrón concreto. No es punto de partida — si encuentras un patrón útil, cópialo a tu propia app.

## Reglas para añadir ejemplos

1. Cada ejemplo debe enfocarse en **un patrón o capacidad** claro.
2. Mantener < 500 LOC; si crece más, dividir en varios ejemplos.
3. README.md propio explicando **qué demuestra** y **qué NO demuestra**.
4. Comentarios en código abundantes (es material didáctico).
5. Tests opcionales pero recomendados.
