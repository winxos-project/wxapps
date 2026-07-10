# ADR-0061: WinX Shell Experience — escritorio interactivo, notificaciones, Spotlight y workspaces

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop), 3 (Servicios, parcialmente), infra (@winxos/desktop, @winxos/shell)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-12
- **Documentos relacionados**:
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0027](ADR-0027-winx-motion-graphics-language.md),
  [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md),
  [ADR-0029](ADR-0029-winx-panel-react-mui.md),
  [ADR-0032](ADR-0032-jarwinx-orb-desktop.md),
  [ADR-0033](ADR-0033-glass-design-system.md),
  [ADR-0044](ADR-0044-store-and-update-server.md),
  [ADR-0055](ADR-0055-distribution-strategy.md),
  [ADR-0057](ADR-0057-intelligence-jarwinx-shell-relation.md),
  [ADR-0059](ADR-0059-winx-terminal-react-mui.md),
  [ADR-0060](ADR-0060-aki-process-write-resize.md)

---

## Contexto

El documento de diseño `docs/13_ExperienciaWinXOS.md` (derivado de nubixOS, adaptado a WinX)
describe 11 fases de experiencia de escritorio (OS-1 a OS-11) que transforman el shell en un OS
interactivo completo: dock editable, escritorio con iconos, ventanas con snap y Mission Control,
centro de notificaciones, papelera, file associations, Spotlight global, workspaces virtuales,
audio de sistema, pantalla de bloqueo y App Store.

Los ADRs existentes (0027/0029/0033) cubren los **tokens visuales y la estructura del panel**,
pero no definen el comportamiento interactivo: persistencia de estado, API de badges y
notificaciones, arquitectura de ventanas minimizadas, Spotlight con JarWinX, workspaces
Wayland, ni la papelera FreeDesktop. Este ADR establece esas decisiones.

### Restricciones duras heredadas

- **Wayland-only** en boot path (ADR-0026). Window management es responsabilidad del
  compositor (`winxos-compositor`, Rust + wlroots), no de React.
- **Privacidad** (ADR-0003): cero egress. Wallpapers, iconos y fuentes son locales; la
  búsqueda de archivos opera sobre el FS local exclusivamente.
- **Multi-arch** x86_64 + aarch64 (ADR-0002).
- **Stack UI Tier 2**: React 18 + MUI v6 + Glass Design System (ADR-0028/0033).
- **Persistencia**: `~/.config/winx/*.toml` vía AKI `fs.write/read`, **no** `localStorage`
  (que no sobrevive entre sesiones winx-jr). Excepciones: estado efímero de UI permitido
  en memoria Zustand (se pierde al reiniciar; no crítico).
- **ABI freeze v1.0** (ADR-0008): las interfaces AKI nuevas definidas aquí siguen el
  proceso de revisión estándar.

---

## Decisión

Se adoptan las once fases de experiencia de escritorio de `13_ExperienciaWinXOS.md`
**con las adaptaciones necesarias** para el entorno WinX OS / JarWinX descritas a continuación.

---

## §1 Dock interactivo completo (OS-1)

> Base visual ya definida: dock flotante glass, efecto magnitud macos-web (ADR-0033).
> Este ADR añade el comportamiento interactivo.

### 1.1 Reordenado drag & drop

- Drag & drop de iconos con `@dnd-kit/core` (ya es dependencia de winx-panel).
- Nuevo orden persistido en `~/.config/winx/dock.toml` vía `__winxBridge.notify("dock.persist", data)`.
- El bridge IPC del panel host (Rust) escribe el TOML; no pasa por `localStorage`.

### 1.2 Secciones del dock

```
[ apps fijadas ] | [ apps abiertas sin fijar (•) ] | [ papelera ]
```

- Las apps abiertas sin fijar aparecen con indicador de punto `•` bajo el icono (CSS `::after`).
- El icono de papelera ocupa posición fija al extremo derecho separado por divisor.

### 1.3 Menú contextual por icono

`ContextMenu.tsx` (glass, `AppletShell` canónico de ADR-0033):
- `Abrir` / `Traer al frente`
- `Fijar en dock` / `Quitar del dock`
- `Mostrar en Archivos` → emite `files.navigate(path)`
- `Cerrar` (si está abierta)

### 1.4 Badge API

```typescript
// @winxos/desktop/src/hooks/useDockBadge.ts
useDockBadge(appId: string, value: number | 'alert' | null): void
```

- El badge se propaga al panel host vía `__winxBridge.notify("dock.badge", { appId, value })`.
- Integraciones iniciales: `LogsApp` (errores no leídos), `AuditLogApp` (eventos críticos).
- Limpiar: llamar `useDockBadge(appId, null)` al ganar foco la app.

### 1.5 Animación bounce al lanzar apps

