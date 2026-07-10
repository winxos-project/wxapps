# Guía del Desarrollador de `.wxapp` — WinX Application Framework

> **Audiencia**: desarrolladores con experiencia en React.js o TypeScript que quieren crear aplicaciones nativas para WinX o migrar apps web existentes.
>
> **Versión objetivo**: WinX v1.0 (apps nativas) + v1.3 (JarWinX Server).
>
> **Estado**: documento vivo — evoluciona con el SDK.

---

## 0. TL;DR — Lo mínimo para empezar

```bash
# 1. Instalar WinX-JR en tu máquina de desarrollo (WSL2)
curl -fsSL https://get.winxos.eu/jr | bash       # instala winx-jr (fork de Bun)

# 2. Crear una nueva app
bun create winx-app mi-primera-app
cd mi-primera-app

# 3. Desarrollar (servidor de desarrollo con hot reload)
bun run dev

# 4. Compilar para nativo (x86-64)
bun build --compile --target=winx-x86_64 src/main.tsx --outfile dist/mi-primera-app.wxapp

# 5. Compilar para JarWinX Server (web)
bun build --target browser --outdir dist/web/
```

Si vienes de React.js, tu código ya casi funciona. Leer §6 para la guía de migración.

---

## 1. ¿Qué es una `.wxapp`?

Una `.wxapp` es una **aplicación de escritorio para WinX** construida con TypeScript/React y compilada a un **binario auto-contenido** (modo nativo) o a un **bundle estático** (modo JarWinX Server).

### 1.1 Dos modos de ejecución

| Modo | Cómo funciona | Comando de build | Caso de uso |
| --- | --- | --- | --- |
| **Nativo** | El binario `.wxapp` incluye el runtime WinX-JR embebido. Se ejecuta directamente en el equipo. | `bun build --compile --target=winx-x86_64` | App de escritorio instalada localmente |
| **JarWinX Server** | La app se compila a HTML+JS+CSS y es servida por `jarwinx-serverd` desde el equipo WinX a cualquier navegador. | `bun build --target browser --outdir dist/` | Acceso remoto, colaboración, kiosk |

Una misma app puede funcionar en **ambos modos** usando el SDK `@winxos/web-bridge`, que detecta el entorno en tiempo de ejecución y adapta las llamadas al sistema de forma transparente.

### 1.2 ¿Por qué React + MUI?

WinX adopta **React 18 + Material UI v6** como stack oficial por:

- Compatibilidad nativa con el ecosistema npm completo.
- TypeScript first-class.
- Sistema de theming de MUI adaptable al WinX Design Language (Fluent-inspired).
- Reutilización directa de código de tus apps React.js existentes.

> **Nota para migradores de React web**: el código de componentes React funciona sin cambios. Solo necesitas adaptar las llamadas al sistema (fetch, localStorage, APIs nativas) a los equivalentes `@winxos/*`.

### 1.3 Relación con el ecosistema WinX

```
Tu app (.wxapp TypeScript + React)
         │
         ├── @winxos/desktop    →  Ventanas, menús, tray, notificaciones
         ├── @winxos/aki        →  MCP tools (fs, process, registry, IA...)
         ├── @winxos/registry   →  Registro NT (configuración persistente)
         ├── @winxos/speech     →  STT/TTS local
         ├── @winxos/ui         →  Componentes MUI extendidos (WinX Design Language)
         └── @winxos/web-bridge →  Compatibilidad dual nativo/JarWinX Server
                 │
         WinX-JR (Bun fork) ← runtime
                 │
         WinX-NT / AKI ← kernel + broker MCP
```

---

## 2. Arquitectura interna del formato `.wxapp`

### 2.1 Modo nativo

```
mi-app.wxapp (binario ELF x86_64 o aarch64)
├── Runtime WinX-JR embebido (Bun fork + JavaScriptCore LGPL-dyn)
├── Bundle JS/TS compilado (tu código + dependencias)
├── Assets estáticos (imágenes, fuentes, etc.)
└── manifest.winx.toml  ← declaración de entitlements y MCP tools
```

El binario es auto-contenido: no necesita un runtime externo instalado. El enlace dinámico con `libJavaScriptCore.so` se resuelve en el equipo destino (instalado como `.wxpkg` separado: `webkit-jsc`).

### 2.2 Modo web (JarWinX Server)

```
dist/web/
├── index.html
├── assets/
│   ├── main.[hash].js     ← bundle React + tu código
│   ├── vendor.[hash].js   ← React + MUI
│   └── style.[hash].css
└── manifest.json          ← igual que manifest.winx.toml pero en JSON
```

La app web se monta dentro de un `<iframe sandbox>` en el JarWinX Web Shell. Comunica con el equipo WinX vía `postMessage` → `@winxos/web-bridge` → WebSocket AKI Bridge.

### 2.3 `manifest.winx.toml` — El corazón de la app

```toml
# manifest.winx.toml — obligatorio en toda .wxapp
[app]
id      = "com.tuempresa.mi-app"   # reverse-domain, único en el Store
name    = "Mi App"                  # nombre display
version = "0.1.0"
description = "Descripción breve visible en el Store"
icon    = "assets/icon.png"         # PNG 256×256 mínimo
author  = "Tu Nombre <tu@email.com>"
license = "MIT"
tier_required = 2                   # mínimo: 1=base, 2=desktop (GUI), 3=servicios IA

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]   # ambas arquitecturas obligatorias

[entitlements]
# Declara explícitamente los permisos MCP que necesita la app.
# El usuario ve esta lista al instalar. Solo se conceden los aquí declarados.
mcp_tools = [
  "fs.read_file",
  "fs.write_file",
  "fs.list_dir",
  "notifications.send",
]

[entitlements.fs]
read_paths  = ["~/Documents", "~/Desktop", "~/.config/mi-app"]
write_paths = ["~/.config/mi-app", "~/Documents/mi-app"]

[store]
category    = "productivity"        # ver categorías en docs/07_WinX_StoreAndUpdate.md
screenshots = ["assets/screen1.png", "assets/screen2.png"]
homepage    = "https://github.com/tuusuario/mi-app"
```

---

## 3. Entorno de desarrollo

### 3.1 Requisitos del sistema

| Herramienta | Versión mínima | Notas |
| --- | --- | --- |
| **Windows 11** | 23H2+ | Host de desarrollo oficial. |
| **WSL2** | Ubuntu 24.04 LTS | Builds Linux nativos, compilación cross-arch. |
| **PowerShell** | 7.4+ (`pwsh`) | Scripts de toolchain en el host. |
| **Git for Windows** | 2.44+ | VCS. |
| **WinX-JR (Bun fork)** | ≥ 1.1 | Runtime + bundler + gestor de paquetes. Instalar en WSL2. |
| **Node.js** | — | **No necesario**: WinX-JR lo reemplaza completamente. |
| **VSCodium** | 1.89+ | IDE recomendado. Extensión `winx-mcp` para integración AKI. |

