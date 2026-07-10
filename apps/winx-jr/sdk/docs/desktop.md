<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# `@winx/desktop` — guía de API

SDK puente para apps **Tier 2** (React 18 + MUI v6 sobre `winx-jr` + WPE
WebKit). Expone el compositor, el subsistema NT y los servicios Tier 1 como
módulos TypeScript ergonómicos.

Ver [ADR-0032](../../../../docs/decisions/ADR-0032-tier2-ui-toolkit-react-mui.md)
y el [README del paquete](../packages/desktop/README.md).

## Instalación

El paquete forma parte del workspace `apps/winx-jr/sdk`. En una app `.wxapp`:

```jsonc
// package.json
{ "dependencies": { "@winx/desktop": "workspace:*" } }
```

```ts
import { window, layerShell, tray, fs, notifications } from "@winx/desktop";
```

## Transporte y permisos

El runtime `winx-jr` inyecta `globalThis.__winxBridge` (JSON-RPC). El helper
interno `call(method, params)` (`src/_bridge.ts`) lo envuelve. En navegador
puro (tests/Storybook) se usa un backend mock.

Cada método se valida contra `[permissions]` del `manifest.toml` de la app.
Una llamada no autorizada lanza `PermissionDeniedError`; un fallo del puente
lanza `BridgeError`. Ambos se exportan desde el índice del paquete.

```ts
import { PermissionDeniedError } from "@winx/desktop";

try {
  await fs.write("/etc/hosts", data);
} catch (e) {
  if (e instanceof PermissionDeniedError) {
    // la app no declaró el permiso correspondiente en manifest.toml
  }
}
```

## Módulos

| Módulo | Import | Resumen |
| ------ | ------ | ------- |
| Ventanas | `window` | xdg-shell: crear/cerrar/foco |
| Layer-shell | `layerShell` | superficies de panel/launcher/applets |
| Tray | `tray` | StatusNotifierItem (org.kde.SNI) |
| Portapapeles | `clipboard` | wl_data_device / portal |
| Notificaciones | `notifications` | org.freedesktop.Notifications |
| Atajos | `shortcuts` | atajos globales |
| Sistema de archivos | `fs` | POSIX + mapper NT virtual |
| Paquetes | `pkg` | consultar/instalar `.wxpkg` |
| Registro NT | `ntreg` | lectura HKLM/HKCU |
| AKI | `aki` | broker MCP (tools/resources/prompts) |
| Spawn | `spawn` | lanzar procesos |
| Toplevels ajenos | `foreignToplevel` | `wlr-foreign-toplevel-management` |
| Procesos | `proc` | enumeración de procesos (TaskMgr) |
| Rendimiento | `perf` | métricas CPU/RAM/disco/red |
| Audio | `audio` | PipeWire sinks/sources/volumen |
| Red | `net` | estado de red / Wi-Fi |

### `fs` — sistema de archivos (POSIX + NT)

```ts
interface FsEntry { name: string; path: string; isDir: boolean; size: number; mtime: number; }

list(path: string): Promise<FsEntry[]>;
read(path: string): Promise<Uint8Array>;
write(path: string, data: Uint8Array): Promise<void>;
remove(path: string): Promise<void>;
mkdir(path: string, recursive?: boolean): Promise<void>;
rename(from: string, to: string): Promise<void>;
trash(path: string): Promise<void>;          // XDG Trash
ntToPosix(nt: string): Promise<string>;      // "WinX:\\Program Files" -> "/opt/..."
posixToNt(posix: string): Promise<string>;
```

El mapeo NT↔POSIX se delega en `libwinxnt` (Tier 1). Ver
[docs/12_FileSystem.md](../../../../docs/12_FileSystem.md).

### `layerShell` — superficies de shell

Base para `winx-panel`, `winx-launcher` y applets.

```ts
type Layer = "background" | "bottom" | "top" | "overlay";
type Anchor = "top" | "bottom" | "left" | "right";

interface LayerSurfaceOptions {
  layer: Layer;
  anchors: Anchor[];
  exclusiveZone?: number;
  marginTop?: number; marginBottom?: number; marginLeft?: number; marginRight?: number;
  keyboardInteractivity?: "none" | "exclusive" | "on-demand";
}

create(opts: LayerSurfaceOptions): Promise<LayerHandle>;
destroy(handle: LayerHandle): Promise<void>;
```

Ejemplo (panel anclado arriba, 40 px de zona exclusiva):

```ts
const panel = await layerShell.create({
  layer: "top",
  anchors: ["top", "left", "right"],
  exclusiveZone: 40,
  keyboardInteractivity: "on-demand",
});
```

### `tray` — StatusNotifierItem

```ts
type TrayStatus = "Active" | "Passive" | "NeedsAttention";
interface TrayItem { id: string; title: string; icon: string; status?: TrayStatus; tooltip?: string; }

register(item: TrayItem): Promise<TrayHandle>;
update(handle: TrayHandle, item: Partial<TrayItem>): Promise<void>;
unregister(handle: TrayHandle): Promise<void>;
list(): Promise<TrayItem[]>;
activate(id: string): Promise<void>;
```

### `window`, `notifications`, `shortcuts`, `pkg`, `ntreg`, `aki`

Ver las firmas en
[`packages/desktop/src/`](../packages/desktop/src/). Todos los módulos siguen
el mismo patrón asíncrono basado en `call()` y validación de permisos.

## Build y tests

```bash
bun install
bun run typecheck
bun run lint
bun run test     # tests/bridge.test.ts (mock backend)
bun run build
```

## Privacidad

Ningún método de `@winx/desktop` realiza egress de red por sí mismo. `net` y
`pkg` consultan servicios locales/Tier 1; cualquier descarga pasa por
`winxos-pkg`, que respeta la whitelist del Privacy Firewall (deny-all egress).