- CSS keyframes `@keyframes winx-bounce`, duración `duration.l` (360 ms, ADR-0027).
- Activada mientras el proceso de la app no confirme `ready` via IPC.
- Respeta `prefers-reduced-motion`: sin animación, icono parpadea una vez.

### 1.6 App Launcher / Launchpad (extensión de ADR-0033)

ADR-0033 ya define el overlay Launchpad con barra Spotlight y grid.
Este ADR añade:

- **Carpetas**: arrastrar icono sobre otro crea `LauncherFolder`; nombre editable.
  Estado persistido en `~/.config/winx/launcher.toml`.
- **Paginación** con dots navegables (← →, también touch swipe).
- **Teclado**: flechas + Enter; Tab navega entre apps; Escape cierra.
- Activación: botón `⊞` en TopBar (ya existe `StartButton.tsx`) + `Meta+A`.

---

## §2 Escritorio como capa interactiva (OS-2)

### 2.1 Iconos en el escritorio

- Nuevo componente `DesktopShell.tsx` montado en la capa inferior de `winx-panel`
  (z-index bajo ventanas, sobre wallpaper).
- Store Zustand: `desktopIcons.store.ts` con tipo:

```typescript
interface DesktopIcon {
  id: string;
  type: 'app' | 'file' | 'folder' | 'link';
  appId?: AppId;
  path?: string;    // ruta AKI
  label: string;
  pos: { x: number; y: number };
}
```

- Persistencia: `~/.config/winx/desktop.toml`.
- Doble click: `app` → lanza app; `file`/`folder` → emite `files.navigate(path)`.
- Reposicionar: drag libre; grid snap opcional (configurable en Settings).
- Selección múltiple: rubber-band selection (mouse drag) + `Ctrl+A`.

### 2.2 Menú contextual del escritorio

Click derecho en escritorio vacío abre `ContextMenu.tsx` con:
- `Nueva carpeta` (AKI `fs.mkdir` en `~/Desktop/`)
- `Nuevo archivo de texto` (abre EditorApp en blanco)
- `Cambiar fondo de pantalla` → abre pestaña Wallpaper en Settings
- `Ordenar iconos por` → submenu: nombre / tipo / fecha
- `Ajustar al grid` (toggle)
- `Limpiar escritorio` → mueve iconos a `~/Desktop/.archived-<timestamp>/`

### 2.3 Wallpaper y temas

- Nueva pestaña `WallpaperSettings` en `winxos-settings`.
- Modos: color sólido (picker), gradiente (2 colores + ángulo), imagen local (path AKI).
- Wallpaper dinámico: cambio automático cada N min; transición CSS cross-fade `duration.xl`.
- **Sin imágenes remotas**: cumple ADR-0003. Solo paths locales o assets incluidos en ISO.
- Wallpapers incluidos: ≥ 6 imágenes WebP; ruta: `/usr/share/winx/wallpapers/`.
- Auto dark/light: `prefers-color-scheme` sincroniza tema; override manual en Settings.
- Persistencia: `~/.config/winx/wallpaper.toml`.

### 2.4 Widget de escritorio: reloj

- Componente `DesktopClock.tsx` (ya existe stub en `DesktopWidgets.tsx` — extraer).
- Posicionable; estado en `~/.config/winx/desktop-widgets.toml`.
- Toggle desde Settings → "Widgets del escritorio".

---

## §3 Gestor de ventanas avanzado (OS-3)

> Las animaciones canónicas (`window.minimize`, `window.maximize`, `window.snap`)
> están definidas en ADR-0027 y se **implementan en el compositor** (`winxos-compositor`,
> Rust), no en React. React solo emite las peticiones vía `__winxBridge`.

### 3.1 Minimizar al dock

- `WindowState` añade campo `minimized: boolean` en el store `windows.store.ts`.
- Botón minimizar en `TitleBar` emite `compositor.window.minimize(surfaceId)`.
- El compositor ejecuta la animación `window.minimize` (translate hacia dock + scale 0.4,
  ADR-0027 `duration.l`, `ease.emphasized`).
- Las ventanas minimizadas aparecen en la sección central del dock con thumbnail en tooltip
  (screenshot del buffer del compositor bajo demanda).
- Click en dock de app minimizada: `compositor.window.restore(surfaceId)` → animación inversa.

### 3.2 Snap de ventanas

- Arrastar ventana a borde izquierdo/derecho: snap a mitad pantalla.
- Arrastar a esquina superior: maximizar.
- Indicadores visuales (overlays semitransparentes glass) aparecen desde el compositor
  durante el drag near borde; threshold: 24 px lógicos.
- Atajos: `Meta+←/→` snap; `Meta+↑` maximizar; `Meta+↓` restaurar/minimizar.
  El compositor intercepta estos keybinds vía `wlr_keyboard`.
