# SDK/packages/ — Stubs TypeScript de los paquetes `@winx/*`

Esta carpeta contiene **stubs con tipos públicos** de los paquetes que componen el SDK de WinX para aplicaciones `.wxapp`. Sirven como:

1. **Contrato de API**: cualquier app puede importar `@winx/aki`, `@winx/ui`, etc., y obtener tipos correctos en su IDE.
2. **Fuente de verdad para agentes IA**: especialmente `@winx/aki/src/tools.d.ts`, que declara TODAS las MCP tools del sistema con sus signatures.
3. **Mock para desarrollo**: implementaciones noop que permiten ejecutar `bun run dev` sin tener el sistema completo.

## Paquetes

| Paquete | Propósito | Tier mínimo |
| --- | --- | --- |
| [@winx/aki](@winx/aki/) | Cliente MCP — invocar tools del sistema | 1 |
| [@winx/desktop](@winx/desktop/) | Ventanas, applets, ciclo de vida | 2 |
| [@winx/ui](@winx/ui/) | Componentes WinX (TitleBar, NavigationView, etc.) | 2 |
| [@winx/icons](@winx/icons/) | `<FaIcon />` + catálogo Font Awesome 7 | 2 |
| [@winx/registry](@winx/registry/) | API tipada sobre `registry.*` tools | 1 |
| [@winx/speech](@winx/speech/) | Wrapper sobre `speech.*` tools | 3 |
| [@winx/web-bridge](@winx/web-bridge/) | Compat React DOM ↔ window WinX | 2 |
| [winx-af](winx-af/) | Meta-paquete que re-exporta todo | 1 |

## Estado

🚧 **Stubs documentados**. Las implementaciones reales viven (o vivirán) en `apps/sdk/packages/@winx/*` cuando esa estructura se cree. Cuando ocurra, esta carpeta migrará vía `git mv` (ver [../CHANGELOG.md](../CHANGELOG.md)).

## Convención

Cada paquete tiene como mínimo:

```
@winx/<nombre>/
├── package.json
├── tsconfig.json
├── README.md
├── src/
│   └── index.ts       ← API pública (export {...})
└── src/tools.d.ts     ← (solo @winx/aki) tipos de MCP tools
```

## Usar desde una `.wxapp`

```json
// package.json de tu app
{
  "dependencies": {
    "@winx/aki": "workspace:*",
    "@winx/ui": "workspace:*"
  }
}
```

```ts
import { useAKI } from "@winx/aki";
import { WinXThemeProvider } from "@winx/ui";
```

Bun resuelve `workspace:*` al paquete local del monorepo WinX.