> **¿Por qué WSL2 y no directamente Windows?** El compilador cruzado para targets `winx-x86_64` y `winx-aarch64` es un toolchain Linux (LLVM + zig). La compilación y los tests de integración requieren WSL2. El desarrollo cotidiano (editar, ver cambios en hot reload) puede hacerse desde Windows si usas el servidor de desarrollo del SDK (`bun run dev` dentro de WSL2, accesible en `localhost:3000`).

### 3.2 Instalación paso a paso

#### Paso 1 — Instalar WSL2 con Ubuntu 24.04

```powershell
# En PowerShell 7 (host Windows)
wsl --install -d Ubuntu-24.04
wsl --set-default Ubuntu-24.04
```

#### Paso 2 — Instalar WinX-JR en WSL2

```bash
# Dentro de WSL2 (bash)
# WinX-JR es un fork de Bun; se instala igual que Bun pero con el instalador WinX
curl -fsSL https://get.winxos.eu/jr | bash
# Reiniciar sesión o source el profile
source ~/.bashrc

# Verificar instalación
bun --version   # debe mostrar "WinX-JR x.y.z (Bun fork)"
```

#### Paso 3 — Clonar el repositorio WinX (monorepo de apps)

```bash
cd ~
git clone https://github.com/winx-project/winx.git
cd winx/apps

# Instalar todas las dependencias del workspace de una vez
bun install
```

> La carpeta `node_modules/` vive dentro de WSL2 para evitar la penalización de I/O de NTFS. **No mover** esta carpeta a la ruta Windows (`/mnt/c/...`).

#### Paso 4 — Configurar VSCodium (recomendado)

1. Instalar **VSCodium** desde WinX Store (`winxos-pkg install vscodium`).
2. Instalar extensiones:
   - `ms-vscode-remote.remote-wsl` — para abrir el proyecto en contexto WSL2.
   - `dbaeumer.vscode-eslint`
   - `esbenp.prettier-vscode`
   - `winx.winx-mcp` — integración AKI (disponible en WinX Store).
3. Abrir el workspace: `code --folder-uri vscode-remote://wsl+Ubuntu-24.04/home/user/winx/apps`

#### Paso 5 — (Opcional) QEMU para pruebas en WinX real

Para probar tu app en un entorno WinX real antes de distribuirla:

```powershell
# En PowerShell 7 (host Windows) — requiere QEMU instalado
make qemu-test ARCH=x86_64   # lanza WinX en QEMU x86-64 con tu app
make qemu-test ARCH=aarch64  # lanza WinX en QEMU aarch64
```

---

## 4. Creación de tu primera app

### 4.1 Scaffold con la plantilla oficial

```bash
# Desde apps/ del repositorio WinX
bun create winx-app wxapps/mi-primera-app

# Responde las preguntas del asistente:
# ✔ Nombre display: Mi Primera App
# ✔ ID inverso: com.tuempresa.mi-primera-app
# ✔ Plantilla: desktop-app (o note-app, todo-app, dashboard...)
# ✔ ¿Integrar AKI? Sí
# ✔ ¿Soporte JarWinX Server? Sí
```

Estructura generada:

```
wxapps/mi-primera-app/
├── package.json
├── manifest.winx.toml
├── tsconfig.json
├── biome.json            ← linter/formatter (@winxos/biome-config)
├── src/
│   ├── main.tsx          ← entrypoint nativo
│   ├── web.tsx           ← entrypoint web (JarWinX Server)
│   ├── App.tsx           ← componente raíz React
│   ├── components/
│   │   └── ...
│   └── hooks/
│       └── useWinXTheme.ts
├── assets/
│   ├── icon.png
│   └── icon.ico
└── tests/
    └── App.test.tsx
```

### 4.2 Estructura de `main.tsx` (modo nativo)

```tsx
// src/main.tsx — entrypoint para binario .wxapp nativo
import { createWindow } from "@winxos/desktop";
import { createRoot } from "react-dom/client";
import { WinXThemeProvider } from "@winxos/ui";
import App from "./App";

// createWindow crea una ventana nativa del compositor Wayland de WinX
const window = await createWindow({
  title: "Mi Primera App",
  width: 900,
  height: 600,
  minWidth: 400,
  minHeight: 300,
  icon: "assets/icon.png",
  // Declaración de tema WinX (sincronizado con UxTheme del sistema)
  theme: "system",    // "system" | "light" | "dark"
});

const root = createRoot(window.container);
root.render(
  <WinXThemeProvider>
    <App />
  </WinXThemeProvider>
);
```

### 4.3 Estructura de `web.tsx` (modo JarWinX Server)

```tsx
// src/web.tsx — entrypoint para build web (JarWinX Server)
import { createRoot } from "react-dom/client";
import { WinXThemeProvider } from "@winxos/ui";
import { WebBridgeProvider } from "@winxos/web-bridge";
import App from "./App";

// En modo web, el ThemeProvider obtiene el tema vía GET /api/theme
// y WebBridgeProvider habilita la comunicación con el equipo WinX

const root = createRoot(document.getElementById("root")!);
root.render(
  <WebBridgeProvider>
    <WinXThemeProvider>
      <App />
    </WinXThemeProvider>
  </WebBridgeProvider>
);
```

### 4.4 Componente App.tsx típico

```tsx
// src/App.tsx
import { useState } from "react";
import {
  Container,
  Typography,
  TextField,
  Button,
  Paper,
  Box,
} from "@mui/material";
import { useAKI } from "@winxos/aki";

export default function App() {
  const aki = useAKI();   // hook unificado: funciona igual en nativo y web
  const [content, setContent] = useState("");

  const handleSave = async () => {
    // Llamada al sistema a través del AKI — misma API en nativo y web
    await aki.call("fs.write_file", {
      path: "~/Documents/nota.txt",
      content,
    });
    await aki.call("notifications.send", {
      title: "Guardado",
      body: "Nota guardada correctamente",
    });
  };

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Typography variant="h5" gutterBottom>Mi Primera App</Typography>
      <Paper sx={{ p: 2 }}>
        <TextField
          fullWidth
          multiline
          rows={10}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Escribe algo..."
        />
        <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
          <Button variant="contained" onClick={handleSave}>
            Guardar
          </Button>
        </Box>
      </Paper>
    </Container>
  );
}
```

### 4.5 Servidor de desarrollo

```bash
# Inicia hot-reload en localhost:3000 (modo web simulado)
bun run dev

# Con simulación de AKI (respuestas mock para desarrollo sin WinX real)
bun run dev --aki-mock
```

---

## 5. SDK de WinX — Referencia completa

### 5.1 `@winxos/desktop` — Gestión de ventanas nativas

Solo disponible en modo nativo (en modo web, estas llamadas son no-ops o están redirigidas al Window Manager del JarWinX Web Shell).