- **Split view**: cuando dos ventanas ocupan mitad L/R, divisor central arrastrable
  (IPC `compositor.split.resize(ratio)`).
- Persistencia de posición/tamaño por app: `~/.config/winx/windows.toml`
  (`{ appId, lastBounds: {x,y,w,h}, maximized, workspace }`) — escrito al mover/redimensionar.

### 3.3 Z-order y focus

- Stack de z-index gestionado exclusivamente por el compositor.
- Ventana activa: `--window-active-shadow` CSS custom property (ya token `glass.shadowWindow`
  elevación 4 vs. 3 para inactivas, ADR-0027 §2.3).
- `Meta+Tab`: app switcher overlay `AppSwitcher.tsx` en winx-panel con thumbnails de
  ventanas abiertas (imágenes servidas por compositor). Navegación Tab/Shift+Tab + Enter.

### 3.4 Mission Control

- Componente `MissionControl.tsx` en winx-panel (overlay full-screen).
- Activación: `Meta+M` o gesto trackpad 3 dedos arriba (pointer events).
- Muestra todas las ventanas abiertas escaladas en grid; ventanas minimizadas en fila inferior.
- Click en thumbnail: `compositor.window.focus(surfaceId)` + cierra overlay.
- Thumbnails servidos por compositor (mismo mecanismo que dock tooltip).

### 3.5 Redimensionado avanzado

- Redimensionado desde los 4 bordes y 4 esquinas implementado en el compositor
  (wlroots `wlr_xdg_toplevel_resize` con edge dinámico).
- Cursor cambia al aproximarse a bordes: `ew-resize`, `ns-resize`, `nwse-resize`, `nesw-resize`.
  El cursor hint se envía al cliente React vía `compositor.cursor.hint`.
- Tamaño mínimo por app: declarado en `AppDef.minSize`; el compositor lo respeta.

---

## §4 Barra de sistema y centro de notificaciones (OS-4)

### 4.1 Menú de la app activa (TopBar)

- `useMenuBar` (stub en ADR-0033) se conecta al bridge IPC en este ADR.
- Cada app llama `useMenuBar(items: MenuBarItem[])` al montar.
- El bridge notifica al panel: `__winxBridge.notify("menuBar.setMenus", items)`.
- El panel renderiza el menú en `WinxTopBar` lado izquierdo.
- Menú estándar mínimo para todas las apps:
  - **WinX OS** → Acerca de, Configuración, Cerrar sesión
  - **[Nombre App]** → Nueva ventana (si no singleton), Minimizar, Cerrar
  - **Ventana** → Minimizar, Maximizar, Traer al frente
- Accesible por teclado: `Alt` abre el primer menú, flechas navegan.

### 4.2 Indicadores de sistema en TopBar

Los indicadores son componentes React en `WinxTopBar` (winx-panel), actualizados vía
suscripción al bridge IPC:

| Indicador | Datos de | Acción al click |
|-----------|----------|-----------------|
| Red (WiFi/Ethernet) | AKI `system.network.status` | Abre NetworkApp |
| CPU + RAM (mini-gauge) | AKI `system.metrics` (polling 5 s) | Abre TaskManager |
| Volumen (slider emergente) | AKI `audio.volume` | Slider in-popover |
| Batería | AKI `system.battery` (solo si nivel > 0) | — |
| Reloj + fecha | Date local | Abre popover calendario |
| Actualizaciones | `useUpdateCheck` (ya implementado) | Badge icono |

El calendario del popover del reloj es implementación React propia (sin deps externas).

### 4.3 Centro de notificaciones

**API de notificaciones** (nueva en `@winxos/desktop`):

```typescript
// @winxos/desktop/src/notifications.store.ts
interface Notification {
  id: string;
  title: string;
  body: string;
  icon?: string;       // app icon id
  appId: AppId;
  level: 'info' | 'warning' | 'error' | 'success';
  timestamp: number;
  read: boolean;
  action?: () => void;
}

// Hook
useNotify(): { notify(n: Omit<Notification,'id'|'timestamp'|'read'>): void }
```

- `notifications.store.ts`: historial en memoria (Zustand); últimas 200 notificaciones.
  No se persiste entre sesiones (las notificaciones son efímeras por naturaleza).
- **Toast**: componente `NotificationToast.tsx` en esquina inferior derecha.
  Duración 4 s; máximo 4 simultáneos; el más antiguo se descarta automáticamente.
  Respeta `prefers-reduced-motion`: sin animación slide, aparece/desaparece con fade.
- **Panel de notificaciones** `NotificationCenter.tsx`:
  - Activa: click en zona reloj de TopBar o `Meta+N`.
  - Panel lateral deslizable desde la derecha (animación slide `duration.m`).
  - Historial agrupado por app. Botón "Limpiar todo".
  - Badge numérico en icono del TopBar cuando hay ítems no leídos.
