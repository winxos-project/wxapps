# AGENTS.md — Desarrollo de apps WinX OS JR servibles con JarWinX Server

> Guía completa y autocontenida para agentes IA y desarrolladores que crean
> aplicaciones `.wxapp` con **React 18 + Material UI v6** sobre el runtime
> **WinX OS JR**, con capacidad de ser servidas remotamente vía **JarWinX Server**.
> 
> **No** es necesario consultar documentos externos: toda la información
> necesaria está en este fichero.

---

## Índice

1. [Visión general del ecosistema](#1-visión-general-del-ecosistema)
2. [Stack tecnológico obligatorio](#2-stack-tecnológico-obligatorio)
3. [Estructura de un proyecto `.wxapp`](#3-estructura-de-un-proyecto-wxapp)
4. [Manifest de la app — `wxapp.toml`](#4-manifest-de-la-app--wxapptoml)
5. [APIs `@winx/*` disponibles](#5-apis-winx-disponibles)
6. [Modo dual: nativo + web browser](#6-modo-dual-nativo--web-browser)
7. [SDK `@winx/web-bridge`](#7-sdk-winxweb-bridge)
8. [Integración con JarWinX Server](#8-integración-con-jarwinx-server)
9. [AKI Bridge — herramientas MCP desde el navegador](#9-aki-bridge--herramientas-mcp-desde-el-navegador)
10. [Tema visual — sincronización con el equipo](#10-tema-visual--sincronización-con-el-equipo)
11. [Build, packaging y distribución](#11-build-packaging-y-distribución)
12. [Modelo de seguridad y permisos](#12-modelo-de-seguridad-y-permisos)
13. [Flujo de desarrollo local](#13-flujo-de-desarrollo-local)
14. [Tests obligatorios](#14-tests-obligatorios)
15. [Convenciones de código y estilo](#15-convenciones-de-código-y-estilo)
16. [Anti-patrones a evitar](#16-anti-patrones-a-evitar)
17. [Checklist antes de PR](#17-checklist-antes-de-pr)

---

## 1. Visión general del ecosistema

### 1.1 WinX OS JR

**WinX OS JR** (`WinX OS JR`) es el runtime de aplicaciones JavaScript/TypeScript de
WinX OS, construido como fork de **Bun** (MIT). Ejecuta aplicaciones en formato
`.wxapp` — bundles TypeScript compilados a binario único que corren sobre WinX.

Características clave:

- TypeScript nativo (sin transpilador externo).
- Engine JavaScript: **JavaScriptCore** (LGPL 2.1), enlazado dinámico.
- Hot-reload en modo `dev`.
- Sandbox por app: seccomp + namespaces + cgroups.
- APIs nativas WinX bajo el espacio de nombres `@winx/*`.
- Sin telemetría. Sin red por defecto.
- Multi-arquitectura: x86-64 y aarch64.

### 1.2 JarWinX Server

**JarWinX Server** (`jarwinx-server`) es un servicio Tier 3 **opcional** que expone
las apps `.wxapp` del equipo WinX a cualquier navegador web estándar, sin
instalar nada en el cliente.

Características clave:

- Daemon: `JarWinX-serverd` (Rust + Axum 0.8).
- UI del shell web: **JarWinX Web Shell** (React 18 + MUI v6), servida como
  assets estáticos.
- Autenticación: PAM + JWT Ed25519 (cookie `HttpOnly; Secure; SameSite=Strict`).
- TLS 1.3 obligatorio.
- Puerto por defecto: `18443` (configurable). Bind por defecto: `127.0.0.1`
  (acceso solo desde el propio equipo).
- AKI Bridge WebSocket: permite a las apps web invocar herramientas MCP del
  equipo a través de una whitelist controlada.
- **Default OFF**: el usuario activa el servicio explícitamente.

### 1.3 Relación entre ambos

```
NAVEGADOR REMOTO (cualquier OS)
───────────────────────────────
  JarWinX Web Shell  (React + MUI, servido por JarWinX-serverd)
    ├─ App 1 (iframe)  ←── web build de la .wxapp
    ├─ App 2 (iframe)  ←── web build de la .wxapp
    └─ Launcher / Taskbar

        │ HTTPS / WSS (TLS 1.3)
        ▼

EQUIPO WINX
───────────────────────────────
  JarWinX-serverd (Rust/Axum)
    ├─ Auth (PAM → JWT)
    ├─ Static files: web builds de apps
    ├─ AKI Bridge (WS proxy → whitelist)
    └─ Theme API (CSS tokens del tema activo)

        │ UNIX socket
        ▼

  AKI / MCP Broker (Tier 0, kernel-space)
```

---

## 2. Stack tecnológico obligatorio

| Capa              | Tecnología            | Versión                  | Notas                              |
| ----------------- | --------------------- | ------------------------ | ---------------------------------- |
| Runtime           | WinX OS JR (fork Bun) | ≥1.0.0                   | Binario `WinX OS JR`               |
| Lenguaje          | TypeScript            | ES2022, `strict: true`   | Nativo en WinX OS JR               |
| UI framework      | **React**             | 18.x                     | Obligatorio para apps con interfaz |
| Component library | **Material UI (MUI)** | v6.x                     | Obligatorio para coherencia visual |
| Linter/formatter  | Biome                 | @winx/biome-config     | `biome check --apply` antes de PR  |
| Bundler           | Bun build             | (incluido en WinX OS JR) | `bun build`                        |
| Package manager   | Bun                   | (incluido)               | `bun install`                      |
| Testing           | Bun test              | (incluido)               | `bun test`                         |
| Tipado            | TypeScript strict     | —                        | `tsc --noEmit` en CI               |

### 2.1 Dependencias npm base para una app con UI

```json
{
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "@mui/material": "^6.0.0",
    "@mui/icons-material": "^6.0.0",
    "@emotion/react": "^11.13.0",
    "@emotion/styled": "^11.13.0",
    "@winx/desktop": "workspace:*",
    "@winx/web-bridge": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.5.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@winx/biome-config": "workspace:*"
  }
}
```

### 2.2 `tsconfig.json` obligatorio

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "react-jsx",
    "lib": ["ES2022", "DOM"],
    "noEmit": true,
    "paths": {
      "@winx/*": ["../../sdk/packages/@winx/*/src/index.ts"]
    }
  },
  "include": ["src"]
}
```

---

## 3. Estructura de un proyecto `.wxapp`

### 3.1 Layout de directorio

```
apps/wxapps/<nombre-kebab>/
├── wxapp.toml              # manifest de la app (permisos, metadatos)
├── package.json            # dependencias npm
├── tsconfig.json           # configuración TypeScript
├── biome.json              # extiende @winx/biome-config
├── src/
│   ├── main.tsx            # entry point nativo (WinX OS JR)
│   ├── main.web.tsx        # entry point web (browser target)
│   ├── App.tsx             # componente raíz React
│   ├── components/         # componentes React reutilizables
│   ├── hooks/              # hooks React personalizados
│   ├── theme.ts            # configuración del tema MUI
│   └── types/              # tipos TypeScript adicionales
├── icons/
│   ├── 16.png
│   ├── 32.png
│   ├── 48.png
│   └── 256.png
├── dist/                   # salida web build (gitignored)
└── out/                    # salida native build (gitignored)
```

### 3.2 Entry point nativo (`src/main.tsx`)

El entry point nativo inicializa la ventana WinX y monta el árbol React:

```tsx
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { Window } from "@winx/desktop";
import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const win = await Window.create({
  title: "Mi App",
  width: 900,
  height: 600,
  minWidth: 400,
  minHeight: 300,
  icon: "icons/256.png",
});

const root = createRoot(win.container);
root.render(<App />);
```

### 3.3 Entry point web (`src/main.web.tsx`)

El entry point web se usa cuando la app se sirve a través de JarWinX Server.
El DOM ya está disponible, no se necesita crear ventana:

```tsx
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const container = document.getElementById("root");
if (!container) throw new Error("No root element");
const root = createRoot(container);
root.render(<App />);
```

### 3.4 Componente raíz con tema MUI (`src/App.tsx`)

```tsx
import React from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { useWinXTheme } from "@winx/web-bridge";
import { buildMuiTheme } from "./theme";
import { MainView } from "./components/MainView";

export function App() {
  // useWinXTheme obtiene el tema del equipo en modo web,
  // o el tema local en modo nativo
  const themeTokens = useWinXTheme();
  const muiTheme = buildMuiTheme(themeTokens);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <MainView />
    </ThemeProvider>
  );
}
```

### 3.5 Configuración del tema MUI (`src/theme.ts`)

```ts
import { createTheme, type Theme } from "@mui/material/styles";
import type { WinXThemeTokens } from "@winx/web-bridge";

export function buildMuiTheme(tokens: WinXThemeTokens | null): Theme {
  const primary = tokens?.colorPrimary ?? "#0078D4";
  const secondary = tokens?.colorSecondary ?? "#605E5C";
  const mode = (tokens?.colorScheme ?? "light") as "light" | "dark";

  return createTheme({
    palette: {
      mode,
      primary: { main: primary },
      secondary: { main: secondary },
      background: {
        default: tokens?.colorBackground ?? (mode === "dark" ? "#202020" : "#F3F3F3"),
        paper: tokens?.colorSurface ?? (mode === "dark" ? "#2D2D2D" : "#FFFFFF"),
      },
    },
    typography: {
      fontFamily: tokens?.fontFamily ?? '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
      fontSize: 14,
    },
    shape: {
      borderRadius: 6,
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { textTransform: "none", fontWeight: 600 },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: "none" },
        },
      },
    },
  });
}
```

---

## 4. Manifest de la app — `wxapp.toml`

Cada app **debe** tener un `wxapp.toml` en la raíz del proyecto. Este fichero
declara los metadatos y permisos de la app; es incluido en el `.wxpkg` final y
leído por el runtime `WinX OS JR` antes de lanzar la app.

### 4.1 Schema completo

```toml
[app]
# Identificador único en formato reverse-DNS.
# Regex: ^[a-z][a-z0-9.]{3,127}$ — solo minúsculas, puntos, dígitos.
id           = "org.winx.miapp"

# Nombre visible al usuario (UI, Store, JarWinX Server).
display_name = "Mi App WinX"

# Ruta relativa al icono dentro del paquete.
icon         = "icons/256.png"

# Runtime obligatorio. Único valor válido en v1: "WinX OS JR".
runtime      = "WinX OS JR"

# Versión mínima de WinX OS JR requerida (SemVer range).
runtime_version = ">=1.0.0"

# Versión de la app (SemVer 2.0.0 estricto).
version      = "1.0.0"

# Categoría para el WinX Store / Launcher.
# Valores: "utility" | "productivity" | "media" | "developer" | "system" | "game"
category     = "productivity"

# Descripción corta (≤72 chars, una línea).
summary      = "Descripción breve de la app"

# Descripción larga (markdown plano, ≤16 KiB).
description  = """
Descripción detallada de la app.
Puede tener múltiples líneas.
"""

# URL del código fuente (informativo).
source_url   = "https://github.com/winx-os/mi-app"

[app.permissions]
# Acceso al sistema de ficheros.
# Valores por sección: "read:<ruta>", "write:<ruta>", "read:home", "write:home"
# Rutas especiales: "home" (directorio home del usuario), "tmp"
filesystem   = ["read:home", "write:home/Documents/MiApp"]

# Acceso a red. Lista de dominios/hosts permitidos.
# Vacío = sin acceso a red (por defecto).
# "host:<dominio>" = permitir solo ese dominio.
# "*" = acceso irrestricto (requiere aprobación explícita del usuario).
network      = []

# Herramientas MCP del AKI que la app puede invocar.
# Lista de tool IDs. Vacío = sin acceso al AKI (por defecto).
aki          = ["fs.read", "fs.list"]

# Acceso a notificaciones del sistema.
notifications = true

# Acceso al micrófono (para dictado o reconocimiento de voz).
microphone   = false

# Acceso a la cámara.
camera       = false

# Permite comunicación con otras apps vía InterWinX bus.
interwinx    = false

[app.web]
# Configuración para cuando la app se sirve vía JarWinX Server.

# Si true, la app puede aparecer en la lista de apps expuestas por JarWinX Server.
# El administrador puede habilitarla/deshabilitarla en jarwinx-server.toml.
jarwinx_server_eligible = true

# Entry point del bundle web (relativo a dist/).
web_entry    = "index.html"

# Si true, la app puede funcionar como kiosk (pantalla completa en el browser).
kiosk_mode   = false

# Ancho y alto mínimo recomendado en el iframe del JarWinX Web Shell.
min_width    = 800
min_height   = 500

[app.service]
# Configuración del modo servicio: apps que corren en segundo plano como
# "proceso vivo" del escritorio (p. ej. el agente Intelligence o el avatar
# JarWinX). Si esta sección se omite, la app es una app de ventana normal
# que solo vive mientras el usuario la tiene abierta.

# Si true, la app puede ejecutarse sin ventana visible, como daemon de usuario
# gestionado por el runtime WinX OS JR. El proceso permanece vivo aunque no
# haya UI en primer plano. Default: false.
background    = true

# Cuándo arrancar el servicio automáticamente.
# Valores: "never" | "on_login" | "on_demand"
#   never     → solo arranca si el usuario abre la app explícitamente.
#   on_login  → arranca al iniciar sesión el usuario (requiere consentimiento
#               en la primera instalación; revocable en WinX Settings).
#   on_demand → arranca cuando otra app lo invoca vía InterWinX.
autostart     = "on_login"

# Entry point del servicio (relativo a src/). Distinto del entry point de
# ventana (main.tsx) y del web (main.web.tsx): este NO monta UI, ejecuta el
# bucle de fondo (LiveCore). Default: ninguno (sin modo servicio).
service_entry = "src/service.ts"

# Subconjunto de herramientas `aki` que el servicio puede invocar de forma
# AUTÓNOMA (sin que el usuario tenga la app en foco). DEBE ser un subconjunto
# de [app.permissions] aki. Las herramientas fuera de esta lista solo pueden
# usarse durante una interacción explícita del usuario. Para un servicio
# autónomo seguro, declarar aquí solo tools de nivel de control C0/C1
# (observación y asistencia reversible). Default: [] (sin autonomía).
autonomous_aki = [
  "fs.read",
  "fs.list",
  "process.list",
  "notifications.send",
]

# Nivel de control máximo que el servicio puede alcanzar de forma autónoma
# sin elevación temporal aprobada por el humano (§ niveles de control C0–C3).
# Valores: "C0" | "C1" | "C2" | "C3". Recomendado para LiveCore: "C1".
max_autonomous_control = "C1"

# Canal InterWinX por el que el servicio publica su estado de presencia para
# que el avatar JarWinX (u otra UI) refleje visualmente qué está haciendo.
# Contrato del payload: ver `@winx/web-bridge` → AgentPresenceEvent.
presence_channel = "org.winx.intelligence:state.changed"

# Si true, el servicio puede solicitar atención del humano por voz (TTS) y
# escuchar su respuesta (STT) cuando tiene dudas. Requiere que la app, o el
# avatar asociado, declare `microphone = true` y use `@winx/speech`.
voice_interaction = true
```

### 4.2 Permisos — valores permitidos para `aki`

Las herramientas MCP disponibles en el AKI (v1) que una app puede declarar:

| Tool ID              | Descripción                    | Requiere confirmación usuario |
| -------------------- | ------------------------------ | ----------------------------- |
| `fs.read`       | Leer contenido de un fichero   | Primera vez                   |
| `fs.write`      | Escribir un fichero            | Primera vez                   |
| `fs.list`  | Listar directorio              | Primera vez                   |
| `fs.delete_file`     | Eliminar un fichero            | Siempre                       |
| `fs.move_file`       | Mover/renombrar fichero        | Siempre                       |
| `process.list`       | Listar procesos del usuario    | Primera vez                   |
| `process.kill`       | Terminar un proceso            | Siempre                       |
| `settings.read`      | Leer ajustes del sistema       | Primera vez                   |
| `settings.write`     | Modificar ajustes del sistema  | Siempre                       |
| `pkg.list` | Listar paquetes instalados     | Primera vez                   |
| `pkg.install`        | Instalar un paquete            | Siempre                       |
| `pkg.remove`         | Desinstalar un paquete         | Siempre                       |
| `notifications.send` | Enviar notificación de sistema | No                            |
| `clipboard.read`     | Leer portapapeles              | Primera vez                   |
| `clipboard.write`    | Escribir en portapapeles       | No                            |

> **Nota sobre el catálogo completo**: la tabla anterior lista las herramientas
> implementadas por el mock del SDK (`@winx/aki`) en la fase actual. El
> catálogo AKI v1.0 completo (40 herramientas en 11 áreas: `fs`, `process`,
> `shell`, `net`, `reg`, `svc`, `pkg`, `display`, `audio`, `power`, `speech`)
> vive en `winx/AGENTS.md` y es la fuente canónica para el runtime nativo. Las
> apps pueden declarar cualquier tool del catálogo en `wxapp.toml`; en modo web
> solo funcionarán las que estén además en la whitelist de `jarwinx-server.toml`.

### 4.3 Modo servicio, presencia viva y voz

Las apps con sección `[app.service]` se comportan como **procesos vivos** del
escritorio: no son ventanas que el usuario abre y cierra, sino asistentes que
trabajan en segundo plano y coordinan el sistema mientras el humano hace otras
tareas. El caso de referencia es el agente **Intelligence** (`org.winx.intelligence`)
y su superficie de presencia, el **avatar JarWinX** (`org.winx.jarwinx.avatar`).

**Principios de un servicio vivo:**

1. **Feedback visual permanente.** Siempre que el servicio hace algo, debe
   publicar su estado por `presence_channel`. El avatar JarWinX traduce ese
   estado a una nube de partículas de color, de modo que el humano percibe de un
   vistazo qué está ocurriendo (observando, razonando, trabajando, comunicando,
   corrigiéndose, preguntando o en pausa).

2. **Mínimo privilegio autónomo.** En modo autónomo (sin foco del usuario) el
   servicio se limita a `autonomous_aki` y a `max_autonomous_control` (C0/C1 por
   defecto). Cualquier acción de mayor impacto (C2/C3) requiere elevación
   temporal aprobada explícitamente por el humano.

3. **Comportamiento comunicativo y "consciente".** Cuando el servicio tiene una
   duda, encuentra una decisión ambigua o necesita permiso para elevar su nivel
   de control, **pregunta al humano** — preferentemente por voz (TTS) si
   `voice_interaction = true`, y escucha la respuesta (STT). Mientras espera, el
   avatar entra en estado `asking` para reclamar atención sin bloquear al usuario.

4. **Revocable y pausable.** El usuario puede pausar el servicio (kill-switch)
   en cualquier momento; el avatar refleja el estado `paused`. `autostart` es
   revocable desde WinX Settings.

**Contrato de presencia (`AgentPresenceEvent`)** — payload publicado en
`presence_channel`, definido en `@winx/web-bridge`:

```ts
interface AgentPresenceEvent {
  state: AgentPresenceState;   // idle|perceiving|thinking|working|communicating|correcting|asking|paused
  message?: string;            // texto corto para tooltip/burbuja
  detail?: string;             // contexto adicional opcional
  control?: "C0" | "C1" | "C2" | "C3"; // nivel de control activo
  initiatedBy?: "user" | "autonomous"; // origen de la actividad
  voice?: VoicePrompt;         // presente solo en state === "asking"
  timestamp: number;           // epoch ms
}
```

---

## 5. APIs `@winx/*` disponibles

Todas las APIs son TypeScript-first, están disponibles en modo nativo (`WinX OS JR`)
y en modo web (vía `@winx/web-bridge`, que las adapta al AKI Bridge WebSocket).

### 5.1 `@winx/desktop`

Gestión de ventanas y UI nativa WinX. **Solo disponible en modo nativo**; en
modo web, las llamadas son no-ops silenciosas o devuelven `null`.

```ts
import { Window, Menu, Tray, Dialog } from "@winx/desktop";

// Crear ventana
const win = await Window.create({ title, width, height, icon });

// Menú de aplicación
const menu = Menu.fromTemplate([
  {
    label: "Archivo",
    submenu: [
      { label: "Abrir", accelerator: "CmdOrCtrl+O", click: () => {} },
      { type: "separator" },
      { label: "Salir", role: "quit" },
    ],
  },
]);
win.setMenu(menu);

// Icono en la bandeja del sistema
const tray = new Tray("icons/16.png");
tray.setToolTip("Mi App");

// Diálogos nativos
const result = await Dialog.showOpenDialog({
  filters: [{ name: "Documentos", extensions: ["txt", "md"] }],
  properties: ["openFile"],
});
```

### 5.2 `@winx/fs`

Acceso al sistema de ficheros. Respeta los permisos declarados en `wxapp.toml`.
Lanza `PermissionError` si la app intenta acceder fuera de su sandbox.

```ts
import { readFile, writeFile, listDirectory, watchDirectory } from "@winx/fs";

// Leer fichero (requiere permiso "fs.read" en aki[])
const content = await readFile("~/Documents/nota.txt", "utf-8");

// Escribir fichero (requiere permiso "fs.write" en aki[])
await writeFile("~/Documents/MiApp/datos.json", JSON.stringify(data), "utf-8");

// Listar directorio
const entries = await listDirectory("~/Documents");
// entries: Array<{ name: string, type: "file" | "directory", size: number, mtime: Date }>

// Watcher (requiere permiso "fs.read")
const watcher = watchDirectory("~/Documents", (event) => {
  console.log(event.type, event.path); // "change" | "create" | "delete"
});
watcher.stop(); // para detener
```

### 5.3 `@winx/aki`

Cliente MCP para invocar herramientas del kernel AKI. Las herramientas deben
estar declaradas en `wxapp.toml` bajo `[app.permissions] aki = [...]`.

```ts
import { Aki } from "@winx/aki";

const aki = new Aki();

// Invocar una tool
const result = await aki.invoke("fs.read", {
  path: "/home/usuario/Documents/mi-doc.txt",
});

// Listar tools disponibles para esta app
const tools = await aki.listTools();
// tools: Array<{ id: string, description: string, schema: JSONSchema }>

// Stream de resultados (para tools que emiten eventos)
const stream = aki.stream("fs.watch_directory", { path: "~/Documents" });
for await (const event of stream) {
  console.log(event);
}
```

### 5.4 `@winx/notifications`

Enviar notificaciones del sistema (requiere `notifications = true` en permisos).

```ts
import { sendNotification } from "@winx/notifications";

await sendNotification({
  title: "Proceso completado",
  body: "Tu exportación está lista.",
  icon: "icons/48.png",
  urgency: "normal", // "low" | "normal" | "critical"
  actions: [
    { id: "open", label: "Abrir" },
    { id: "dismiss", label: "Descartar" },
  ],
  onClick: (actionId) => {
    if (actionId === "open") openResultFile();
  },
});
```

### 5.5 `@winx/interwinx`

Bus de comunicación entre apps WinX (requiere `interwinx = true` en permisos).

```ts
import { InterWinX } from "@winx/interwinx";

const bus = new InterWinX("org.winx.miapp");

// Publicar un evento
await bus.publish("document.opened", { path: "/home/user/doc.txt" });

// Suscribirse a eventos de otras apps
bus.subscribe("org.winx.editor:document.saved", (payload) => {
  console.log("Editor guardó:", payload.path);
});

// RPC: invocar una acción en otra app
const response = await bus.call("org.winx.settings", "getTheme");
```

### 5.6 `@winx/speech`

Integración con el motor de voz JarWinX Speech (opcional, si está instalado).

```ts
import { Speech, SpeechRuntime } from "@winx/speech";

// Verificar disponibilidad
if (!(await SpeechRuntime.isAvailable())) {
  console.log("JarWinX Speech no está instalado");
}

const speech = new Speech();

// Síntesis de voz (TTS)
await speech.speak("Hola, soy JarWinX.");

// Reconocimiento de voz (STT) — requiere permiso "microphone = true"
const transcript = await speech.recognize({ language: "es-ES" });

// Stream de reconocimiento
const stream = speech.recognizeStream({ language: "es-ES" });
for await (const partial of stream) {
  console.log(partial.text, partial.isFinal);
}
```

### 5.7 `@winx/pkg`

Gestión de paquetes desde la app (requiere permisos `pkg.*` en aki[]).

```ts
import { Pkg } from "@winx/pkg";

// Listar paquetes instalados
const packages = await Pkg.listInstalled();

// Comprobar si un paquete está instalado
const hasApp = await Pkg.isInstalled("jarwinx-models-llama3-8b-q4");

// Instalar (requiere aki: ["pkg.install"] y confirmación del usuario)
await Pkg.install("jarwinx-models-qwen2.5-7b-q4");
```

### 5.8 `@winx/web-bridge`

Puente entre modo nativo y modo web. Explicado en detalle en la sección 7.

---

## 6. Modo dual: nativo + web browser

Las apps `.wxapp` pueden compilarse para **dos targets** con el mismo código
fuente:

| Target     | Comando                                     | Resultado                 | Cómo se ejecuta               |
| ---------- | ------------------------------------------- | ------------------------- | ----------------------------- |
| **Nativo** | `bun build --compile --target=winx-x86_64`  | `miapp.wxapp` (binario)   | `WinX OS JR run miapp.wxapp`  |
| **Web**    | `bun build --target browser --outdir dist/` | `dist/` (HTML + JS + CSS) | Servido por `JarWinX-serverd` |

El dual target es posible porque:

1. Las APIs `@winx/*` tienen implementación nativa (sobre WinX OS JR) y
   implementación web (sobre el AKI Bridge WebSocket de JarWinX Server).
2. `@winx/web-bridge` detecta el runtime automáticamente y enruta las llamadas
   al backend correcto.
3. React y MUI funcionan idéntico en ambos entornos.

### 6.1 Detectar el runtime en código

```ts
import { runtime } from "@winx/web-bridge";

if (runtime === "native") {
  // Código solo para WinX OS JR nativo
  const { Window } = await import("@winx/desktop");
  await Window.setTitle("Mi App — Nativo");
} else {
  // Código solo para browser (JarWinX Server)
  document.title = "Mi App — Web";
}
```

### 6.2 Scripts de build en `package.json`

```json
{
  "scripts": {
    "dev": "WinX OS JR dev src/main.tsx",
    "build:native": "bun build src/main.tsx --compile --target=winx-x86_64 --outfile out/miapp.wxapp",
    "build:native:arm64": "bun build src/main.tsx --compile --target=winx-aarch64 --outfile out/miapp-aarch64.wxapp",
    "build:web": "bun build src/main.web.tsx --target browser --outdir dist/ --splitting --sourcemap",
    "build:all": "bun run build:native && bun run build:native:arm64 && bun run build:web",
    "type-check": "tsc --noEmit",
    "lint": "biome check src/",
    "lint:fix": "biome check --apply src/",
    "test": "bun test",
    "package": "winx-pkg build ."
  }
}
```

---

## 7. SDK `@winx/web-bridge`

`@winx/web-bridge` es la librería TypeScript que abstrae las diferencias entre
el runtime nativo WinX OS JR y el modo web (browser con JarWinX Server). **Toda app
que quiera funcionar en ambos entornos debe usar este paquete** para acceder
a recursos del sistema.

### 7.1 Instalación

```bash
# Ya disponible en el workspace compartido
bun add @winx/web-bridge
```

### 7.2 API pública de `@winx/web-bridge`

```ts
// Exportaciones principales
export { runtime } from "./runtime"; // "native" | "web"
export { useWinXTheme } from "./theme";
export { createAkiBridge, type AkiBridge } from "./aki-bridge";
export { type WinXThemeTokens } from "./types";
```

### 7.3 `useWinXTheme` — hook React para el tema

```ts
import { useWinXTheme } from "@winx/web-bridge";

function MyComponent() {
  // En modo nativo: lee el tema del compositor WinX localmente.
  // En modo web: realiza GET /api/theme al JarWinX-serverd y se suscribe
  // a actualizaciones vía WebSocket /api/events (evento "theme.changed").
  const theme = useWinXTheme();

  return (
    <div style={{ color: theme?.colorPrimary ?? "#0078D4" }}>
      Hola desde {theme?.colorScheme ?? "light"} mode
    </div>
  );
}
```

Tipo `WinXThemeTokens`:

```ts
interface WinXThemeTokens {
  colorScheme: "light" | "dark";
  colorPrimary: string;       // hex
  colorSecondary: string;     // hex
  colorBackground: string;    // hex
  colorSurface: string;       // hex
  colorOnPrimary: string;     // hex
  colorError: string;         // hex
  fontFamily: string;
  borderRadius: number;       // px
  // Tokens adicionales del tema WinX activo
  [key: string]: string | number;
}
```

### 7.4 `createAkiBridge` — cliente AKI universal

Devuelve un cliente AKI que funciona en ambos modos:

- **Modo nativo**: se conecta al UNIX socket `/run/winx/aki.sock` directamente.
- **Modo web**: se conecta al WebSocket `WSS /api/aki` del servidor JarWinX.

```ts
import { createAkiBridge } from "@winx/web-bridge";

// Crear el bridge (se auto-detecta nativo o web)
const aki = await createAkiBridge();

// La API es idéntica en ambos modos
const files = await aki.invoke("fs.list", { path: "~/Documents" });
```

### 7.5 Patrón recomendado para componentes que usan AKI

```tsx
import React, { useState, useEffect } from "react";
import { createAkiBridge, type AkiBridge } from "@winx/web-bridge";
import { List, ListItem, ListItemText, CircularProgress } from "@mui/material";

export function DocumentList() {
  const [entries, setEntries] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aki: AkiBridge | null = null;

    async function load() {
      try {
        aki = await createAkiBridge();
        const result = await aki.invoke("fs.list", {
          path: "~/Documents",
        });
        setEntries(result.entries.map((e: { name: string }) => e.name));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error desconocido");
      } finally {
        setLoading(false);
      }
    }

    load();
    return () => { aki?.disconnect(); };
  }, []);

  if (loading) return <CircularProgress />;
  if (error) return <p>Error: {error}</p>;

  return (
    <List>
      {entries.map((name) => (
        <ListItem key={name}>
          <ListItemText primary={name} />
        </ListItem>
      ))}
    </List>
  );
}
```

---

## 8. Integración con JarWinX Server

### 8.1 Cómo JarWinX Server sirve la app

1. La app tiene un **web build** (`dist/`) generado con `bun build --target browser`.

2. El administrador de WinX configura la app como expuesta en
   `/etc/winx/jarwinx-server.toml`:
   
   ```toml
   [[apps.exposed]]
   id      = "org.winx.miapp"
   name    = "Mi App"
   enabled = true
   ```

3. `JarWinX-serverd` sirve el `dist/` de la app bajo la ruta `/apps/<id>/*`.

4. El usuario accede desde el navegador a `https://equipo.local:18443`, se
   autentica, y JarWinX Web Shell muestra la app en un iframe apuntando a
   `/apps/org.winx.miapp/`.

### 8.2 Rutas HTTP expuestas por `JarWinX-serverd`

| Método | Ruta                     | Descripción                                            |
| ------ | ------------------------ | ------------------------------------------------------ |
| `POST` | `/api/auth/login`        | Login (usuario + contraseña PAM) → JWT cookie          |
| `POST` | `/api/auth/logout`       | Cerrar sesión                                          |
| `GET`  | `/api/auth/session`      | Verificar sesión activa                                |
| `GET`  | `/api/apps`              | Lista de apps expuestas: `[{id, name, icon, version}]` |
| `GET`  | `/api/apps/:id/manifest` | Manifest de una app (entitlements, descripción)        |
| `GET`  | `/api/theme`             | Tema activo del equipo: tokens CSS + paleta MUI        |
| `GET`  | `/api/sysinfo`           | Info básica: hostname, usuario autenticado, hora       |
| `GET`  | `/apps/:id/*`            | Assets estáticos del web build de la app               |
| `GET`  | `/shell/*`               | Assets estáticos del JarWinX Web Shell                 |
| `WS`   | `/api/events`            | WebSocket: notificaciones del sistema → cliente        |
| `WS`   | `/api/aki`               | WebSocket: AKI Bridge (tools en whitelist)             |

### 8.3 Autenticación desde el SDK

El SDK `@winx/web-bridge` maneja la autenticación automáticamente en modo web.
La app no necesita gestionar tokens JWT manualmente. Si la sesión expira,
`@winx/web-bridge` redirige al login de JarWinX Web Shell.

### 8.4 Configuración completa de `jarwinx-server.toml`

```toml
# /etc/winx/jarwinx-server.toml

[server]
# Bind address. "127.0.0.1" = solo localhost (default seguro).
# "0.0.0.0" = escucha en todas las interfaces (opt-in LAN).
host    = "127.0.0.1"
port    = 18443
tls     = true
# Rutas al certificado y clave TLS (se autogeneran si no existen).
tls_cert = "/etc/winx/jarwinx-server/cert.pem"
tls_key  = "/etc/winx/jarwinx-server/key.pem"

[auth]
# Duración del token JWT en segundos (por defecto: 8 horas = 28800).
jwt_expiry_secs = 28800
# Intentos de login máximos por IP por minuto antes de rate-limit.
rate_limit_attempts = 5

[apps]
# Directorio donde están los web builds de las apps.
web_builds_dir = "/var/lib/winx/jarwinx-server/apps"

# Lista de apps expuestas. Solo las apps listadas aquí son accesibles.
[[apps.exposed]]
id      = "org.winx.miapp"
name    = "Mi App"
enabled = true

[[apps.exposed]]
id      = "org.winx.otraapp"
name    = "Otra App"
enabled = false   # deshabilitada, no aparece en el launcher

[aki]
# Herramientas MCP del AKI que las apps web pueden invocar.
# Lista blanca global. Cada app usa solo las que tiene en su wxapp.toml.
whitelist = [
  "fs.read",
  "fs.list",
  "notifications.send",
  "clipboard.write",
]

# Rutas siempre prohibidas (no override posible):
# /etc/, /proc/, /sys/, /run/winx/, /root/
```

---

## 9. AKI Bridge — herramientas MCP desde el navegador

El AKI Bridge es el canal WebSocket (`WSS /api/aki`) por el que las apps web
invocan herramientas del kernel AKI del equipo WinX.

### 9.1 Flujo de una llamada AKI desde el navegador

```
App en navegador               JarWinX-serverd              AKI (UNIX socket)
────────────────               ─────────────              ─────────────────
WS /api/aki
  {
    "jsonrpc": "2.0",
    "id": "req-001",
    "method": "tool.invoke",
    "params": {
      "tool": "fs.list",
      "args": { "path": "~/Documents" }
    }
  }
               ──────────────────────────────────────────►
                              Validar: ¿tool en whitelist?
                              Validar: ¿path permitido?
                              Invocar AKI UNIX socket
               ◄──────────────────────────────────────────
  {
    "jsonrpc": "2.0",
    "id": "req-001",
    "result": {
      "entries": [
        {"name": "doc.txt", "type": "file", "size": 1024}
      ]
    }
  }
```

### 9.2 Uso directo del WebSocket (sin `@winx/web-bridge`)

Para casos avanzados donde se necesita control total:

```ts
const ws = new WebSocket("wss://localhost:18443/api/aki");

ws.onopen = () => {
  ws.send(JSON.stringify({
    jsonrpc: "2.0",
    id: "1",
    method: "tool.invoke",
    params: {
      tool: "fs.list",
      args: { path: "~/Documents" },
    },
  }));
};

ws.onmessage = (event) => {
  const response = JSON.parse(event.data);
  console.log(response.result);
};
```

### 9.3 Restricciones del AKI Bridge

- Solo las tools en `[aki.whitelist]` del `jarwinx-server.toml` pueden invocarse.
- Las siguientes rutas están **siempre bloqueadas**, sin posibilidad de override:
  - `/etc/`
  - `/proc/`
  - `/sys/`
  - `/run/winx/`
  - `/root/`
- Cada llamada se registra en `/var/log/winx/jarwinx-server-aki.log` con:
  IP del cliente, usuario autenticado, tool invocada, argumentos, timestamp.
- Sin acceso de escritura al FS salvo opt-in explícito en la whitelist.

---

## 10. Tema visual — sincronización con el equipo

### 10.1 Obtener el tema desde la API REST

```ts
// GET /api/theme
interface ThemeResponse {
  colorScheme: "light" | "dark";
  colorPrimary: string;       // "#0078D4"
  colorSecondary: string;     // "#605E5C"
  colorBackground: string;    // "#F3F3F3"
  colorSurface: string;       // "#FFFFFF"
  colorOnPrimary: string;     // "#FFFFFF"
  colorError: string;         // "#D32F2F"
  fontFamily: string;         // '"Segoe UI Variable", system-ui'
  borderRadius: number;       // 6
  [cssToken: string]: string | number;
}
```

### 10.2 Suscribirse a cambios de tema en tiempo real

JarWinX Server emite el evento `theme.changed` por el WebSocket `/api/events`
cuando el usuario cambia el tema en WinX Settings.

```ts
const events = new WebSocket("wss://localhost:18443/api/events");
events.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.type === "theme.changed") {
    // msg.payload contiene el nuevo ThemeResponse
    updateTheme(msg.payload);
  }
};
```

El hook `useWinXTheme()` de `@winx/web-bridge` gestiona todo esto
automáticamente y re-renderiza el árbol React cuando el tema cambia.

### 10.3 Paleta MUI coherente con el sistema WinX

WinX usa un design system inspirado en **Fluent Design** adaptado a Linux.
Para que las apps tengan coherencia visual con el escritorio:

- Usar siempre los tokens del tema (via `useWinXTheme`) en lugar de colores hardcodeados.
- El radio de borde base (`shape.borderRadius`) es **6px** en el tema por defecto.
- Las fuentes: `"Segoe UI Variable"` (WinX incluye esta fuente) con fallback
  `"Segoe UI", system-ui, sans-serif`.
- Usar `disableElevation` en botones (`MuiButton.defaultProps`).
- Usar `elevation: 0` en `Paper` (`MuiPaper.defaultProps`).
- Las transiciones de animación usan `cubic-bezier(0.4, 0, 0.2, 1)` a 200ms.

---

## 11. Build, packaging y distribución

### 11.1 Compilar la web build e instalarla en JarWinX Server

```bash
# 1. Instalar dependencias
bun install

# 2. Compilar web build
bun run build:web
# Salida: dist/ (index.html, main.js, assets/)

# 3. Copiar al directorio de JarWinX Server (requiere permisos de admin)
sudo cp -r dist/ /var/lib/winx/jarwinx-server/apps/org.winx.miapp/

# 4. Verificar que la app está en la configuración
# Editar /etc/winx/jarwinx-server.toml para añadir la entrada [[apps.exposed]]

# 5. Recargar configuración (sin reiniciar el servidor)
jarwinx-server reload
# o: systemctl reload JarWinX-serverd
```

### 11.2 Crear el paquete `.wxpkg` completo

El paquete `.wxpkg` incluye tanto el binario nativo como la web build:

```bash
# Compilar todo (nativo x86_64, nativo aarch64, web)
bun run build:all

# Empaquetar (requiere winx-devkit-apps instalado)
winx-pkg build .
# Salida: miapp-1.0.0-x86_64.wxpkg y miapp-1.0.0-aarch64.wxpkg

# Verificar el paquete (estructura + SBOM)
winx-pkg verify miapp-1.0.0-x86_64.wxpkg

# Firmar (requiere release.key — solo maintainers oficiales)
winx-pkg sign miapp-1.0.0-x86_64.wxpkg -k release.key
```

### 11.3 Estructura del `.wxpkg` para apps

```
manifest.toml          # metadatos del paquete (nombre, versión, deps)
wxapp.toml             # manifest específico de la app (permisos)
content.tar.zst        # archivos instalables
  └─ ./var/lib/winx/apps/org.winx.miapp/
       ├─ bundle.js        # binario nativo compilado
       ├─ web/             # web build completo (dist/)
       │   ├─ index.html
       │   ├─ main.js
       │   └─ assets/
       ├─ icons/
       │   ├─ 16.png
       │   ├─ 32.png
       │   ├─ 48.png
       │   └─ 256.png
       └─ manifest.json    # manifest de la app para el runtime
signature.minisig      # firma Ed25519 (obligatoria en repos oficiales)
sbom.spdx.json         # SBOM (Software Bill of Materials, SPDX 2.3)
```

### 11.4 `manifest.toml` del paquete `.wxpkg`

```toml
name         = "miapp"
version      = "1.0.0"
revision     = 1
architecture = "x86_64"   # o "aarch64" o "noarch" (solo JS/TS puro)
type         = "app"       # importante: indica que es una .wxapp
license      = "MIT"
summary      = "Mi App WinX"
description  = "Descripción completa de la app."
maintainer   = "Tu Nombre <tu@email.com>"

[depends]
"WinX OS JR" = ">=1.0.0"

[build]
source_date_epoch = 1748304000  # fijar para reproducibilidad
toolchain         = "winx-devkit-apps-0.1.0"
target            = "x86_64-winx-linux-gnu"

[winx]
tier   = 4
origin = "community"
```

---

## 12. Modelo de seguridad y permisos

### 12.1 Sandbox en modo nativo (WinX OS JR)

Cuando el usuario lanza la app con `WinX OS JR run miapp.wxapp`, el runtime aplica:

- **seccomp filter**: solo syscalls necesarias (lista blanca derivada de los
  permisos del `wxapp.toml`).
- **User namespace**: la app corre como usuario sin privilegios.
- **cgroups v2**: límites de CPU y RAM configurables por sistema.
- **Network namespace**: sin red por defecto; solo se permite si
  `[app.permissions] network` declara hosts explícitos.

### 12.2 Sandbox en modo web (JarWinX Server)

Cuando la app se ejecuta en el navegador vía JarWinX Server:

- El código JS se ejecuta en el **sandbox del navegador** (proceso renderer aislado).
- Solo accede al AKI a través del bridge WebSocket de `JarWinX-serverd`, con las
  restricciones de whitelist descritas en §9.3.
- `JarWinX-serverd` sirve las apps dentro de iframes con headers:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; connect-src wss://localhost:18443`
  - `X-Frame-Options: SAMEORIGIN`
  - `X-Content-Type-Options: nosniff`

### 12.3 Principio de mínimo privilegio

- Declarar **solo** los permisos `aki` que la app realmente usa.
- No solicitar permisos de red si la app puede funcionar sin ellos.
- No solicitar `write:home` si solo se necesita `read:home`.
- El usuario verá la lista de permisos en el `winx-installer` y en el Store
  antes de instalar. Menos permisos = más confianza del usuario.

### 12.4 Sin telemetría

Las apps `.wxapp` **no pueden** enviar datos a servidores externos excepto si:

1. El dominio está declarado en `[app.permissions] network`.
2. El usuario ha aprobado explícitamente el permiso de red.
3. La funcionalidad de red es el propósito declarado de la app.

Prohibido en todas las apps WinX:

- Beacons de analytics (Google Analytics, Mixpanel, etc.).
- Crash reporting a servidores externos.
- Envío de identificadores de hardware, MAC, HWID.
- Dependencias que requieran cuenta cloud para funcionar.

---

## 13. Flujo de desarrollo local

### 13.1 Modo nativo con hot-reload

```bash
# Desde el directorio de la app
WinX OS JR dev src/main.tsx
# Abre una ventana WinX con hot-reload activo.
# Los cambios en src/ se reflejan automáticamente.
```

### 13.2 Modo web con hot-reload (sin JarWinX Server)

Para desarrollar el modo web localmente sin necesitar JarWinX Server instalado,
usar el servidor de desarrollo de Bun:

```bash
bun run build:web --watch
# En otra terminal:
bun --hot src/main.web.tsx
```

O usando un servidor estático simple para la web build:

```bash
bun build src/main.web.tsx --target browser --outdir dist/ --watch &
cd dist && bun --serve .
# Acceder en http://localhost:3000
```

> **Nota**: en modo desarrollo local sin JarWinX Server, las llamadas al AKI
> Bridge devuelven datos mockeados. `@winx/web-bridge` detecta la ausencia del
> servidor y activa el modo mock automáticamente si la variable de entorno
> `WINX_DEV_MOCK=1` está activa.

```bash
WINX_DEV_MOCK=1 bun run build:web --watch
```

### 13.3 Mock de APIs en desarrollo

Crear `src/__mocks__/@winx/aki.ts` para simular respuestas del AKI en tests:

```ts
export const aki = {
  invoke: async (tool: string, args: Record<string, unknown>) => {
    if (tool === "fs.list") {
      return {
        entries: [
          { name: "documento.txt", type: "file", size: 1024 },
          { name: "Carpeta", type: "directory", size: 0 },
        ],
      };
    }
    throw new Error(`Mock: tool '${tool}' not implemented`);
  },
};
```

### 13.4 Variables de entorno útiles

| Variable             | Valores                             | Efecto                                        |
| -------------------- | ----------------------------------- | --------------------------------------------- |
| `WINX_DEV_MOCK=1`    | `0` / `1`                           | Activa mocks de AKI y tema en modo web dev    |
| `WINX_LOG_LEVEL`     | `debug` / `info` / `warn` / `error` | Nivel de log del runtime                      |
| `WINX_DEV_PORT`      | número                              | Puerto del servidor dev web (default: 3000)   |
| `JARWINX_SERVER_URL` | URL                                 | URL del JarWinX Server a conectar en modo web |

---

## 14. Tests obligatorios

### 14.1 Tests unitarios con Bun test

```ts
// src/__tests__/App.test.tsx
import { expect, test, describe } from "bun:test";
import { render, screen } from "@testing-library/react";
import { App } from "../App";

describe("App", () => {
  test("renderiza sin errores", () => {
    render(<App />);
    expect(screen.getByRole("main")).toBeDefined();
  });
});
```

Ejecutar:

```bash
bun test
# Con coverage:
bun test --coverage
```

### 14.2 Tests de integración

| Test                   | Qué verifica                                          | Cómo ejecutar                                       |
| ---------------------- | ----------------------------------------------------- | --------------------------------------------------- |
| **smoke-native**       | La app arranca en WinX OS JR y muestra UI             | `WinX OS JR run out/miapp.wxapp --headless --smoke` |
| **smoke-web**          | La web build se sirve y carga sin errores JS          | `bun run build:web && bun run test:web`             |
| **aki-permissions**    | Llamada a tool no declarada en manifest → rechazada   | Test automatizado en CI                             |
| **sandbox-network**    | App sin permiso de red → conexión denegada            | Test automatizado en CI                             |
| **reproducible-build** | Dos builds del mismo código → hash idéntico           | CI ejecuta dos veces y compara                      |
| **multi-arch**         | Build para `winx-x86_64` y `winx-aarch64` sin errores | CI con QEMU                                         |

### 14.3 Tests de accesibilidad (obligatorios para apps con UI)

```ts
import { render } from "@testing-library/react";
import { axe, toHaveNoViolations } from "jest-axe";
import { App } from "../App";

expect.extend(toHaveNoViolations);

test("no tiene violaciones de accesibilidad WCAG 2.1 AA", async () => {
  const { container } = render(<App />);
  const results = await axe(container);
  expect(results).toHaveNoViolations();
});
```

---

## 15. Convenciones de código y estilo

### 15.1 TypeScript

- `strict: true` obligatorio. Sin `any` explícito; usar `unknown` y hacer
  type narrowing.
- Sin `// @ts-ignore` ni `// @ts-expect-error` sin comentario justificativo.
- Todas las funciones públicas y componentes con tipos explícitos.
- Imports ordenados: 1) React, 2) librerías externas, 3) `@winx/*`, 4) relativos.

### 15.2 React

- Componentes funcionales exclusivamente (sin componentes de clase).
- Props tipadas con interfaces explícitas (no `React.FC<any>`).
- Efectos secundarios solo en `useEffect`; cleanup siempre que aplique.
- Estado derivado nunca en `useEffect`: usar `useMemo` o calcular en render.
- Sin `console.log` en producción (el linter lo detecta).

### 15.3 MUI

- No usar `sx` prop con objetos literales profundos; crear `sx` fueran del JSX
  o usar `styled()` para reutilización.
- No sobreescribir estilos MUI con `!important`.
- Iconos solo de `@mui/icons-material` o del catálogo de iconos WinX
  (`icons/solid/` del repositorio).
- Usar los componentes semánticamente correctos: `Button` para acciones,
  `IconButton` para acciones de icono, `Typography` para texto.

### 15.4 Nombres y archivos

| Concepto             | Convención                  | Ejemplo                  |
| -------------------- | --------------------------- | ------------------------ |
| Componentes React    | PascalCase                  | `DocumentList.tsx`       |
| Hooks                | camelCase con prefijo `use` | `useDocumentList.ts`     |
| Utilidades / helpers | camelCase                   | `formatFileSize.ts`      |
| Constantes           | SCREAMING_SNAKE_CASE        | `MAX_FILE_SIZE = 100`    |
| Tipos / Interfaces   | PascalCase                  | `type FileEntry = {...}` |
| Carpetas             | kebab-case                  | `components/file-list/`  |

### 15.5 Commits

Formato **Conventional Commits** con prefijo de tier:

```
feat(tier4/miapp): añadir filtro de búsqueda en DocumentList
fix(tier4/miapp): corregir crash al listar directorio vacío
test(tier4/miapp): añadir tests de accesibilidad para MainView

Refs: #<issue>
Tested-on: x86_64, aarch64
```

---

## 16. Anti-patrones a evitar

| Anti-patrón                                                  | Por qué está prohibido                         | Solución                                                       |
| ------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------- |
| Hardcodear colores (`#0078D4` en JSX)                        | Rompe la coherencia con el tema del usuario    | Usar `useWinXTheme()` o tokens del tema MUI                    |
| Llamadas directas a `fetch()` a dominios externos            | Viola el modelo de privacidad                  | Declarar el dominio en `network` del manifest y usar AKI tools |
| Usar `localStorage` para datos sensibles                     | No cifrado, accesible desde browser            | Usar AKI `fs.write` con ruta en `~/Documents/<app>/`      |
| `import * as` de módulos grandes                             | Aumenta el bundle size innecesariamente        | Imports nombrados específicos                                  |
| `useEffect` para estado derivado                             | Renderizados extra innecesarios                | `useMemo` o cálculo directo en render                          |
| Crear ventanas con `@winx/desktop` en el entry point web   | El API de Desktop no existe en navegador       | Proteger con `if (runtime === "native")`                       |
| Permisos AKI sobredimensionados                              | Reduce la confianza del usuario y la seguridad | Declarar solo los tools que se usan                            |
| `any` en TypeScript                                          | Elimina las garantías del tipo system          | `unknown` + type guards                                        |
| Componentes de clase React                                   | Patrón obsoleto; no compatible con hooks       | Componentes funcionales                                        |
| `elevation > 0` en `Paper` por defecto                       | Incohente con el design system WinX            | `elevation={0}` o `variant="outlined"`                         |
| Bundlear dependencias grandes innecesarias (Moment.js, etc.) | Bundle enorme, mal rendimiento                 | `date-fns`, `Intl`, o librerías ligeras                        |
| Telemetría de cualquier tipo                                 | Prohibido en WinX                              | Eliminar completamente                                         |

---

## 17. Checklist antes de PR

Antes de abrir un Pull Request con una nueva app o modificación, verificar:

### Build y calidad

- [ ] `bun run type-check` sin errores TypeScript.
- [ ] `bun run lint` sin advertencias (Biome).
- [ ] `bun run build:native` compila sin errores para `winx-x86_64`.
- [ ] `bun run build:native:arm64` compila sin errores para `winx-aarch64`.
- [ ] `bun run build:web` compila sin errores (target browser).
- [ ] `bun test` pasa al 100%.
- [ ] Tests de accesibilidad axe sin violaciones WCAG 2.1 AA.

### Seguridad y privacidad

- [ ] `wxapp.toml` declara solo los permisos estrictamente necesarios.
- [ ] Sin dominios externos en `network` que no sean necesarios para la funcionalidad core.
- [ ] Sin telemetría, analytics, o llamadas a servicios externos no declarados.
- [ ] Sin `console.log` con datos de usuario.
- [ ] Sin hardcodeo de rutas absolutas del sistema (`/home/usuario`, etc.).

### Multi-arquitectura

- [ ] La app arranca en x86_64 (smoke test nativo).
- [ ] La app arranca en aarch64 (smoke test en QEMU o hardware).
- [ ] El web build funciona en Firefox y Chrome/Chromium modernos.

### JarWinX Server

- [ ] La web build se sirve correctamente desde `/apps/<id>/`.
- [ ] Las llamadas al AKI Bridge usan solo tools de la whitelist del servidor.
- [ ] El tema se carga correctamente desde `/api/theme`.
- [ ] Sin errores en la consola del navegador al cargar la app.

### Packaging

- [ ] `wxapp.toml` con `id` en formato reverse-DNS correcto.
- [ ] Iconos presentes: 16, 32, 48, 256 px en formato PNG.
- [ ] `manifest.toml` del paquete con `type = "app"` y `depends` correctos.
- [ ] `winx-pkg verify miapp-*.wxpkg` sin errores.
- [ ] SBOM generado (`sbom.spdx.json`).
- [ ] `source_date_epoch` fijado para build reproducible.

### Documentación

- [ ] `README.md` en el directorio de la app con descripción, screenshots y uso básico.
- [ ] SPDX license header en todos los ficheros TypeScript:
  
  ```ts
  // SPDX-License-Identifier: MIT
  // Copyright (c) 2026 WinX Project Contributors
  ```

---

**Última actualización**: 27 de mayo de 2026
**Versión**: 1.0