```ts
import {
  createWindow,
  Window,
  Menu,
  Tray,
  Dialog,
  Clipboard,
  Shell,
} from "@winxos/desktop";

// Crear ventana principal
const win = await createWindow({ title: "Mi App", width: 1024, height: 768 });

// Menú de aplicación nativo
const menu = Menu.buildFromTemplate([
  {
    label: "Archivo",
    submenu: [
      { label: "Nuevo", accelerator: "Ctrl+N", click: () => {} },
      { label: "Abrir...", accelerator: "Ctrl+O", click: () => {} },
      { type: "separator" },
      { label: "Salir", role: "quit" },
    ],
  },
  {
    label: "Ver",
    submenu: [
      { label: "Pantalla completa", role: "toggleFullScreen" },
    ],
  },
]);
win.setMenu(menu);

// Icono en la bandeja del sistema
const tray = new Tray("assets/tray.png");
tray.setToolTip("Mi App");
tray.setContextMenu(menu);

// Diálogos nativos del sistema
const filePath = await Dialog.showOpenFileDialog({
  title: "Abrir archivo",
  filters: [{ name: "Texto", extensions: ["txt", "md"] }],
});

// Portapapeles
await Clipboard.writeText("Hola WinX");
const text = await Clipboard.readText();

// Abrir en explorador / app externa
await Shell.openPath("~/Documents");
await Shell.openExternal("https://winxos.eu");
```

### 5.2 `@winxos/aki` — Interfaz con el kernel (MCP tools)

El módulo más importante. Funciona igual en modo nativo y modo web (web lo redirige por `@winxos/web-bridge`). Todas las calls devuelven `Promise`.

```ts
import { useAKI, AKI } from "@winxos/aki";

// Hook React (componentes funcionales)
function MiComponente() {
  const aki = useAKI();

  // Sistema de archivos
  const content = await aki.call("fs.read_file", { path: "~/Documents/nota.txt" });
  await aki.call("fs.write_file", { path: "~/Documents/nota.txt", content: "..." });
  const entries = await aki.call("fs.list_dir", { path: "~/Documents" });
  await aki.call("fs.delete", { path: "~/Documents/nota.txt" });
  await aki.call("fs.copy", { from: "~/a.txt", to: "~/b.txt" });

  // Búsqueda local (índice Tantivy)
  const results = await aki.call("fs.search", { query: "winx", path: "~/Documents" });

  // Notificaciones
  await aki.call("notifications.send", {
    title: "Título",
    body: "Mensaje",
    icon: "assets/icon.png",      // opcional
    actions: [{ id: "open", label: "Abrir" }],  // opcional
  });

  // Procesos
  const procs = await aki.call("process.list", {});
  await aki.call("process.kill", { pid: 1234 });
  const result = await aki.call("process.exec", {
    cmd: "winxos-pkg",
    args: ["list", "--installed"],
  });

  // Registro NT (configuración persistente)
  await aki.call("registry.set_value", {
    key: "HKCU\\Software\\MiApp\\Settings",
    name: "theme",
    type: "REG_SZ",
    value: "dark",
  });
  const value = await aki.call("registry.get_value", {
    key: "HKCU\\Software\\MiApp\\Settings",
    name: "theme",
  });

  // IA local (winx-models vía JarWinX Shell)
  const response = await aki.call("ai.chat", {
    messages: [{ role: "user", content: "Resume este texto: ..." }],
    model: "qwen2.5:1.5b",    // modelo del catálogo winx-models cargado en el equipo
  });

  // Servicios
  const services = await aki.call("services.list", {});
  await aki.call("services.start", { name: "winx-speech" });
  await aki.call("services.stop", { name: "winx-speech" });

  // Gestión de paquetes
  await aki.call("packages.install", { name: "firefox-esr" });
  await aki.call("packages.remove", { name: "firefox-esr" });
  const installed = await aki.call("packages.list_installed", {});

  // Display
  const monitors = await aki.call("display.list_monitors", {});
  await aki.call("display.set_brightness", { monitor: 0, value: 80 });

  // Audio
  const devices = await aki.call("audio.list_devices", {});
  await aki.call("audio.set_volume", { device: "default", value: 75 });

  // Energía
  await aki.call("power.suspend", {});
  await aki.call("power.shutdown", {});
}

// Uso fuera de React (con instancia directa)
const aki = new AKI();
await aki.connect();   // no necesario en hooks; el hook conecta automáticamente
```

**Tools disponibles** (catálogo v1.2 = 43 tools, particionadas por scope):

| Scope | Tools |
| --- | --- |
| `fs.*` | `read_file`, `write_file`, `list_dir`, `delete`, `copy`, `move`, `stat`, `search`, `watch` |
| `process.*` | `list`, `kill`, `exec`, `get_info` |
| `registry.*` | `get_value`, `set_value`, `delete_value`, `list_keys`, `list_values` |
| `notifications.*` | `send`, `dismiss`, `list` |
| `services.*` | `list`, `start`, `stop`, `restart`, `get_status` |
| `packages.*` | `install`, `remove`, `list_installed`, `search`, `update` |
| `display.*` | `list_monitors`, `set_resolution`, `set_brightness`, `take_screenshot` |
| `audio.*` | `list_devices`, `set_volume`, `get_volume`, `play_file` |
| `power.*` | `suspend`, `hibernate`, `shutdown`, `reboot`, `get_profile` |
| `ai.*` | `chat`, `list_models`, `load_model`, `unload_model` |
| `speech.*` | `transcribe`, `synthesize`, `list_voices` |
| `shell.*` | `run_query`, `get_context` |

### 5.3 `@winxos/registry` — Registro NT

Abstracción de alto nivel sobre `aki.call("registry.*")` con autocompletado TypeScript:

```ts
import { Registry, HKCU, HKLM } from "@winxos/registry";

// Definir el esquema de configuración de tu app (con tipos)
const settings = Registry.open({
  root: HKCU,
  key: "Software\\MiApp\\Settings",
  schema: {
    theme: { type: "string", default: "system" },
    fontSize: { type: "number", default: 14 },
    autoSave: { type: "boolean", default: true },
    recentFiles: { type: "array<string>", default: [] },
  },
});

// Leer/escribir con tipos inferidos
const theme = await settings.get("theme");     // string
await settings.set("fontSize", 16);            // number
const autoSave = await settings.get("autoSave"); // boolean

// Observar cambios (reactivo)
settings.watch("theme", (newValue) => {
  console.log("Tema cambiado a:", newValue);
});
```

### 5.4 `@winxos/ui` — Componentes WinX Design Language

Extensión de MUI v6 con el vocabulario visual de WinX (Fluent-inspired):

```tsx
import {
  WinXThemeProvider,
  useWinXTheme,
  TitleBar,
  Acrylic,
  FluentCard,
  WinXButton,
  WinXTextField,
  SettingsRow,
  SettingsGroup,
  NavigationView,
  NavigationItem,
  CommandBar,
  CommandBarButton,
  StatusBar,
  Pivot,
  PivotItem,
} from "@winxos/ui";

function MiApp() {
  const { theme, accentColor, isDark } = useWinXTheme();

  return (
    <WinXThemeProvider>
      {/* Barra de título nativa WinX (con botones min/max/close) */}
      <TitleBar title="Mi App" icon="assets/icon.png" />

      {/* Panel con efecto acrílico (blur de fondo, como Windows 11) */}
      <Acrylic intensity={0.7}>
        <FluentCard elevation={1}>
          <SettingsGroup title="Apariencia">
            <SettingsRow
              title="Tema"
              description="Claro, oscuro o seguir el sistema"
              control={<WinXButton>Cambiar</WinXButton>}
            />
          </SettingsGroup>
        </FluentCard>
      </Acrylic>

      {/* CommandBar (estilo barra de herramientas Fluent) */}
      <CommandBar>
        <CommandBarButton icon="Save" label="Guardar" onClick={() => {}} />
        <CommandBarButton icon="Undo" label="Deshacer" onClick={() => {}} />
      </CommandBar>

      {/* NavigationView (panel lateral de navegación estilo WinX) */}
      <NavigationView>
        <NavigationItem icon="Home" label="Inicio" />
        <NavigationItem icon="Settings" label="Ajustes" />
      </NavigationView>

      {/* Pivot (pestañas estilo Fluent) */}
      <Pivot>
        <PivotItem label="General">...</PivotItem>
        <PivotItem label="Avanzado">...</PivotItem>
      </Pivot>
    </WinXThemeProvider>
  );
}
```