- Las alertas de `AuditLog` (nivel `error`/`warning`) generan notificaciones automáticas.

---

## §5 Papelera y operaciones de archivos (OS-5)

### 5.1 Papelera: especificación FreeDesktop

WinX adopta la especificación **FreeDesktop Trash** (XDG Trash Spec 1.0) para
interoperabilidad con apps Linux nativas:

- Ruta: `$XDG_DATA_HOME/Trash/` → `~/.local/share/Trash/files/` (archivos)
  y `~/.local/share/Trash/info/` (metadatos `.trashinfo`).
- Operación `trash`: `rename()` al directorio Trash (atomic en mismo fs);
  si cross-device, `copy + delete`.
- **No** se usa una ruta `$WINXOS_DATA_DIR/trash/` propia: la ruta FreeDesktop
  garantiza que `gio trash`, `dolphin` y otras herramientas reconozcan los archivos.

### 5.2 Nuevas herramientas AKI

```
fs.trash(paths: string[])                          → TrashResult[]
fs.trash.list()                                     → TrashItem[]
fs.trash.restore(trashInfoPath: string)             → void
fs.trash.empty()                                    → { count, bytes }
```

`TrashItem`: `{ name, originalPath, trashedAt, size, trashInfoPath }`.
`fs.trash.empty` requiere consentimiento humano (nivel L3, `ToolConfirmationDialog.tsx`).
Todas las operaciones se registran en `AuditLog`.

### 5.3 TrashApp

- Nueva app `TrashApp.tsx` en `apps/winx-applets/`.
- ID: `'trash'`. Lista items con nombre, ruta original, fecha y tamaño.
- Acciones: Restaurar (ítem), Eliminar permanentemente (ítem + confirmación L2),
  Vaciar papelera (todo + confirmación L3, caja roja).
- Icono en dock: extremo derecho, separado por divisor. Dos estados:
  `TrashEmpty.svg` / `TrashFull.svg` (el estado se actualiza vía suscripción AKI).

### 5.4 FilesApp — integración

- El botón "Eliminar" pasa a "Mover a la papelera" (usa `fs.trash`).
- Eliminación permanente queda en menú contextual del archivo → `Shift+Delete`.
- Drag de archivo al icono dock de la papelera: `DragOver` sobre el icono
  emite `trash.drop(paths)` por el bridge IPC.

---

## §6 Asociaciones de archivos y Quick Look (OS-6)

### 6.1 Registro de asociaciones

Mapa canónico `FILE_ASSOCIATIONS` en `apps/SDK/packages/@winxos/apps/src/fileAssociations.ts`:

```typescript
interface FileAssociation {
  extensions: string[];
  mimeTypes?: string[];
  handler: AppId;
  icon?: string;  // nombre de icono en @winxos/icons
}
```

Asociaciones iniciales incluidas en la ISO base:

| Extensiones | Handler |
|-------------|---------|
| `.txt .md .json .yaml .toml .sh .ts .js .css .html .log .csv` | `editor` |
| `.jpg .jpeg .png .gif .webp .svg` | `imageviewer` |
| Sin asociación conocida | `editor` (fallback) |

- El usuario puede cambiar la asociación de una extensión desde "Abrir con…"
  en el menú contextual de FilesApp. Se persiste en `~/.config/winx/file-associations.toml`.
- FilesApp usa el mapa para iconos diferenciados y para decidir qué app lanzar al doble click.

### 6.2 Quick Look

- Seleccionar archivo en FilesApp + `Espacio` → `QuickLookOverlay.tsx` (overlay
  full-screen glass, `glass.blurStrong`).
- Formatos soportados:
  - **Texto / código**: `highlight.js` (sin WebWorker, extensiones comunes).
  - **Imágenes**: `<img>` centrado + zoom con scroll.
  - **Markdown**: renderizado con `marked` (ya presente como dep).
  - **CSV**: tabla HTML paginada (máx 200 filas visibles).
  - **Otros**: "Sin vista previa disponible" + botón "Abrir en [App]".
- Navegación: ← → recorren el directorio activo de FilesApp.
- `Espacio` o `Escape` cierran el overlay.

### 6.3 ImageViewerApp

- Nueva app `ImageViewerApp.tsx` en `apps/winx-applets/`. ID: `'imageviewer'`.
- Zoom rueda del ratón, pan con drag. Navega por thumbnails de la carpeta activa.
- Acciones: descargar (AKI `fs.copy` a destino elegido), copiar al portapapeles
  (AKI `clipboard.writeImage`), mover a papelera (AKI `fs.trash`).

---

