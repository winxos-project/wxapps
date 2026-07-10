# winx-jr SDK documentation

API reference and guides for the WinX App Framework (winx-jr SDK).

## Packages

| Package             | Description                                    |
| ------------------- | ---------------------------------------------- |
| `@winx/desktop`     | Window management, compositor, notifications   |
| `@winx/registry`    | NT Registry read/write access                  |
| `@winx/aki`         | AKI MCP client (kernel tool invocation)        |
| `@winx/speech`      | STT/TTS via winx-speech                        |
| `@winx/pkg`         | Package manager client                         |
| `@winx/web-bridge`  | Dual native/browser rendering                  |

## Quick start

```typescript
import { createWindow } from "@winx/desktop";
import { getDefaultClient } from "@winx/aki";

const window = createWindow({ title: "My WinX App", width: 800, height: 600 });
window.show();

const aki = await getDefaultClient();
await aki.callTool({ tool: "winx.exec", params: { path: "winx-explorer.exe" } });
```

## See also

- [@winx/desktop API guide](desktop.md)
- [WinX app packaging guide](../../packages/README.md)
- [AKI tools reference](../../kernel/aki/README.md)
- [winx-speech API](../winx-speech/tools/README.md)