### 5.5 `@winxos/speech` — Voz local (Tier 3)

Disponible cuando `winx-speech` está instalado. La app debe declarar `tier_required = 3` si depende de este módulo, o verificar disponibilidad en runtime.

```ts
import { Speech, useSpeech } from "@winxos/speech";

// Verificar disponibilidad
const available = await Speech.isAvailable();

// STT — transcripción de audio
const speech = new Speech();
speech.onTranscript((text, isFinal) => {
  if (isFinal) console.log("Transcripción:", text);
});
await speech.startListening({ language: "es-ES" });
await speech.stopListening();

// TTS — síntesis de voz
await speech.speak("Hola, soy JarWinX", { voice: "es_ES-davefx-medium", rate: 1.0 });

// Hook React
function VoiceButton() {
  const { isListening, transcript, startListening, stopListening, speak } = useSpeech();

  return (
    <Button onClick={isListening ? stopListening : startListening}>
      {isListening ? "Parar" : "Hablar"}
    </Button>
  );
}
```

### 5.6 `@winxos/web-bridge` — Compatibilidad dual nativo/web

Este módulo es **el puente** que hace posible que la misma app funcione en modo nativo y en JarWinX Server sin cambios de código:

```ts
import { WebBridge, isNativeMode, isWebMode } from "@winxos/web-bridge";

// Detección de entorno
if (isNativeMode()) {
  console.log("Ejecutando en WinX como binario nativo");
} else if (isWebMode()) {
  console.log("Ejecutando en navegador vía JarWinX Server");
}

// El módulo @winxos/aki ya usa @winxos/web-bridge internamente.
// Solo necesitas importarlo directamente para casos avanzados:

const bridge = new WebBridge();

// Llamada AKI (equivalente a @winxos/aki, pero más explícita)
const result = await bridge.call("fs.read_file", { path: "~/Documents/nota.txt" });

// Suscribirse a eventos del sistema en tiempo real
bridge.on("theme_changed", (theme) => {
  // El tema del equipo cambió; actualiza tu ThemeProvider
});
bridge.on("notification_action", ({ id, actionId }) => {
  // El usuario hizo clic en un botón de notificación
});
```

**Tabla de compatibilidad por módulo:**

| Módulo | Modo nativo | Modo web (JarWinX Server) | Notas |
| --- | --- | --- | --- |
| `@winxos/desktop` (Window, Menu...) | ✅ Completo | ⚠️ No-op / delegado al Web Shell | El JarWinX Web Shell gestiona las ventanas |
| `@winxos/aki` | ✅ UNIX socket directo | ✅ Via WebSocket AKI Bridge | Transparente con `@winxos/web-bridge` |
| `@winxos/registry` | ✅ Completo | ✅ Via `@winxos/aki` | |
| `@winxos/ui` | ✅ Completo | ✅ Completo | Tema sincronizado vía `GET /api/theme` |
| `@winxos/speech` | ✅ Si tier 3 activo | ✅ Via AKI Bridge (tool `speech.*`) | |
| `@winxos/web-bridge` | ✅ (no-op bridge) | ✅ postMessage + WebSocket | |

---

## 6. Migración de apps React.js existentes

### 6.1 Evaluación de compatibilidad

Antes de migrar, clasifica cada parte de tu app en una de estas categorías:

| Categoría | Ejemplos | Esfuerzo |
| --- | --- | --- |
| **Funciona sin cambios** | Componentes React puro, lógica de negocio, cálculos, formatos de datos, MUI, CSS, librerías npm | Ninguno |
| **Sustitución directa** | `fetch()` → `aki.call("net.*")`, `localStorage` → `@winxos/registry`, `Notification API` → `aki.call("notifications.send")` | Bajo |
| **Adaptación necesaria** | Llamadas a APIs REST propias, autenticación de usuario, WebSockets hacia tu servidor | Medio |
| **Reescritura parcial** | Código que depende del DOM del navegador específicamente (p. ej., `window.location`, `navigator.geolocation`) | Medio |
| **No aplicable** | Funcionalidades exclusivamente web (SEO, server-side rendering, cookies HTTP propias) | — |

### 6.2 Guía de migración paso a paso

#### Paso 1 — Crear el scaffold WinX

```bash
# Clona o copia tu app React.js dentro del workspace de apps
cp -r /ruta/a/mi-react-app wxapps/mi-app-migrada

# Desde apps/ del monorepo WinX
bun create winx-app wxapps/mi-app-migrada --from-existing
# El asistente detecta el package.json existente y genera el manifest.winx.toml
```

#### Paso 2 — Sustituir el entrypoint

Renombra tu `index.tsx` o `main.tsx` actual a `App.tsx` (si no lo es ya) y crea los entrypoints WinX:

```bash
mv wxapps/mi-app-migrada/src/main.tsx wxapps/mi-app-migrada/src/App.tsx
# Copia las plantillas de entrypoint desde el scaffold
cp apps/sdk/templates/main.tsx wxapps/mi-app-migrada/src/main.tsx
cp apps/sdk/templates/web.tsx wxapps/mi-app-migrada/src/web.tsx
```

#### Paso 3 — Sustituir llamadas de sistema

| API Web anterior | Equivalente WinX | Notas |
| --- | --- | --- |
| `localStorage.setItem(k, v)` | `await aki.call("registry.set_value", {...})` o `settings.set(k, v)` con `@winxos/registry` | |
| `localStorage.getItem(k)` | `await aki.call("registry.get_value", {...})` o `settings.get(k)` | |
| `fetch("/api/files")` (tu propio backend) | `await aki.call("fs.list_dir", { path: "..." })` | Si era para leer archivos del usuario |
| `fetch("https://api.externa.com/...")` | `await aki.call("net.http_get", { url: "..." })` | Requiere URL en whitelist de firewall WinX |
| `new Notification("título", {...})` | `await aki.call("notifications.send", {...})` | |
| `window.location.href = "..."` | `await aki.call("shell.open_url", { url: "..." })` o Router interno | |
| `window.open("...", "_blank")` | `await aki.call("shell.open_external", { url: "..." })` | |
| `navigator.clipboard.writeText(t)` | `Clipboard.writeText(t)` de `@winxos/desktop` | |
| `MediaRecorder` / `getUserMedia` | `aki.call("audio.*")` + `aki.call("speech.*")` | |
| `IndexedDB` | SQLite vía `aki.call("fs.write_file")` o librería `bun:sqlite` | WinX-JR expone `bun:sqlite` |