## §7 Spotlight — búsqueda global con JarWinX (OS-7)

Esta fase es la más diferenciada respecto a nubixOS: Spotlight en WinX integra
**JarWinX como motor de consultas de lenguaje natural**.

### 7.1 Componente Spotlight

- Overlay centrado `Spotlight.tsx` en winx-panel (similar a Mission Control, z-index máximo).
- Activación: `Meta+Espacio` o `Ctrl+K`. Cierre: `Escape` o click fuera.
- Campo de búsqueda con placeholder "Buscar apps, archivos, comandos… o pregunta a JarWinX".

### 7.2 Categorías de resultados (por orden de relevancia)

| Categoría | Fuente | Implementación |
|-----------|--------|----------------|
| Apps | `APPS` registry local | filtro en memoria |
| Archivos | AKI `fs.search(query, root, maxResults)` | nueva tool AKI |
| Comandos del sistema | lista predefinida hard-coded | filtro en memoria |
| Cálculo matemático | `math.js` (expresiones seguras, sin `eval`) | inline |
| **JarWinX** | IPC a JarWinX Shell daemon (ADR-0057) | si query ≥ 3 palabras o contiene "?" |

**Enrutamiento JarWinX**: si la query no produce resultados concretos en las primeras
categorías **o** contiene sintaxis de pregunta, Spotlight enruta automáticamente al
agente (misma IPC `ipc.connect → /run/winx/jarwinx.sock`). La respuesta aparece como
tarjeta expandida en Spotlight con la respuesta de JarWinX y acciones sugeridas.

El JarWinX Orb (ADR-0032) parpadea en estado `thinking` mientras se procesa la query.

### 7.3 Nueva herramienta AKI: `fs.search`

```
fs.search(query: string, root?: string, maxResults?: number, timeout?: number)
  → SearchResult[]  // { path, name, modified, size, snippet? }
```

- Búsqueda recursiva con `fast-glob` (o equivalente en Rust via proceso AKI).
- Timeout 3 s; devuelve parciales al superar.
- Caché LRU en memoria (TTL 30 s) para queries idénticas.
- Respeta las restricciones de `assertSafePath`.

---

## §8 Workspaces virtuales (OS-8)

> Dependencia: Mission Control (§3.4) debe estar implementado.

### 8.1 Arquitectura

Los workspaces son una funcionalidad **del compositor** (`winxos-compositor`, Rust),
no de React. El panel React observa y controla el estado via IPC:

```
winxos-compositor expone:
  workspace.list()       → Workspace[]  { id, name, windowCount }
  workspace.active()     → WorkspaceId
  workspace.switch(id)   → void
  workspace.create()     → WorkspaceId
  workspace.remove(id)   → void  // mueve ventanas al anterior
  window.moveToWorkspace(surfaceId, workspaceId) → void
```

### 8.2 SpacesStore

```typescript
// @winxos/desktop/src/stores/spaces.store.ts
interface Space { id: string; name: string; windows: SurfaceId[] }
// 1 espacio mínimo, 9 máximo
```

El store se sincroniza con el compositor vía suscripción IPC.

### 8.3 Indicador en TopBar

Dots o números en `WinxTopBar` que muestran el espacio activo.
Click para cambiar. Animación slide `duration.xl` (ADR-0027 `workspace.switch`).

### 8.4 Atajos de teclado

Interceptados por el compositor:
- `Ctrl+1-9`: cambiar al espacio N.
- `Ctrl+←/→`: espacio anterior/siguiente.

### 8.5 Integración Mission Control

Mission Control muestra una fila superior con los workspaces. Arrastrar
una ventana entre filas emite `window.moveToWorkspace`.

### 8.6 Opciones por app/ventana

En el menú contextual del dock → "Asignar esta app al espacio N".
Persistido en `~/.config/winx/workspaces.toml`.

---

## §9 Audio de sistema (OS-9)

> Todo el audio es **opt-in**. Por defecto está desactivado.

- `audioSettings.store.ts`: `{ enabled: false, volume: 0.5, theme: 'winx-default' }`.
  Persistido en `~/.config/winx/audio.toml`.
- `useSystemAudio()` hook: `play(soundId: SoundId)`.
  `AudioContext` lazy-inicializado al primer gesto de usuario (evita autoplay policy).
- Sonidos incluidos en ISO (`.ogg` + `.mp3` fallback, < 50 KB total comprimido):
  `boot`, `window.open`, `window.close`, `window.minimize`,
  `notification.info`, `notification.warning`, `notification.error`,
  `dock.click`, `trash.empty`, `system.alert`.
- **Bajo `prefers-reduced-motion`**: audio también silenciado globalmente
  (la opción de movimiento reducido implica sensibilidad sensorial en WinX).
