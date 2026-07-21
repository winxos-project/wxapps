# ADR-0090: Barra de menús global (topbar) y menú de ventana (icono de título)

- **Estado**: aceptado
- **Tier afectado**: 2 (apps `.wxapp` + SDK `@winxos/ui`) y 3 (Desktop: `winx-panel`,
  `winxos-compositor`, `winx-jr`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-26
- **Documentos relacionados**: [ADR-0061](ADR-0061-desktop-shell-panel-compositor.md)
  (panel + compositor + foreign-toplevel), spec
  [WinXOS-UX-Mejoras-Menus-Iconos-Ventanas.md](../WinXOS-UX-Mejoras-Menus-Iconos-Ventanas.md)
  (PARTE 1 ventanas, PARTE 2 menús), [WinXOS-ventanas-resize-TODO.md](../WinXOS-ventanas-resize-TODO.md)

---

## Contexto

WinX OS adopta el modelo de **barra de menús global estilo macOS**: el **topbar** del
escritorio muestra el menú de la **app enfocada**, no cada ventana su propia barra.
Esto ya está parcialmente montado:

- [apps/winx-panel/src/components/AppMenuBar.tsx](../../apps/winx-panel/src/components/AppMenuBar.tsx)
  renderiza, en el topbar, el nombre de la app activa (negrita) + sus menús, vía
  `useActiveApp()` (que sale de `foreignToplevel` del compositor). Su comentario fija la
  política: *"menús del topbar por APP ACTIVA (estilo macOS)… no inventamos Archivo/Editar
  que la app no tiene"*.
- Hoy el AppMenuBar solo conoce **nombre + id** de la ventana enfocada; construye menús
  **estáticos** (Acerca de / Cerrar) porque **la app no expone sus menús reales**.

Dos cosas distintas se estaban mezclando (este ADR las separa):

1. **Menú de aplicación** (Ver / Edición / Ver / Herramientas / Ayuda…): es **de la app** y
   debe vivir en el **topbar global**. La app NO debe dibujar su barra de menús dentro de la
   ventana. *(El primer intento de migración de `winx-calc` dibujó `WinxMenuBar` dentro de la
   ventana — incorrecto; este ADR lo corrige.)*
2. **Menú de ventana** (operaciones de la VENTANA: Restaurar / Mover / Tamaño / Minimizar /
   Maximizar / Cerrar / mosaico): es **del gestor de ventanas**, no de la app, y se abre desde
   el **icono a la izquierda de la barra de título** de cada ventana (menú de sistema clásico
   de Windows al pulsar el icono superior-izquierdo).

**Problema técnico central:** el panel (topbar) y cada app corren en **procesos separados**
(cada uno su `cog` + su `winx-jr`); solo comparten el **compositor**. Para que el topbar
muestre los menús reales de la app enfocada y los clics ejecuten acciones **en la app**, hace
falta un canal **entre procesos** app ↔ panel que hoy no existe.

## Decisión

### 1. Dos superficies de menú, separadas y con dueños distintos

| Superficie | Dueño | Ubicación | Contenido |
|---|---|---|---|
| **Barra de menús de aplicación** | la app | **topbar** (AppMenuBar) | Archivo/Edición/Ver/…/Ayuda *de la app enfocada* |
| **Menú de ventana (sistema)** | el WM (compositor) | **icono izquierdo de la barra de título** de la ventana | Restaurar, Mover, Tamaño, Minimizar, Maximizar, Mosaico ▶, Cerrar |

La app **no** dibuja barra de menús propia. El **chrome de ventana** inyectado por
`winx-jr`/`winx-runtime` (título + − □ ✕) gana un **icono de app a la izquierda** que abre el
menú de ventana.

### 2. Modelo de menú serializable (sin funciones)

El menú de app se describe como datos serializables (JSON), porque cruza procesos. Nada de
callbacks en el modelo: cada ítem tiene un **`id`** estable; la app mantiene el mapa
`id → handler`.

```ts
interface WinxMenuModelItem {
  id?: string;            // requerido si tiene acción
  label?: string;
  shortcut?: string;      // "Ctrl+2" — ver §4 (invocación por atajo)
  enabled?: boolean;      // default true
  checked?: boolean;      // ítems conmutables (p. ej. Ver→Científica)
  divider?: boolean;
  submenu?: WinxMenuModelItem[];
}
interface WinxMenuModel { menus: { label: string; items: WinxMenuModelItem[] }[]; }
```

`@winxos/ui` ya tiene el componente visual (`WinxMenuBar`) y el helper `winxHelpMenu`; se
**reutiliza su forma** pero su salida pasa a ser este **modelo de datos publicado**, no JSX
dentro de la ventana (ver §6).

### 3. Transporte app ↔ panel: el compositor como hub

El **compositor** es la autoridad de foco e identidad de ventana (`app_id`, `view->id`) y el
panel ya le habla (`toplevel.list`). Es el hub natural. Se amplía su IPC JSON-RPC
(`WINX_COMPOSITOR_SOCK`, [compositor_ipc.c](../../apps/winxos-compositor/src/ipc/compositor_ipc.c)):

1. **Publicar** (app → compositor): `window.setMenu { appId, menu }`. El compositor guarda el
   JSON del menú en la `winx_view` correspondiente (`char *menu_json`). La app lo (re)publica
   al arrancar y cuando su menú cambia (p. ej. al marcar Científica).
2. **Leer** (panel ← compositor): el menú de la ventana enfocada se añade a `toplevel.list`
   (campo `menu`) — el AppMenuBar ya consume esa lista vía `useActiveApp`. Cero round-trips
   extra.
3. **Invocar** (panel → app): `window.menuInvoke { id, itemId }` (id = `view->id`). Cómo llega
   a la app: ver §4.

### 4. Invocación: atajo sintético primero, canal de comando como reserva

Para **no** construir un bus de comandos bidireccional completo en v1, la vía **primaria** de
invocación reutiliza lo que la app YA hace: **sus atajos de teclado**.

- Si el ítem tiene `shortcut`, `window.menuInvoke` hace que el compositor **inyecte ese atajo
  como teclado** a la ventana enfocada (`wlr_seat_keyboard_notify_key` con los modificadores).
  La app maneja el atajo como siempre (la calc ya escucha Ctrl+2, Ctrl+H, etc.). **No hace
  falta canal de vuelta** para estos ítems. Recomendación de diseño: **todo ítem accionable
  del menú de app lleva atajo** (buena práctica UX y, aquí, el mecanismo de invocación).
- **Reserva** para ítems sin atajo natural: cola de comandos por app reutilizando el patrón
  existente `wm.post`/`wm.recv` (cola por cliente IPC). La app, al conectar su `winx-jr`,
  hace un *handshake* `window.attach { appId }` para asociar su conexión IPC; el compositor
  encola el `{itemId}` para esa conexión y `winx-jr` lo entrega a la app por un evento de
  bridge (`menu.invoke`). (Alternativa equivalente: long-poll `window.nextMenuCommand`.)

> Decisión: implementar **primero** la vía por atajo (cubre el caso real de la calc y la
> mayoría de apps); el canal de reserva queda especificado pero diferido hasta que una app lo
> necesite.

### 5. Menú de ventana (icono de la barra de título)

El menú de sistema de la ventana vive en el **chrome inyectado** (no en el topbar, no en la
app). Al pulsar el **icono de app** a la izquierda del título se abre un menú con:

| Ítem | Acción → bridge | Compositor |
|---|---|---|
| Restaurar | `window.tile {mode:"restore"}` | `winx_layout_app_view` (tamaño preferido) |
| Mover | inicia modo mover por teclado/ratón | grab MOVE (ya implementado) |
| Tamaño | inicia modo resize | grab RESIZE (ya implementado) |
| Minimizar | `window.minimize` | ocultar scene_tree (pendiente) |
| Maximizar | `window.tile {mode:"max"}` | tamaño = área de escritorio |
| Mosaico ▶ | `window.tile {mode:"left"/"right"/"center"}` | mitad izq/dcha/centrar |
| Cerrar | `window.close` | `wlr_xdg_toplevel_send_close` |

`window.tile` es IPC nuevo en el compositor; reutiliza `winx_resize_app_view` + una nueva
`winx_place_app_view` (posición). El **drag-resize 8-direcciones + Super+mover ya están
implementados** en el compositor (grab state en `server.h`, hit-test de bordes, cursores,
mínimos por app; compila); el menú de ventana es la vía por **menú** a esas mismas operaciones.

### 6. `@winxos/ui`: de barra in-window a menú publicado

- `WinxMenuBar` deja de ser el patrón para apps; se mantiene para casos sueltos/standalone
  (p. ej. `winx-ui-gallery`) pero **las apps `.wxapp` no lo montan dentro de la ventana**.
- Nueva API de publicación: `useWinxAppMenu(model: WinxMenuModel)` — publica el modelo al
  topbar vía `__winxBridge.call("window.setMenu", …)` al montar y cuando cambia, y registra el
  mapa `id → handler` para la invocación de reserva. El helper `winxHelpMenu` pasa a devolver
  **modelo** (datos), no JSX.

### 7. Apps no nativas: menú de fallback en el topbar

No todas las ventanas son `.wxapp` que publican su modelo de menú. Para cualquier ventana
**que no publica** (`window.setMenu` nunca llegó: app no nativa, app nativa aún sin migrar,
o app que simplemente no tiene menús), el panel muestra un **menú de fallback mínimo** —
construido panel-side a partir de lo que el compositor sí conoce (nombre + id de la ventana):

```
<NombreApp>          Ayuda
├── Cerrar  Super+W  ├── Preguntar a JarWinX   Super+J
                     └── Acerca de <NombreApp>
```

- **`<NombreApp>` › Cerrar** → `foreignToplevel.close(id)` (lo hace el panel/compositor, no la app).
- **Ayuda › Preguntar a JarWinX** → abre el asistente (acción del escritorio, no de la app).
- **Ayuda › Acerca de** → diálogo del panel con los datos de la ventana.

Así, una ventana no nativa **siempre** tiene un topbar coherente y útil sin colaborar.

#### Apps Win32 / WinX-NT (futuro)

Las apps Win32 que corren bajo el ejecutivo WinX-NT (ADR-0086) y `csrss` (ADR-0087)
**tienen sus propios menús** vía la API Win32 (`GetMenu`/`WM_INITMENU`/menú de sistema). Dos
posturas posibles, **diferidas** a un ADR futuro cuando haya apps Win32 reales en el desktop:

1. **Puente de menús Win32 → modelo WinX**: `csrss`/win32 expone la barra de menús de la
   ventana (HMENU) y el menú de sistema; un shim la traduce al `WinxMenuModel` y la publica con
   `window.setMenu` (la invocación se reenvía como `WM_COMMAND`/`WM_SYSCOMMAND`). El topbar se
   vería idéntico para el usuario.
2. **Sin puente**: las apps Win32 dibujan su menú **dentro** de su ventana (como en Windows) y
   en el topbar reciben solo el **fallback** (Cerrar + Ayuda). Más simple; menos coherente.

Decisión por ahora: **fallback** (postura 2) para Win32; el puente (postura 1) queda como
trabajo futuro evaluable cuando exista superficie Win32 de escritorio.

## Alternativas consideradas

- **Menú dentro de cada ventana (estilo Windows clásico)**: rechazado — el proyecto fija el
  modelo macOS (topbar global), ya reflejado en `AppMenuBar`.
- **Bus de comandos bidireccional completo (app↔panel) desde el día 1**: aplazado — la
  invocación por atajo sintético cubre el caso real con mucho menos plumbing; el bus queda como
  reserva especificada (§4).
- **Publicar el menú por el bus de apps de `winx-jr` (EventBus)**: no sirve — el EventBus es
  **in-proceso** por `winx-jr`; app y panel son procesos distintos. El compositor es el único
  hub compartido.
- **Menú de ventana en el topbar** (como hoy, AppMenuBar incluye "Ventana"): se retira del
  topbar y se mueve al **icono de la ventana** (decisión del usuario): el topbar es solo el
  menú de **aplicación**.

## Consecuencias

- **Migración de apps**: el patrón de migración (calc y siguientes) deja de montar
  `WinxMenuBar` in-window y pasa a `useWinxAppMenu(model)`. Hay que revertir el menú in-window
  de `winx-calc`.
- **Panel**: `AppMenuBar` pasa de menús estáticos a **renderizar el modelo publicado** por la
  app enfocada (de `toplevel.list.menu`); quita su menú "Ventana".
- **Compositor**: nuevo estado `menu_json` por vista + IPC `window.setMenu`, `menu` en
  `toplevel.list`, `window.menuInvoke` (inyección de atajo) y `window.tile`. (`window.setSize`
  y el grab move/resize ya existen.)
- **winx-jr / winx-runtime**: el chrome inyectado añade el **icono de app + menú de ventana** a
  la izquierda del título; bridge `window.setMenu`, `window.tile`, evento `menu.invoke`.
- **Host (winx-runtime)**: sin compositor/panel, el menú de app no tiene topbar donde ir; en
  modo host se puede renderizar un topbar de prueba o degradar a no-op (la app no rompe).

## Plan incremental

1. **Menú de ventana (icono izquierdo)** — autocontenido, no necesita el canal app↔panel:
   chrome inyectado + `window.tile`/`minimize` en el compositor. Valida en QEMU.
2. **Publicación de menú** — `useWinxAppMenu` + `window.setMenu` + `menu` en `toplevel.list`;
   `AppMenuBar` renderiza el modelo. La calc publica Ver/Edición/Ayuda; se quita su menú
   in-window. Valida en QEMU que el topbar muestra los menús de la calc.
3. **Invocación por atajo** — `window.menuInvoke` inyecta el atajo a la ventana enfocada.
   Valida que pulsar "Científica" en el topbar agranda la calc (auto-grow + Ctrl+2).
4. **Canal de reserva** (`attach` + cola por app) — solo si alguna app necesita ítems sin
   atajo. Diferido.

## Cuestiones abiertas

- ¿El icono de la ventana (menú de sistema) usa el icono de la app del manifiesto, o uno
  genérico? (probable: del `.desktop`/manifest, con fallback genérico).
- Inyección de atajos: gestionar el estado de modificadores y el `keymap` para sintetizar
  combinaciones de forma fiable en el path de VM.
- Minimizar: ¿a dónde? (dock/taskbar del panel ya lista ventanas vía `foreignToplevel`;
  minimizar = ocultar scene_tree + marca en el dock).
