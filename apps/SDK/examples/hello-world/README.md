# hello-world

App mínima absoluta. Una ventana con un botón que envía una notificación.

## Qué demuestra

- Estructura mínima de un proyecto `.wxapp`.
- `manifest.winx.toml` con lo imprescindible.
- `createWindow` + `WinXThemeProvider`.
- Una sola llamada `aki.call("notifications.send", ...)`.
- `<FaIcon />` básico.

## Qué NO demuestra

- Tests (ver `notes/`).
- Persistencia (ver `notes/`).
- IA (ver `ai-summarizer/`).

## Código completo

`manifest.winx.toml`:

```toml
[app]
id            = "org.winx.examples.hello-world"
name          = "Hello World"
version       = "0.1.0"
tier_required = 2

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = ["notifications.send"]
```

`src/main.tsx`:

```tsx
// SPDX-License-Identifier: MIT
import { createWindow } from "@winx/desktop";
import { createRoot } from "react-dom/client";
import { WinXThemeProvider } from "@winx/ui";
import { CssBaseline, Button, Stack, Typography } from "@mui/material";
import { useAKI } from "@winx/aki";
import { FaIcon } from "@winx/icons";

function App() {
  const aki = useAKI();
  return (
    <Stack spacing={2} alignItems="center" justifyContent="center" sx={{ height: "100vh" }}>
      <FaIcon name="hand-wave" size={64} color="primary.main" />
      <Typography variant="h4">¡Hola, WinX!</Typography>
      <Button
        variant="contained"
        startIcon={<FaIcon name="bell" />}
        onClick={() =>
          aki.call("notifications.send", {
            title: "Hello World",
            body: "¡Funciona!",
          })
        }
      >
        Notificar
      </Button>
    </Stack>
  );
}

const window = await createWindow({ title: "Hello World", width: 400, height: 300 });
createRoot(window.container).render(
  <WinXThemeProvider>
    <CssBaseline />
    <App />
  </WinXThemeProvider>,
);
```

Eso es todo. ~30 líneas para una app WinX completa.