- Configuración en Settings → pestaña "Audio": volumen, habilitación por categoría,
  previsualización de cada sonido.

---

## §10 Pantalla de bloqueo y salvapantallas (OS-10)

### 10.1 Detección de inactividad

```typescript
// @winxos/desktop/src/hooks/useIdleDetector.ts
useIdleDetector(timeout: number): IdleState  // 'active' | 'idle' | 'locked'
```

Escucha `pointermove`, `keydown`, `click` en la capa de events del compositor
(más fiable que DOM events; el panel los recibe via IPC `input.idle`).

### 10.2 ScreenSaver

- `ScreenSaver.tsx`: overlay full-screen, z-index máximo (sobre todo).
- Variantes seleccionables en Settings:
  - **Reloj flotante** — reloj glass que se desplaza lentamente.
  - **Matrix rain** — lluvia de caracteres estilo Matrix (branding WinX sci-fi).
  - **Partículas** — Canvas 2D, física simple.
  - **Blank** — negro.
- Inicia tras N minutos de inactividad (por defecto 10 min, configurable).
- Cualquier input desactiva el salvapantallas.
- Respeta `prefers-reduced-motion`: usa Blank si está activo.

### 10.3 Pantalla de bloqueo

- Opción en Settings: "Bloquear al activar el salvapantallas" (por defecto `false`;
  `true` recomendado en producción / modo quiosco).
- Cuando activa, cualquier input sobre el salvapantallas muestra el `LoginScreen`
  como overlay (la sesión backend `winx-jr` / AKI permanece activa).
- Atajo manual: `Meta+L` (interceptado por compositor) o botón en `UserMenu`.
- Timeout de bloqueo configurable independientemente del salvapantallas.

---

## §11 App Store UI (OS-11)

> Dependencia: ADR-0044 (WinX Store Server) y ADR-0055 (distribución + firma `.wxpkg`).
> La UI puede construirse con plugins estáticos antes de que el servidor esté en VPS.

- Nueva app `AppStoreApp.tsx` en `apps/winx-applets/`. ID: `'store'`.
- Lista plugins disponibles con nombre, autor, descripción, versión, icon.
- Estado por plugin: `available | installing | installed | error`.
  Instalación: `winxos-pkg install <pkg>` via AKI `process.spawn`.
- "Mis apps instaladas": actualizar, desinstalar, habilitar/deshabilitar.
- Apps instaladas aparecen automáticamente en el Launcher (§1.6) y pueden añadirse al dock.
- Plugins UI de referencia incluidos en el repo:
  `sticky-notes` (notas adhesivas en escritorio), `pomodoro` (timer en dock).

---

## Mapa de dependencias de implementación

```
§1 Dock interactivo
  └─ requiere → ADR-0033 Dock magnitud (ya implementado)
  └─ prerequisito para → §5.3 (icono papelera en dock)
  └─ prerequisito para → §11 (apps store en launcher)

§2 Escritorio interactivo
  └─ requiere → §1.1 (Drag de ventana al dock)
  └─ prerequisito para → §5.4 (drag de archivos al escritorio)

§3 Gestor de ventanas avanzado
  └─ requiere → ADR-0026/0027 (compositor + motion tokens)
  └─ prerequisito para → §8 (workspaces — Mission Control)

§4 Notificaciones
  └─ prerequisito para → §8.3 (indicador workspaces en TopBar)

§5 Papelera
  └─ prerequisito para → §6.3 (mover imagen a papelera desde viewer)

§6 Asociaciones + Quick Look
  └─ prerequisito para → §7.2 (archivos en Spotlight con preview)

§7 Spotlight + JarWinX
  └─ requiere → ADR-0057 (IPC jarwinx.sock)
  └─ independiente en lo demás

§8 Workspaces
  └─ requiere → §3.4 (Mission Control base)

§9 Audio
  └─ independiente (mejora todo)

§10 Lock screen
  └─ requiere → §1 (botón en UserMenu del dock)

§11 App Store UI
  └─ requiere → ADR-0044/0055 (store backend + firma)
```

---

## Adaptaciones explícitas respecto a nubixOS (13_ExperienciaWinXOS.md)

| Feature nubixOS | Adaptación WinX OS |
|---|---|
| `localStorage` para persistencia | `~/.config/winx/*.toml` vía AKI `fs.write/read` |
| `/api/v1/fs/trash` HTTP endpoint | AKI tools `fs.trash*` (IPC local, no HTTP) |
| `Zustand` state permanece entre sesiones | Estado efímero en memoria; TOML para persistencia |
| Wallpapers desde URL remota | Solo paths locales + assets ISO (ADR-0003 privacidad) |
| Spotlight busca en "Historial de logs" | Spotlight busca en `AuditLog` local (sin egress) |
| Window manager en React | Window management en `winxos-compositor` (Rust + wlroots) |
| `nubixOS` en menú de sistema | `WinX OS` con marca y About WinX |
| Sin integración IA en Spotlight | JarWinX enrutado desde Spotlight (§7.2) |
| Badge con `localStorage` | Badge vía `__winxBridge.notify("dock.badge", ...)` |
| Spring physics (macos-web) | Spring CSS en dock (ADR-0033); resto bezier ADR-0027 |
| Trash spec propia | FreeDesktop Trash Spec 1.0 (interop con apps Linux) |

