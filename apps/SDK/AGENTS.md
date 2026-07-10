# AGENTS.md — Instrucciones para agentes IA generando `.wxapp`

> Documento orientado a **agentes IA automatizados** que vayan a generar código de aplicaciones WinX. Si eres un agente, lee este archivo **antes** de generar cualquier `.wxapp`.

---

## 0. Reglas no negociables

1. **Una `.wxapp` SIEMPRE es**: TypeScript estricto + React 18 + MUI v6 + Bun/winx-jr. No propongas Vue, Svelte, Angular, Electron, Tauri, Next.js, Webpack.
2. **Privacidad absoluta**: nunca añadas `fetch("https://api.openai.com/...")`, `firebase`, `googleapis`, `posthog`, `sentry`, `mixpanel`, `analytics.js`, ni endpoints de telemetría propios. Para IA usa `aki.call("ai.chat", ...)` (Ollama local).
3. **Multi-arquitectura**: `manifest.winx.toml` declara `targets = ["winx-x86_64", "winx-aarch64"]`. No omitas ninguno.
4. **Mínimo privilegio**: solo declara en `[entitlements].mcp_tools` las tools que el código realmente invoca.
5. **Iconografía**: Font Awesome 7 Free vía `<FaIcon name="..." />` de `@winx/icons`. Prohibido `@mui/icons-material`, `lucide-react`, `react-icons`, SVGs inline custom para iconos comunes.
6. **Theming**: nunca colores hardcodeados (`color: "#1e90ff"` ❌). Siempre `theme.palette.*` o tokens de `@winx/ui`.

---

## 1. Antes de generar código

Lee y procesa en este orden:

1. [.github/PROJECT-GUIDELINES.md](../.github/PROJECT-GUIDELINES.md) — reglas del proyecto WinX completo.
2. Este archivo (`AGENTS.md`).
3. [packages/@winx/aki/src/tools.d.ts](packages/@winx/aki/src/tools.d.ts) — **única** fuente de verdad sobre qué tools MCP existen.
4. [packages/@winx/ui/src/index.ts](packages/@winx/ui/src/index.ts) — componentes oficiales del Design Language.
5. [packages/@winx/icons/src/catalog.ts](packages/@winx/icons/src/catalog.ts) — iconos disponibles.

Si una API no aparece en los `.d.ts`, **no existe**. No inventes nombres de tools como `aki.call("ai.gpt4", ...)` o `aki.call("internet.search", ...)`.

---

## 2. Patrón canónico (cópialo, no lo recrees)

```tsx
// src/App.tsx
import { useState } from "react";
import {
  Container, Typography, TextField, Button, Paper, Box, Stack,
} from "@mui/material";
import { useAKI } from "@winx/aki";
import { useWinXTheme } from "@winx/ui";
import { FaIcon } from "@winx/icons";

export default function App() {
  const aki = useAKI();
  const { isDark } = useWinXTheme();
  const [text, setText] = useState("");

  const handleSave = async () => {
    await aki.call("fs.write_file", {
      path: "~/Documents/nota.txt",
      content: text,
    });
    await aki.call("notifications.send", {
      title: "Guardado",
      body: "Nota guardada en Documentos",
    });
  };

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1} mb={2}>
        <FaIcon name="note-sticky" size={24} />
        <Typography variant="h5">Notas</Typography>
      </Stack>
      <Paper sx={{ p: 2 }}>
        <TextField
          fullWidth multiline rows={10}
          value={text} onChange={(e) => setText(e.target.value)}
        />
        <Box mt={2} display="flex" justifyContent="flex-end">
          <Button
            variant="contained"
            startIcon={<FaIcon name="floppy-disk" />}
            onClick={handleSave}
          >
            Guardar
          </Button>
        </Box>
      </Paper>
    </Container>
  );
}
```

```tsx
// src/main.tsx — entrypoint nativo (NO MODIFICAR salvo título/tamaño)
import { createWindow } from "@winx/desktop";
import { createRoot } from "react-dom/client";
import { WinXThemeProvider } from "@winx/ui";
import App from "./App";

const window = await createWindow({
  title: "Mi App",
  width: 900,
  height: 600,
  icon: "assets/icon.png",
  theme: "system",
});

createRoot(window.container).render(
  <WinXThemeProvider>
    <App />
  </WinXThemeProvider>
);
```