#### Paso 4 — Adaptar el sistema de temas

Si tu app ya usa MUI y su sistema de theming, la adaptación es mínima:

```tsx
// Antes (React web)
import { createTheme, ThemeProvider } from "@mui/material";
const theme = createTheme({ palette: { mode: "dark" } });

// Después (WinX)
import { WinXThemeProvider } from "@winxos/ui";
// WinXThemeProvider obtiene el tema del sistema automáticamente.
// Para sobreescribir parcialmente:
import { useWinXTheme } from "@winxos/ui";
const { muiTheme } = useWinXTheme();
// muiTheme ya es el tema del sistema WinX; puedes extenderlo con createTheme(muiTheme, {...})
```

#### Paso 5 — Verificar dependencias incompatibles

Algunas dependencias npm no son compatibles con WinX-JR o con el entorno de escritorio:

```bash
# Analiza las incompatibilidades
bun run winx-check-deps

# Dependencias a evitar:
# - Polyfills de browser (no necesarios, WinX-JR es un runtime completo)
# - @vercel/*, next.js, remix (SSR frameworks; no aplicables)
# - googleapis, firebase/* (dependencias cloud con telemetría)
# - electron (sustituido por @winxos/desktop)
```

#### Paso 6 — Declarar entitlements

```toml
# manifest.winx.toml — añade los permisos que tu app necesita
[entitlements]
mcp_tools = [
  "fs.read_file",
  "fs.write_file",
  "notifications.send",
  # ... añade solo lo que necesitas (principio de mínimo privilegio)
]
```

#### Paso 7 — Compilar y probar

```bash
# Probar en modo web primero (más rápido en desarrollo)
bun run dev --aki-mock

# Compilar modo nativo
bun run build:native

# Compilar modo web
bun run build:web

# Probar en QEMU (si tienes WinX instalado en QEMU)
bun run deploy:qemu    # copia el .wxapp a la imagen QEMU y lo lanza
```

---

## 7. Compilación para ambos modos

### 7.1 Scripts `package.json` estándar

Cada app `.wxapp` debe incluir estos scripts en su `package.json`:

```json
{
  "scripts": {
    "dev":           "winx-jr dev --aki-mock --port 3000",
    "build":         "bun run build:native && bun run build:web",
    "build:native":  "bun run build:native:x86_64 && bun run build:native:arm64",
    "build:native:x86_64": "bun build --compile --target=winx-x86_64 src/main.tsx --outfile ../../out/apps/x86_64/mi-app.wxapp",
    "build:native:arm64":  "bun build --compile --target=winx-aarch64 src/main.tsx --outfile ../../out/apps/aarch64/mi-app.wxapp",
    "build:web":     "bun build src/web.tsx --target browser --outdir ../../out/web/mi-app --splitting",
    "test":          "bun test",
    "lint":          "biome check src/",
    "typecheck":     "tsc --noEmit"
  }
}
```

### 7.2 Build desde el monorepo (todas las apps)

```bash
# Desde la raíz del monorepo WinX
make apps-all        # compila todas las .wxapp para x86_64 y aarch64

# O app por app
make app APP=mi-app ARCH=x86_64
make app APP=mi-app ARCH=aarch64
```

### 7.3 Targets de compilación disponibles

| Target | Plataforma | Notas |
| --- | --- | --- |
| `winx-x86_64` | WinX en x86-64 (Intel/AMD) | Producción |
| `winx-aarch64` | WinX en ARM64 (Apple Silicon, ARM servers) | Producción |
| `browser` | Cualquier navegador moderno (JarWinX Server) | Producción |
| `bun` | Bun/WinX-JR local (sin compilar) | Solo desarrollo |

> **Ambas arquitecturas son obligatorias** para publicar en el WinX Store. El CI bloquea PRs que no compilen o no pasen tests en x86_64 y aarch64.

### 7.4 Optimizaciones de build

```bash
# Tree-shaking automático: Bun elimina código no usado
# Para builds más pequeños:
bun build --compile --target=winx-x86_64 src/main.tsx \
  --outfile dist/mi-app.wxapp \
  --minify \
  --sourcemap=none

# Para builds de desarrollo (con sourcemaps):
bun build --compile --target=winx-x86_64 src/main.tsx \
  --outfile dist/mi-app.dev.wxapp \
  --sourcemap=inline
```

---

## 8. WinX Design Language — Guía de estilo visual

### 8.1 Principios

WinX adopta un lenguaje visual **Fluent-inspired** con identidad propia:

- **Acrilicidad**: superficies con blur del fondo (efecto acrílico).
- **Redondeo consistente**: `borderRadius: 8px` como base.
- **Color de énfasis del sistema**: siempre usar `theme.palette.primary.main` (el color lo elige el usuario en WinX Settings).
- **Tipografía**: `"Segoe UI Variable"` (fuente del sistema) con fallback `"Inter"`.
- **Iconografía**: Material Symbols (subset `@mui/icons-material`) + iconos WinX propios en `@winxos/ui/icons`.
- **Animaciones**: sutiles, respetan `prefers-reduced-motion`.
- **Densidad**: compacta por defecto (MUI `dense`); configurable en Settings.

### 8.2 Paleta de colores del sistema

```ts
// El tema del sistema llega via WinXThemeProvider; no hardcodees colores
import { useWinXTheme } from "@winxos/ui";

function MiComponente() {
  const { theme } = useWinXTheme();

  return (
    <Box sx={{
      backgroundColor: theme.palette.background.paper,  // usar siempre tokens
      color: theme.palette.text.primary,
      borderRadius: theme.shape.borderRadius,
      border: `1px solid ${theme.palette.divider}`,
    }}>
      <Typography sx={{ color: theme.palette.primary.main }}>
        Texto con color de énfasis
      </Typography>
    </Box>
  );
}
```

### 8.3 Patrones de layout recomendados

```tsx
// Layout con NavigationView (panel lateral) + área de contenido
import { NavigationView, NavigationItem } from "@winxos/ui";

function AppLayout() {
  const [page, setPage] = useState("home");

  return (
    <NavigationView
      items={[
        { id: "home", label: "Inicio", icon: "Home" },
        { id: "settings", label: "Ajustes", icon: "Settings" },
      ]}
      selected={page}
      onSelect={setPage}
      headerContent={<AppTitle />}
      footerContent={<UserInfo />}
    >
      {page === "home" && <HomePage />}
      {page === "settings" && <SettingsPage />}
    </NavigationView>
  );
}
```

### 8.4 Modo oscuro / claro automático

```tsx
// @winxos/ui gestiona el modo automáticamente según el tema del sistema.
// Puedes leer el modo actual:
const { isDark, mode } = useWinXTheme();

// Para imágenes que deben cambiar con el tema:
const logo = isDark ? logoLight : logoDark;

// Para CSS condicional:
<Box sx={{
  backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)",
}} />
```

---

## 9. Integración con IA local (AKI + JarWinX Shell)

