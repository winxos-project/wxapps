# @winx/aki

Cliente MCP para apps `.wxapp`. Permite invocar tools del kernel (AKI broker) de forma tipada.

## API

```ts
import { useAKI, registerMCPTools, runDaemon } from "@winx/aki";

// React hook
const aki = useAKI();
await aki.call("fs.read_file", { path: "~/foo.txt" });

// Streaming
const stream = aki.stream("ai.chat", { messages: [...] });
for await (const chunk of stream) { ... }

// Verificar disponibilidad (degradación tier)
const ready = await aki.isToolAvailable("speech.transcribe");

// Headless / proveedor de tools (mcp-tool template)
registerMCPTools([{ name: "...", inputSchema: {...}, handler: async (args) => {...} }]);
await runDaemon();
```

## Fuente de verdad de las tools

[src/tools.d.ts](src/tools.d.ts) declara **todas** las MCP tools del sistema con sus signatures. Los agentes IA deben usar este archivo como referencia única (no inventar tools que no estén ahí).

Si necesitas una tool nueva, ábrela como issue en el repo principal y se añade al catálogo del kernel + a este `.d.ts`.

## Testing

```ts
import { AKIMock } from "@winx/aki/testing";

AKIMock.setup({
  "fs.read_file": async ({ path }) => ({ content: "fake" }),
});

// ...corre tu test...

expect(AKIMock.wasCalled("fs.read_file")).toBe(true);
```

Ver [../../docs/08-testing.md](../../../docs/08-testing.md).
