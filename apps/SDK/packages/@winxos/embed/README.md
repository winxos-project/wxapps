# @winx/embed

Loaders perezosos de **motores web** para `winx-jr` (patron **P2** de la
nativizacion, ADR-0078/0052): se *embebe* el motor, no se reescribe.

| Loader | Motor | App nativa |
| --- | --- | --- |
| `mountMonaco` | monaco-editor | `winx-code` |
| `mountXterm` | xterm.js | `winx-terminal`, consolas |
| `mountPdf` | pdfjs-dist | `winx-docview` |

Los motores son **peer-deps opcionales**: se importan con specifier en variable
para no resolverlos en build (se cargan en runtime si la app los declara).

```ts
import { mountMonaco } from "@winx/embed/monaco";
const ed = await mountMonaco(el, { language: "typescript", value: code });
```