---

## Alternativas consideradas

### Alternativa A — Implementar window management en React (no en el compositor)

Mover snap, minimize-to-dock y Mission Control a React (como en nubixOS que es web-based).

- Pros: todo el estado de UI en un solo proceso; más fácil de testear.
- Contras: viola la separación Wayland — React no tiene acceso directo a los buffers de
  ventanas; los thumbnails para Mission Control son imposibles sin el compositor; el snap
  visual requiere mover surfaces Wayland, no divs.
- **Descartada**: el compositor es la entidad correcta para gestionar surfaces Wayland.

### Alternativa B — XDG Trash Spec propia (ruta `$WINXOS_DATA_DIR/trash/`)

Usar una ruta propia en lugar de `~/.local/share/Trash/`.

- Pros: control total; sin colisiones con otras apps.
- Contras: incompatible con `gio trash`, `dolphin`, `thunar` y cualquier app Linux que
  siga el estándar FreeDesktop. Los usuarios esperan que los archivos de la papelera
  sean accesibles desde cualquier herramienta del sistema.
- **Descartada** en favor de FreeDesktop Trash Spec 1.0.

### Alternativa C — Spotlight sin JarWinX (solo búsqueda de archivos/apps)

Mantener Spotlight como buscador puro, sin integración IA.

- Pros: más simple; menos dependencias entre componentes.
- Contras: desaprovecha la diferenciación clave de WinX OS frente a sistemas genéricos;
  el Orb ya existe (ADR-0032); JarWinX ya habla IPC desde Tier 3.
- **Descartada**: la integración JarWinX en Spotlight es el punto de contacto más
  natural del usuario con la IA del sistema.

### Alternativa D — Audio como Tier 3 daemon (no hook web)

- Pros: control de volumen del sistema vía PipeWire.
- Contras: para sonidos de sistema UI (feedback de interacciones de interfaz) la
  latencia de un daemon es innecesaria; la Web Audio API del WebView tiene latencia < 10 ms.
  El control de volumen del sistema general sí se hace via AKI `audio.volume`.
- **Decisión**: hook `useSystemAudio()` para sonidos UI; AKI `audio.*` para control
  del volumen del sistema (PipeWire/PulseAudio).

---

## Consecuencias

### Positivas

- Shell completo a nivel de OS con funcionalidades que usuarios de Windows/macOS esperan.
- JarWinX accesible desde Spotlight → diferenciación de producto real desde el primer uso.
- FreeDesktop Trash → papelera interoperable con el ecosistema Linux.
- ADRs existentes (0027/0029/0033) no se modifican — este ADR es aditivo.
- Persistencia en TOML → sin lock-in de `localStorage`; datos accesibles desde CLI.

### Negativas / riesgos

- Workspaces requiere trabajo en el compositor Rust (§8) además de React → más superficie.
  Mitigación: el compositor ya tiene el concepto de outputs; workspaces es una extensión natural.
- thumbnails de ventanas para Mission Control y dock tooltips requieren API nueva en el
  compositor (`compositor.window.screenshot(surfaceId)`).
  Mitigación: la API puede devolver pixbuf serializado via IPC en primera iteración; calidad
  mejorable en Fase 13.
- §7 Spotlight + JarWinX introduce latencia de IPC en la búsqueda.
  Mitigación: las categorías locales (apps, comandos, cálculo) se resuelven en < 1 ms; JarWinX
  aparece solo si la query no tiene resultados inmediatos o si el usuario escribe una pregunta.

---

## Acciones derivadas

### Tier 2 — winx-panel

- [ ] `DesktopShell.tsx` + `desktopIcons.store.ts` + persistence TOML.
- [ ] `ContextMenu.tsx` genérico reutilizable.
- [ ] `NotificationCenter.tsx` + `NotificationToast.tsx` + `notifications.store.ts`.
- [ ] `Spotlight.tsx` con categorías locales + routing JarWinX.
- [ ] `MissionControl.tsx`.
- [ ] `AppSwitcher.tsx` (`Meta+Tab`).
- [ ] `ScreenSaver.tsx` + `useIdleDetector.ts`.
- [ ] `SpacesIndicator.tsx` en `WinxTopBar`.
- [ ] `WallpaperSettings.tsx` en `winxos-settings`.
- [ ] `useDockBadge.ts`, `useMenuBar` conectado a bridge IPC.