### 9.1 Añadir IA a tu app

WinX incluye inferencia local a través de **winx-models** (runtime llama.cpp con API compatible Ollama, servido vía JarWinX Shell, Tier 3 — ver §9.4). Tu app puede usar IA sin ninguna API key ni conexión a internet:

```tsx
import { useAKI } from "@winxos/aki";
import { useState } from "react";
import { TextField, Button, Paper, Typography } from "@mui/material";

function AIAssistant() {
  const aki = useAKI();
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAsk = async () => {
    setLoading(true);
    try {
      const result = await aki.call("ai.chat", {
        messages: [{ role: "user", content: prompt }],
        model: "qwen2.5:1.5b",
        // stream: true,  // para streaming de tokens
      });
      setResponse(result.content);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ p: 2 }}>
      <TextField fullWidth value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <Button onClick={handleAsk} disabled={loading}>
        {loading ? "Pensando..." : "Preguntar"}
      </Button>
      {response && <Typography>{response}</Typography>}
    </Paper>
  );
}
```

### 9.2 Streaming de respuestas IA

```ts
const aki = useAKI();

// Streaming de tokens
const stream = aki.stream("ai.chat", {
  messages: [{ role: "user", content: "Escribe un poema sobre WinX" }],
  model: "qwen2.5:1.5b",
});

for await (const chunk of stream) {
  setResponse(prev => prev + chunk.content);
}
```

### 9.3 MCP tools personalizadas

Tu app puede **exponer sus propias tools MCP** al sistema. Otros agentes (JarWinX Shell, etc.) podrán invocarlas:

```ts
// src/mcp-tools.ts
import { MCPTool } from "@winxos/aki";

export const miAppTools: MCPTool[] = [
  {
    name: "mi-app.get_data",
    description: "Obtiene datos de Mi App para el contexto de JarWinX Shell",
    inputSchema: {
      type: "object",
      properties: {
        filter: { type: "string", description: "Filtro opcional" },
      },
    },
    handler: async ({ filter }) => {
      // Lógica de tu app
      return { data: [...], count: 42 };
    },
  },
];

// En main.tsx, registrar las tools:
import { registerMCPTools } from "@winxos/aki";
registerMCPTools(miAppTools);
```

```toml
# manifest.winx.toml — declarar las tools que expone la app
[provides.mcp_tools]
"mi-app.get_data" = { description = "Obtiene datos de Mi App" }
```

### 9.4 Gestión de modelos (winx-models) — referencia canónica

`winx-models` es el runtime LLM local de WinX. Todo `aki.call("ai.chat", …)` termina servido por él. No hay dependencia de Ollama: WinX **imita** su API para reutilizar clientes existentes.

#### Arquitectura (dos procesos)

```
JarWinX Shell / tu .wxapp
        │  aki.call("ai.chat", { model, messages })
        ▼
winx-models-serve  (shim Python)
        │  API compatible Ollama  →  http://127.0.0.1:11434
        │  (/api/tags, /api/chat  stream y no-stream)
        ▼
winx-llama-server  (servidor estático llama.cpp)
        │  API OpenAI  →  http://127.0.0.1:11435  (loopback)
        ▼
modelos GGUF en /var/lib/winx/models
```

- **`winx-llama-server`**: servidor estático llama.cpp. Se construye con `apps/winx-models/build-server.sh` (cmake estático: `-DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DLLAMA_CURL=OFF -DLLAMA_BUILD_UI=OFF`), produciendo un binario self-contained de ~12 MB.
- **`winx-models-serve`**: shim Python que traduce a una API **compatible con Ollama** en `http://127.0.0.1:11434`. Así el `OllamaClient` existente funciona sin cambios.
- **Servicio** `winx-models.service` (systemd, opt-in): `IPAddressDeny=any` + loopback, `ExecStart=/usr/local/bin/winx-models-serve`.

#### El catálogo (`apps/winx-models/catalog.json`)

Es la **fuente de verdad** de los modelos. Modelos v1.0 (todos Apache-2.0; Llama excluido por no ser OSI):

| Modelo | Tamaño | Rol |
| --- | --- | --- |
| Qwen2.5 0.5B | ~469 MB | light (equipos con poca RAM) |
| Qwen2.5 1.5B | ~1066 MB | large / drafting (default) |
| SmolLM2-360M | — | ultra-light |

Cada entrada del catálogo lleva: `id`, `size_mb`, `min_ram_gb`, `sha256` (pineado), `baked` (horneado en la ISO). `model_dir = /var/lib/winx/models`. Los modelos `baked` se copian a disco al instalar la ISO: no requieren descarga.

#### CLI `winx-models`

```bash
winx-models list            # modelos del catálogo + cuáles existen en disco
winx-models list --json     # mismo listado para el dashboard IA
winx-models pull qwen2.5:1.5b   # descarga + verificación sha256
winx-models path qwen2.5:0.5b   # ruta del GGUF en disco
winx-models default         # elige el mayor modelo cuyo min_ram_gb quepa (lee /proc/meminfo)
```

`default` es **RAM-consciente**: en un equipo de 4 GB elige el 0.5B; en uno de 8 GB+ elige el 1.5B. `model-selection.ts` usa el mismo criterio: `qwen2.5:0.5b` (light) / `qwen2.5:1.5b` (large).

#### Cómo AÑADIR un modelo

Dos vías:

1. **Baked-in (entra en la ISO)** — añade una entrada a `apps/winx-models/catalog.json` con `id`, `size_mb`, `min_ram_gb`, `sha256` (pineado) y `baked = true`. El modelo se hornea en la ISO y queda disponible sin descarga. Debe ser Apache-2.0 u otra licencia OSI (no Llama).
2. **On-demand (post-instalación)** — publica la entrada con `baked = false` y el usuario ejecuta `winx-models pull <id>` (descarga + verificación sha256 contra el catálogo).

En ambos casos, tras registrarlo en el catálogo el modelo aparece en `winx-models list`, en `/api/tags` (cuando está cargado) y como opción `model` en `aki.call("ai.chat", …)`.

#### El bridge `ai.*` (para el dashboard IA)

El runtime de winx-jr expone `ai.*` en `apps/winx-jr/runtime/src/bridge/ai.ts`:

| Método | Devuelve |
| --- | --- |
| `ai.list` | catálogo + `exists` (en disco) + `/api/tags` (cargados en memoria) |
| `ai.pull` | descarga un modelo del catálogo |
| `ai.hardware` | RAM/GPU disponibles para la selección de modelo |

Lo consume el dashboard IA (`apps/winx-ai-dashboard`). Para código de app usa el nivel alto `aki.call("ai.chat" | "ai.list_models" | …)`; `ai.*` del bridge es la capa que alimenta el dashboard de gestión.

---

## 10. Testing

### 10.1 Tests unitarios (Bun test runner)

```bash
# Ejecutar todos los tests
bun test

# Watch mode
bun test --watch

# Tests de un archivo específico
bun test src/components/App.test.tsx
```

