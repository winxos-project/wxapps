# mcp-tool — Plantilla de app headless que expone MCP tools

Una app `.wxapp` puede **no tener UI** y solo exponer tools MCP al sistema. Otros agentes (JarWinX Shell, otras apps `.wxapp`) podrán invocarlas. Esto es ideal para integraciones con servicios externos, conectores con APIs propietarias, o lógica compartida entre múltiples apps.

## Cuándo usar esto

- Conectores a APIs internas de tu empresa (que después usas desde JarWinX Shell).
- Servicios de fondo que indexan datos para que la IA del sistema los consulte.
- Wrappers de hardware específico (printers industriales, lectores RFID).
- Lógica compartida entre varias `.wxapp` tuyas.

## Estructura

```
mcp-tool/
├── package.json
├── manifest.winx.toml
├── tsconfig.json
├── src/
│   ├── main.ts            ← entrypoint headless (NO React)
│   ├── tools.ts           ← definición + handlers de las tools
│   └── tools.schema.ts    ← JSON Schemas de entrada/salida
└── tests/
    └── tools.test.ts
```

## Esqueleto de `manifest.winx.toml`

```toml
[app]
id            = "com.tuempresa.mi-conector"
name          = "Mi Conector MCP"
version       = "0.1.0"
description   = "Expone tools MCP de Mi Servicio al sistema WinX"
icon          = "assets/icon.png"
author        = "Tu Nombre"
license       = "MIT"
tier_required = 1                                     # NO necesita GUI
headless      = true                                  # arranca como daemon

[build]
entrypoint = "src/main.ts"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements.net]
egress_urls = ["https://api.mi-servicio.com/*"]

# Estas son las tools que mi app PROVEE al sistema
[provides.mcp_tools]
"mi-servicio.search"   = { description = "Busca en Mi Servicio" }
"mi-servicio.get_item" = { description = "Obtiene un item por ID" }
```

## Esqueleto de `src/main.ts`

```ts
import { registerMCPTools, runDaemon } from "@winx/aki";
import { tools } from "./tools";

registerMCPTools(tools);
await runDaemon();   // mantiene el proceso vivo y escuchando MCP requests
```

## Esqueleto de `src/tools.ts`

```ts
import type { MCPTool } from "@winx/aki";

export const tools: MCPTool[] = [
  {
    name: "mi-servicio.search",
    description: "Busca items en Mi Servicio",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Término de búsqueda" },
        limit: { type: "number", default: 10 },
      },
    },
    handler: async ({ query, limit = 10 }) => {
      const r = await fetch(
        `https://api.mi-servicio.com/search?q=${encodeURIComponent(query)}&limit=${limit}`,
      );
      return await r.json();
    },
  },
];
```

## Uso desde otra app `.wxapp`

```ts
import { useAKI } from "@winx/aki";
const aki = useAKI();
const results = await aki.call("mi-servicio.search", { query: "winx" });
```

## Uso desde JarWinX Shell (chat)

Una vez instalada, la IA del sistema puede invocar tus tools automáticamente:

> Usuario: "Busca 'kernel patches' en Mi Servicio"
> JarWinX: *llama internamente a `mi-servicio.search({ query: "kernel patches" })`*

---

> **TODO**: esta plantilla es un esqueleto documentado. Los archivos completos se generarán cuando `registerMCPTools` y `runDaemon` se estabilicen en `@winx/aki` v0.2.

## Documentación canónica

- AKI / MCP broker: [docs/01_Arquitectura_Kernel.md](../../../docs/01_Arquitectura_Kernel.md) + ADR-0005
- Modelo de permisos: [../docs/06-entitlements.md](../../docs/06-entitlements.md)