```toml
# manifest.winx.toml — esqueleto mínimo
[app]
id = "com.tuempresa.mi-app"
name = "Mi App"
version = "0.1.0"
description = "Descripción breve"
icon = "assets/icon.png"
author = "Tu Nombre <tu@email.com>"
license = "MIT"
tier_required = 2

[build]
entrypoint = "src/main.tsx"
targets = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = ["fs.write_file", "notifications.send"]   # solo lo que uses

[entitlements.fs]
write_paths = ["~/Documents"]
```

---

## 3. Checklist antes de devolver código generado

- [ ] `manifest.winx.toml` presente con ambos targets.
- [ ] `tsconfig.json` con `"strict": true`.
- [ ] Solo dependencias permitidas en `package.json` (ver §4).
- [ ] Cero llamadas `fetch()` a dominios externos sin justificación documentada.
- [ ] Cero imports de `@mui/icons-material`, `lucide-react`, `react-icons`.
- [ ] Cero `localStorage`, `sessionStorage`, `IndexedDB` → usar `@winx/registry` o `bun:sqlite`.
- [ ] Cero `process.env.OPENAI_API_KEY` o similares.
- [ ] Cero colores hardcodeados — usar `useWinXTheme()` y `theme.palette.*`.
- [ ] Cada `aki.call("X.Y", ...)` aparece declarada en `[entitlements].mcp_tools`.
- [ ] Comentarios en código en **inglés** (regla PROJECT-GUIDELINES.md §14).
- [ ] Header SPDX en archivos nuevos: `// SPDX-License-Identifier: MIT`.

---

## 4. Dependencias permitidas por defecto

```json
{
  "dependencies": {
    "react": "^18",
    "react-dom": "^18",
    "@mui/material": "^6",
    "@emotion/react": "^11",
    "@emotion/styled": "^11",
    "@winx/desktop": "workspace:*",
    "@winx/aki": "workspace:*",
    "@winx/ui": "workspace:*",
    "@winx/icons": "workspace:*",
    "@winx/registry": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "@biomejs/biome": "^1.8"
  }
}
```

Añadir `@winx/speech` solo si la app **realmente** usa voz (sube `tier_required` a 3).
Añadir `@winx/web-bridge` solo si la app va a soportar también modo JarWinX Server.

Cualquier dependencia adicional requiere justificación en el PR. Prohibido sin ADR:

- Frameworks UI alternativos (`vue`, `svelte`, `solid-js`, `lit`, `preact`).
- Iconografías alternativas (`@mui/icons-material`, `lucide-react`, `react-icons`, `@tabler/icons`).
- Cliente HTTP propios (`axios`, `node-fetch`) — usar `aki.call("net.*")` o `fetch` global con URL whitelisted.
- Stores complejos (`redux`, `mobx`) salvo apps muy grandes — preferir `zustand` o React Context.
- Routing (`react-router`) — usar `@winx/desktop` Navigation o estado local.
- Cualquier paquete con dependencia cloud (`firebase`, `googleapis`, `aws-sdk`, `@sentry/*`).

---

## 5. Errores típicos que NO debes cometer

| Patrón incorrecto | Por qué falla | Patrón correcto |
| --- | --- | --- |
| `import { Save } from "@mui/icons-material"` | iconografía no estándar WinX | `import { FaIcon } from "@winx/icons"` → `<FaIcon name="floppy-disk" />` |
| `localStorage.setItem("theme", "dark")` | no persiste, no es NT-coherente | `@winx/registry` con esquema tipado |
| `fetch("https://api.openai.com/...")` | viola privacidad y firewall | `aki.call("ai.chat", { messages, model: "llama3" })` |
| `<Box sx={{ bgcolor: "#1e1e1e" }}>` | rompe theming + modo claro | `<Box sx={{ bgcolor: "background.paper" }}>` |
| `targets = ["winx-x86_64"]` | rompe CI multi-arch | `targets = ["winx-x86_64", "winx-aarch64"]` |
| `tier_required = 1` con UI | tier 1 no tiene compositor | `tier_required = 2` (GUI) o `3` (IA/voz) |
| `aki.call("fs.write_file", ...)` sin entitlement | runtime lo rechaza | declara la tool en `[entitlements].mcp_tools` |

---

## 6. Cuando dudes

1. Lee [docs/manuals/developer/wxapp_Developer_Guide.md](../docs/manuals/developer/wxapp_Developer_Guide.md) §5 (referencia completa).
2. Mira el ejemplo más parecido en [examples/](examples/).
3. Si la API que necesitas no existe en `packages/@winx/aki/src/tools.d.ts`, NO la inventes — pregunta al usuario o documenta la limitación.

---

**Última actualización**: 26 de mayo de 2026