```tsx
// src/components/App.test.tsx
import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { AKIMock } from "@winxos/aki/testing";
import App from "./App";

describe("App", () => {
  beforeEach(() => {
    // Mockear el AKI para tests sin WinX real
    AKIMock.setup({
      "fs.read_file": async ({ path }) => "contenido de prueba",
      "notifications.send": async () => undefined,
    });
  });

  it("renderiza sin errores", () => {
    render(<App />);
    expect(screen.getByText("Mi Primera App")).toBeDefined();
  });

  it("guarda correctamente", async () => {
    render(<App />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Nuevo contenido" },
    });
    fireEvent.click(screen.getByText("Guardar"));
    // El AKIMock captura la llamada
    expect(AKIMock.wasCalled("fs.write_file")).toBe(true);
  });
});
```

### 10.2 Tests en QEMU (integración)

```bash
# Lanzar WinX en QEMU e instalar la app para pruebas
make qemu-test ARCH=x86_64 APP=mi-app

# Script de smoke test automático
bun test tests/integration/smoke.test.ts --qemu-target=x86_64
```

### 10.3 Tests de regresión visual

```bash
# Screenshot regression con perceptualdiff
bun run test:visual           # captura + compara contra baseline
bun run test:visual --update  # actualiza el baseline
```

---

## 11. Empaquetado y distribución

### 11.1 Firmar la app

Toda app distribuida por el WinX Store debe estar firmada con `minisign`:

```bash
# Generar par de claves (una vez)
minisign -G -p mi-clave.pub -s mi-clave.key

# Firmar el .wxapp
minisign -S -s mi-clave.key -m dist/mi-app.wxapp
# Genera: dist/mi-app.wxapp.minisig
```

### 11.2 Crear el paquete `.wxpkg`

```bash
# El comando build genera automáticamente el .wxpkg si tienes minisign configurado
bun run package

# O manualmente:
winxos-pkg pack \
  --app dist/mi-app.wxapp \
  --arm64 dist/mi-app-arm64.wxapp \
  --web dist/web/mi-app/ \
  --manifest manifest.winx.toml \
  --sign mi-clave.key \
  --out packages/mi-app-1.0.0.wxpkg
```

### 11.3 Publicar en el WinX Store

```bash
# Autenticación con la cuenta de desarrollador del Store
winxos-pkg store login

# Publicar (requiere cuenta verificada)
winxos-pkg store publish packages/mi-app-1.0.0.wxpkg

# Publicar en canal beta primero (recomendado)
winxos-pkg store publish packages/mi-app-1.0.0.wxpkg --channel beta
```

### 11.4 Instalación local (sin Store)

```bash
# En el equipo WinX destino
winxos-pkg install ./mi-app-1.0.0.wxpkg --local

# O copiar directamente el .wxapp
cp mi-app.wxapp ~/.local/share/winx/apps/
# El explorador JarWinX Files lo detecta automáticamente
```

---

## 12. Propuesta de SDK WinX-AF (Application Framework)

> Esta sección analiza el estado actual del SDK y propone la hoja de ruta para `winx-af`.

### 12.1 Estado actual del SDK (v1.0)

Los paquetes `@winxos/*` están diseñados y parcialmente implementados en `apps/sdk/packages/`:

| Paquete | Estado v1.0 | Notas |
| --- | --- | --- |
| `@winxos/desktop` | ✅ Diseñado, implementación en progreso | Window, Menu, Tray, Dialog, Clipboard, Shell |
| `@winxos/aki` | ✅ Diseñado, implementación en progreso | Cliente MCP con 43 tools (v1.2) |
| `@winxos/registry` | ✅ Diseñado | Abstracción alta sobre aki registry |
| `@winxos/ui` | ✅ Diseñado | Componentes Fluent-inspired sobre MUI v6 |
| `@winxos/speech` | 🟡 Planificado v1.1 | Requiere winx-speech (Tier 3) |
| `@winxos/web-bridge` | 🔵 Propuesta v1.3 | Requiere JarWinX Server |

### 12.2 Módulos propuestos para `winx-af` v1.x

Los siguientes módulos se proponen para completar el framework. Cada uno requiere un ADR aparte antes de implementación:

#### `@winxos/storage` (v1.1 propuesto)

Abstracción unificada de almacenamiento (Registry para config, SQLite para datos, FS para archivos), con soporte dual nativo/web:

```ts
import { Storage } from "@winxos/storage";

// Almacenamiento de config (Registry)
const config = Storage.config("mi-app");
await config.set("theme", "dark");

// Base de datos local (SQLite via bun:sqlite)
const db = Storage.database("mi-app");
await db.query("CREATE TABLE IF NOT EXISTS notas (id INT, texto TEXT)");

// Archivos del usuario (FS)
const files = Storage.userFiles("mi-app");
await files.write("settings.json", JSON.stringify(data));
```

#### `@winxos/ipc` (v1.1 propuesto)

Comunicación entre `.wxapp` instaladas en el mismo equipo, sin pasar por el kernel:

```ts
import { IPC } from "@winxos/ipc";

// App A envía un mensaje a App B (via InterWinX / AKI)
await IPC.send("com.otraempresa.app-b", "update_status", { status: "ok" });

// App B recibe
IPC.on("update_status", (data) => console.log(data));
```

#### `@winxos/update` (v1.1 propuesto)

Gestión de actualizaciones auto-gestionadas para la propia app (sin pasar por el Store si el usuario lo configura):

```ts
import { AppUpdater } from "@winxos/update";

const updater = new AppUpdater({
  source: "store",    // "store" | "custom-url"
  channel: "stable",
});
const update = await updater.checkForUpdates();
if (update.available) {
  await updater.downloadAndInstall();
}
```

#### `@winxos/security` (v1.1 propuesto)

Encriptación de datos sensibles y gestión de secretos:

```ts
import { Keychain } from "@winxos/security";

// Almacenar credenciales cifradas (DPAPI-style vía SRM de WinX-NT)
await Keychain.set("mi-app.api-token", "secreto-123");
const token = await Keychain.get("mi-app.api-token");
```

#### `@winxos/jarwinx-ai` (v1.2 propuesto)

Abstracción de alto nivel sobre `aki.call("ai.*")` con soporte para RAG, embeddings y contexto:

```ts
import { JarWinXAI } from "@winxos/jarwinx-ai";

const ai = new JarWinXAI();

// Chat con contexto de archivos locales (RAG)
const response = await ai.chat("Resume el proyecto", {
  context: { files: ["~/Documents/proyecto.md"] },
  model: "qwen2.5:1.5b",
});

// Embeddings para búsqueda semántica
const embedding = await ai.embed("texto de ejemplo");
```

### 12.3 Estructura de `winx-af` como meta-paquete

```
apps/sdk/packages/
├── @winxos/
│   ├── desktop/        ← window management, menus, tray, dialogs
│   ├── aki/            ← MCP tools client (core)
│   ├── registry/       ← NT registry abstraction
│   ├── ui/             ← WinX Design Language (MUI extensions)
│   ├── speech/         ← STT/TTS local (requiere Tier 3)
│   ├── web-bridge/     ← dual native/web compatibility
│   ├── storage/        ← unified storage (propuesto v1.1)
│   ├── ipc/            ← inter-app communication (propuesto v1.1)
│   ├── update/         ← auto-updater (propuesto v1.1)
│   ├── security/       ← keychain, encryption (propuesto v1.1)
│   └── jarwinx-ai/       ← high-level AI (propuesto v1.2)
└── winx-af/            ← meta-paquete: re-exporta todos los @winxos/*
    └── package.json    ← { "dependencies": { "@winxos/desktop": "*", ... } }
```