### Tier 2 — winx-applets

- [ ] `TrashApp.tsx` (ID: `'trash'`).
- [ ] `ImageViewerApp.tsx` (ID: `'imageviewer'`).
- [ ] `AppStoreApp.tsx` (ID: `'store'`).
- [ ] `QuickLookOverlay.tsx`.
- [ ] `DesktopClock.tsx` extraído de `DesktopWidgets.tsx`.

### @winxos/desktop (SDK)

- [ ] `useNotify()` hook + `notifications.store.ts`.
- [ ] `useDockBadge(appId, value)` hook.
- [ ] `useIdleDetector(timeout)` hook.
- [ ] `useSystemAudio()` hook.
- [ ] `spaces.store.ts` con IPC compositor.
- [ ] `FILE_ASSOCIATIONS` registry en `@winxos/apps/src/fileAssociations.ts`.
- [ ] `audioSettings.store.ts`.

### AKI — nuevas tools

- [ ] `fs.trash(paths[])` / `fs.trash.list()` / `fs.trash.restore(path)` / `fs.trash.empty()`.
- [ ] `fs.search(query, root?, maxResults?, timeout?)`.
- [ ] `system.network.status()` / `system.metrics()` / `system.battery()`.
- [ ] `audio.volume(level?)` (get/set PipeWire).
- [ ] `compositor.window.screenshot(surfaceId)` — thumbnail para Mission Control/dock.
- [ ] `compositor.window.minimize/restore/focus(surfaceId)`.
- [ ] `compositor.split.resize(ratio)`.
- [ ] `compositor.cursor.hint(cursorType)`.
- [ ] `workspace.list/active/switch/create/remove()`.
- [ ] `window.moveToWorkspace(surfaceId, workspaceId)`.

### winxos-compositor (Rust)

- [ ] Snap zones con overlays visuales semitransparentes.
- [ ] Minimize-to-dock animation (IPC coordinates del icono en dock).
- [ ] Window screenshot API para thumbnails.
- [ ] Workspace management (create/switch/remove).
- [ ] Keybind intercept: `Meta+←/→/↑/↓`, `Ctrl+1-9`, `Ctrl+←/→`, `Meta+M`,
      `Meta+Tab`, `Meta+N`, `Meta+L`, `Meta+Espacio`.
- [ ] `input.idle` event broadcast al panel.

---

## Verificación

- `bun test` verde en todos los paquetes afectados (winx-panel, winx-applets, @winxos/desktop).
- `bun run typecheck` en Tier 2: 0 errores.
- Spotlight: query "calculadora" lanza `CalculatorApp` < 200 ms.
- Spotlight: query "¿qué hora es en Tokyo?" enruta a JarWinX y recibe respuesta.
- Minimize-to-dock: animación visible + thumbnail en tooltip en VBox (test manual).
- `fs.trash(["~/Desktop/test.txt"])`: archivo aparece en `~/.local/share/Trash/files/`.
- `fs.trash.restore(path)`: archivo regresa a ruta original.
- Workspace switch `Ctrl+2`: slide animation + ventanas del workspace 1 no visibles.
- NotificationToast: `useNotify().notify({ level: 'error', ... })` → toast visible 4 s.
- Audio: desactivado por defecto; activar en Settings → boot sound al guardar.
- `prefers-reduced-motion=1`: sin animaciones en dock, ventanas ni toasts.

---

## Referencias

- `docs/13_ExperienciaWinXOS.md` — documento de diseño de experiencia OS (fuente).
- [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md) — winxos-compositor greenfield.
- [ADR-0027](ADR-0027-winx-motion-graphics-language.md) — WinX Motion tokens v1 (animaciones).
- [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md) — React 18 + MUI v6.
- [ADR-0029](ADR-0029-winx-panel-react-mui.md) — winx-panel layer-shell.
- [ADR-0032](ADR-0032-jarwinx-orb-desktop.md) — JarWinX Orb en el panel.
- [ADR-0033](ADR-0033-glass-design-system.md) — Glass Design System + Dock magnitud.
- [ADR-0044](ADR-0044-store-and-update-server.md) — WinX Store Server.
- [ADR-0055](ADR-0055-distribution-strategy.md) — distribución y firma `.wxpkg`.
- [ADR-0057](ADR-0057-intelligence-jarwinx-shell-relation.md) — IPC intelligence ↔ jarwinx.
- [ADR-0060](ADR-0060-aki-process-write-resize.md) — AKI process tools.
- FreeDesktop Trash Specification 1.0 — https://specifications.freedesktop.org/trash-spec/
- PuruVJ/macos-web — referencia de diseño dock/launchpad (Svelte, MIT).
