# SDK/tools/ — Herramientas auxiliares para desarrolladores

| Tool | Tipo | Estado | Para qué |
| --- | --- | --- | --- |
| [create-winx-app](create-winx-app/) | CLI Bun | stub | Scaffolder: `bun create winx-app mi-app --template desktop-app` |
| [winx-check-deps](winx-check-deps/) | CLI Bun | stub | Valida `package.json` contra el conjunto de dependencias permitidas |

Estas herramientas se ejecutan en el **host de desarrollo** (Windows 11 + WSL2 o Linux nativo), no dentro de WinX. Por eso son ESM TypeScript ejecutables con `bun`.

## Reglas

- TypeScript estricto, ESM, dependencias mínimas.
- Cero llamadas de red salvo a registries OSS (`npmjs.org`, `registry.npmjs.org`).
- Toda salida en `stderr` para logs y en `stdout` para datos consumibles por scripts (JSON cuando aplique).
- Códigos de salida convencionales: `0` éxito, `1` error, `2` uso incorrecto.