El meta-paquete `winx-af` permite una importación más simple:

```ts
// Sin meta-paquete
import { createWindow } from "@winxos/desktop";
import { useAKI } from "@winxos/aki";
import { useWinXTheme } from "@winxos/ui";

// Con meta-paquete winx-af
import { createWindow, useAKI, useWinXTheme } from "winx-af";
```

### 12.4 Proceso de contribución al SDK

El SDK es parte del repositorio WinX. Para añadir una feature al SDK:

1. Proponer en un issue con label `sdk` + `tier2` o `tier3` según corresponda.
2. Abrir ADR en `docs/decisions/ADR-NNNN-sdk-<feature>.md`.
3. Crear la implementación en `apps/sdk/packages/@winxos/<modulo>/`.
4. Añadir tests en `apps/sdk/packages/@winxos/<modulo>/tests/`.
5. Añadir entrada en `docs/10_Catalogo_Servicios.md` (sección SDKs).
6. PR con `feat(tier2/sdk): ...` siguiendo Conventional Commits.

---

## 13. Referencia rápida — Comandos esenciales

```bash
# ─── Instalación y configuración ───────────────────────────────────────────
curl -fsSL https://get.winxos.eu/jr | bash         # Instalar WinX-JR
bun --version                                      # Verificar instalación
cd winx/apps && bun install                        # Instalar deps del workspace

# ─── Crear apps ────────────────────────────────────────────────────────────
bun create winx-app <nombre>                       # App de escritorio genérica
bun create winx-applet <nombre>                    # Applet para WinX Settings
bun create winx-mcp-tool <nombre>                  # Tool MCP personalizada
bun create winx-app <nombre> --from-existing       # Migrar desde React.js existente

# ─── Desarrollo ────────────────────────────────────────────────────────────
bun run dev                                        # Dev server con hot reload
bun run dev --aki-mock                             # Dev sin WinX real (mocks AKI)
bun run lint                                       # Biome linter
bun run typecheck                                  # TypeScript check

# ─── Build ─────────────────────────────────────────────────────────────────
bun run build:native                               # Binario .wxapp (x86_64 + arm64)
bun run build:web                                  # Bundle para JarWinX Server
bun run build                                      # Ambos

# ─── Testing ───────────────────────────────────────────────────────────────
bun test                                           # Unit tests
bun test --watch                                   # Watch mode
bun run test:visual                                # Screenshot regression
make qemu-test ARCH=x86_64 APP=<nombre>            # Integración en QEMU

# ─── Empaquetado ───────────────────────────────────────────────────────────
bun run package                                    # Crear .wxpkg firmado
winxos-pkg store publish <paquete>.wxpkg             # Publicar en Store
winxos-pkg install ./<paquete>.wxpkg --local         # Instalar localmente

# ─── Multi-arq ─────────────────────────────────────────────────────────────
make app APP=<nombre> ARCH=x86_64                  # Build una arch
make app APP=<nombre> ARCH=aarch64                 # Build otra arch
make apps-all                                      # Build todas las apps, ambas archs
```

---

## 14. Preguntas frecuentes

**¿Puedo usar librerías npm que no sean React/MUI?**
Sí, cualquier librería npm compatible con Bun funciona. Evita las que dependan de APIs de navegador exclusivas (`window.history`, `document.cookie`, Service Workers) a menos que estés compilando solo para modo web.

**¿Necesito aprender Rust o C++ para hacer apps WinX?**
No. Las `.wxapp` son 100% TypeScript/React. Rust y C++ son para el kernel (Tier 0) y los daemons del sistema (Tier 1/3).

**¿Mi app puede acceder a internet?**
Sí, pero el firewall WinX bloquea todo por defecto. Tu app debe declarar los endpoints que necesita acceder; el usuario los aprueba al instalar. Usar `aki.call("net.http_get", { url: "..." })` con la URL en whitelist.

**¿Cómo manejo la autenticación de usuarios?**
WinX tiene cuentas locales (sin cloud). Usa el SID del usuario actual vía `aki.call("process.get_current_user")` para identificar al usuario. Para datos multi-usuario, usa paths bajo `~/` que el sistema resuelve por usuario.

**¿Puedo embeber un servidor HTTP dentro de mi app?**
Sí, WinX-JR incluye `Bun.serve()` igual que Bun upstream. Pero necesitas declarar el puerto en el manifiesto para que el firewall lo permita.

**¿Cómo uso bases de datos?**
WinX-JR incluye `bun:sqlite` (SQLite nativo). Para datos estructurados, crea una DB en `~/.local/share/winx/apps/<id>/data.db`. Para configuración sencilla, usa `@winxos/registry`.

**¿El modo JarWinX Server funciona en móviles (Android, iOS)?**
Sí. El JarWinX Web Shell es responsive. Las apps `.wxapp` web compiladas funcionan en cualquier navegador moderno, incluyendo Chrome/Safari en móvil.

**¿Puedo usar WebGL / Canvas en mis apps?**
En modo nativo: sí, WinX-JR expone un canvas vía Wayland. En modo web: sí, el navegador proporciona WebGL/Canvas directamente.

**¿Qué pasa si el usuario no tiene JarWinX Shell instalado y mi app usa `ai.chat`?**
El AKI devuelve un error `AKI_TOOL_UNAVAILABLE`. Tu app debe comprobar la disponibilidad antes de llamar y ofrecer un fallback o un mensaje explicativo al usuario. Usa `aki.isToolAvailable("ai.chat")`.

---

## 15. Recursos adicionales

| Recurso | URL / Ruta |
| --- | --- |
| Documentación del kernel y AKI | [docs/01_Arquitectura_Kernel.md](../../01_Arquitectura_Kernel.md) |
| Runtime WinX-JR (Bun fork) | [docs/03_Desktop_y_Servicios.md §11](../../03_Desktop_y_Servicios.md) |
| JarWinX Server (modo web) | [docs/09_JarWinX_Server.md](../../09_JarWinX_Server.md) |
| Catálogo canónico de componentes | [docs/10_Catalogo_Servicios.md](../../10_Catalogo_Servicios.md) |
| WinX Store y publicación | [docs/07_WinX_StoreAndUpdate.md](../../07_WinX_StoreAndUpdate.md) |
| ADRs (decisiones arquitectónicas) | [docs/decisions/](../../decisions/) |
| Ejemplos de apps | `apps/wxapps/` (en el repositorio) |
| Issues y soporte | GitHub Issues — label `wxapp` |
| Chat de desarrollo | Discord WinX — canal `#developers` |

---

**Última actualización**: 20 de mayo de 2026
**Versión**: 1.0-draft
**Tier afectado**: Tier 3 (WinX-JR runtime) + Tier 2 (apps GUI)
