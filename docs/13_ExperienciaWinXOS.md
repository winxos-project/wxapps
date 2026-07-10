
## ── EXPERIENCIA OS — NUEVAS FASES ────────────────────────────────────────────

> Las fases OS-1 a OS-11 transforman nubixOS en un sistema operativo web completo.
> Cada fase es independiente y entregable. El orden es de prioridad descendente,
> pero pueden avanzar en paralelo siempre que no dependan entre sí (ver mapa de
> dependencias al final de esta sección).

---

## Fase OS-1 — Dock interactivo y lanzador de apps 🆕

**Objetivo:** el dock se convierte en un elemento de primer nivel, totalmente interactivo
y personalizable, igual que el Dock de macOS o la taskbar de Windows.

### OS-1.1 Dock dinámico (arrastrar y soltar)

- [ ] **OS-1.1.1** Reordenar iconos dentro del dock con drag & drop (`@dnd-kit/core`
      o implementación nativa HTML5 Drag API). El nuevo orden se persiste en
      `localStorage` vía el store Zustand existente.
- [ ] **OS-1.1.2** Separador visual en el dock: `apps fijadas | apps abiertas |
      papelera`. Las apps abiertas que no están fijadas aparecen temporalmente
      con indicador de punto (•) debajo del icono.
- [ ] **OS-1.1.3** Arrastrar una ventana abierta **al dock** la fija. Arrastrar
      un icono fijado **fuera del dock** lo elimina (con animación de eject).
- [ ] **OS-1.1.4** Menú contextual en cada icono del dock (click derecho):
      - `Abrir` / `Traer al frente`
      - `Fijar en el dock` / `Quitar del dock`
      - `Mostrar en Archivos` (navega FilesApp hasta la ruta del proceso si aplica)
      - `Cerrar` (si la app está abierta)
- [ ] **OS-1.1.5** Animación de rebote (bounce) al hacer click en un icono cuya app
      tarda en abrir. CSS keyframes, respeta `prefers-reduced-motion`.
- [ ] **OS-1.1.6** Efecto magnifying-glass (agrandamiento) al pasar el cursor por los
      iconos del dock, configurable en Settings (escala 1.0x → 1.5x).

### OS-1.2 Lanzador de apps (App Drawer / Launchpad)

- [ ] **OS-1.2.1** Nuevo componente `AppLauncher.tsx` — overlay de pantalla completa
      con grid de todas las apps instaladas (iconos grandes + nombre). Activado con:
      - Botón "⊞" en el extremo izquierdo del dock.
      - Atajo `F3` o `Meta+A`.
      - Gesto de pinch-out en pantallas táctiles (futuro).
- [ ] **OS-1.2.2** Campo de búsqueda en el lanzador que filtra apps en tiempo real.
      Navegación por teclado (flechas + Enter).
- [ ] **OS-1.2.3** Organización de apps en carpetas dentro del lanzador: arrastrar
      un icono sobre otro crea una carpeta. El nombre de la carpeta es editable.
      Las carpetas se persisten en el store (`launcherFolders`).
- [ ] **OS-1.2.4** Paginación del lanzador con indicadores de página (dots) y
      navegación lateral con flechas o swipe.
- [ ] **OS-1.2.5** Animación de "zoom out" al abrir el lanzador y "zoom in" al cerrar.

### OS-1.3 Badge de notificaciones en dock

- [ ] **OS-1.3.1** API de badges: `useDockBadge(appId, count | 'alert')` — hook que
      permite a cualquier app marcar su icono en el dock con un número o punto rojo.
- [ ] **OS-1.3.2** Integración automática: `LogsApp` muestra badge con errores
      no leídos; `AuditLogApp` con eventos críticos; `SensorsApp` con alertas activas.
- [ ] **OS-1.3.3** Los badges se limpian al abrir la app (o manualmente con
      click derecho > "Marcar como leído").

---

## Fase OS-2 — Escritorio: iconos, menú contextual y wallpaper 🆕

**Objetivo:** el escritorio deja de ser un fondo inerte y se convierte en una capa
interactiva con iconos, accesos directos y menú contextual.

### OS-2.1 Iconos en el escritorio

- [ ] **OS-2.1.1** Store `desktopIcons.store.ts` — lista de `DesktopIcon[]`:
      `{ id, type: 'app'|'file'|'folder'|'link', appId?, path?, label, pos: {x,y} }`.
      Persistido en `localStorage`.
- [ ] **OS-2.1.2** Renderizado de iconos sobre el escritorio (posición absoluta, z-index
      bajo las ventanas). Arrastrar para reposicionar. Grid snap opcional (configurable
      en Settings).
- [ ] **OS-2.1.3** Doble clic en icono de tipo `app` lanza la app. Tipo `file` abre
      FilesApp en esa ruta (o el editor si es texto). Tipo `folder` abre FilesApp en
      esa carpeta.
- [ ] **OS-2.1.4** Selección múltiple: click + drag dibuja un rectángulo de selección
      (rubber-band selection). `Ctrl/Cmd + A` selecciona todos.
- [ ] **OS-2.1.5** Alinear iconos: "Ordenar por nombre / tipo / fecha" desde menú
      contextual de escritorio.

### OS-2.2 Menú contextual de escritorio

- [ ] **OS-2.2.1** Click derecho en escritorio vacío abre `ContextMenu.tsx` con:
      - `Nueva carpeta` (crea carpeta en path actual de FilesApp o `~/Desktop`)
      - `Nuevo archivo de texto` (abre EditorApp en blanco)
      - `Cambiar fondo de pantalla` (abre selector de wallpaper)
      - `Ordenar iconos por` → submenu (nombre / tipo / fecha)
      - `Ajustar al grid` (snap toggle)
      - `Limpiar escritorio` (mueve todos los iconos a una carpeta)
- [ ] **OS-2.2.2** `ContextMenu.tsx` es genérico y reutilizable por todas las capas
      del sistema (dock, lanzador, ventanas). Props: `items: ContextMenuItem[]`,
      `position: {x,y}`. Se cierra al hacer click fuera o `Escape`.

### OS-2.3 Wallpaper y temas

- [ ] **OS-2.3.1** App `WallpaperApp.tsx` integrada en Settings (nueva pestaña).
      Galería de wallpapers incluidos (al menos 6, en formato WebP optimizado).
- [ ] **OS-2.3.2** Soporte de wallpaper sólido (color picker), gradiente (2 colores +
      ángulo) e imagen (URL o subida).
- [ ] **OS-2.3.3** Wallpaper dinámico: cambio automático cada N minutos (configurable).
      Transición suave con cross-fade CSS.
- [ ] **OS-2.3.4** Modo auto claro/oscuro: cambio de tema sincronizado con
      `prefers-color-scheme` del sistema operativo real. El usuario puede
      forzar claro/oscuro/auto desde Settings.
- [ ] **OS-2.3.5** Widget de escritorio `DesktopClock.tsx` — reloj analógico/digital
      posicionable en el escritorio (toggle desde Settings). Ya existe
      `DesktopWidgets.tsx`; extraer y enriquecer.

---

## Fase OS-3 — Gestor de ventanas avanzado 🆕

**Objetivo:** las ventanas se comportan como en un OS nativo: snap, maximize real,
minimizar al dock, Mission Control, z-order correcto.

### OS-3.1 Minimizar al dock

- [ ] **OS-3.1.1** Botón de minimizar en la barra de título de cada ventana.
      La ventana se anima hacia el icono del dock (animación genie / shrink).
      Implementar con CSS `transform + clip-path` keyframes.
- [ ] **OS-3.1.2** Las ventanas minimizadas aparecen en el dock a la derecha del
      separador, con un thumbnail pequeño en el tooltip al hacer hover.
- [ ] **OS-3.1.3** Click en el icono del dock de una app minimizada la restaura
      con animación inversa.
- [ ] **OS-3.1.4** Store: estado `minimized: boolean` añadido a `WindowState`.

### OS-3.2 Snap de ventanas

- [ ] **OS-3.2.1** Arrastrar una ventana a los bordes laterales la ajusta a mitad
      de pantalla (left/right split). Arrastrar a la esquina superior: pantalla
      completa. Indicadores visuales (overlays semitransparentes) aparecen
      durante el drag near los bordes.
- [ ] **OS-3.2.2** Atajo `Meta + ←/→` para snap izquierda/derecha.
      `Meta + ↑` maximiza; `Meta + ↓` restaura o minimiza.
- [ ] **OS-3.2.3** Split view: cuando dos ventanas ocupan mitad izquierda/derecha,
      el divisor central es arrastrable para redistribuir el espacio.
- [ ] **OS-3.2.4** Guardar y restaurar posiciones y tamaños por app entre sesiones
      (persist en `localStorage`).

### OS-3.3 Z-order y focus correcto

- [ ] **OS-3.3.1** Stack de z-index gestionado por el window manager store.
      Hacer click en cualquier parte de una ventana la trae al frente.
- [ ] **OS-3.3.2** Ventana activa (focused) con borde/glow diferenciado via
      `--window-active-shadow` CSS custom property.
- [ ] **OS-3.3.3** Atajo `Meta + Tab` — app switcher: overlay con thumbnails de
      todas las ventanas abiertas, navegación con Tab/Shift+Tab, Enter para seleccionar.

### OS-3.4 Mission Control

- [ ] **OS-3.4.1** Nuevo componente `MissionControl.tsx` — overlay que muestra todas
      las ventanas abiertas escaladas y organizadas en una grid. Activado con
      `Meta + M` o gesto de tres dedos hacia arriba (pointer events).
- [ ] **OS-3.4.2** Click en cualquier thumbnail en Mission Control lleva esa ventana
      al frente y cierra el overlay.
- [ ] **OS-3.4.3** Las ventanas minimizadas aparecen en una fila inferior separada
      en Mission Control.

### OS-3.5 Redimensionado avanzado

- [ ] **OS-3.5.1** Redimensionado desde los 4 bordes y 4 esquinas (no solo la esquina
      inferior derecha). Cursor cambia al aproximarse a los bordes (`ew-resize`,
      `ns-resize`, `nwse-resize`, `nesw-resize`).
- [ ] **OS-3.5.2** Tamaño mínimo por app (ya definido en `AppDef.defaultSize`);
      mostrar efecto shake si el usuario intenta reducir más.

---

## Fase OS-4 — Barra de sistema y centro de notificaciones 🆕

**Objetivo:** la `TopBar` existente evoluciona a una barra de sistema completa con
menú de la app activa, indicadores de sistema y un panel de notificaciones.

### OS-4.1 Menú de la app activa (estilo macOS)

- [ ] **OS-4.1.1** La `TopBar` muestra el menú de la app en primer plano en el lado
      izquierdo. Cada app registra su menú vía hook `useAppMenu(items)`.
- [ ] **OS-4.1.2** Menú mínimo estándar para todas las apps:
      - **nubixOS** → About, Settings, Cerrar sesión
      - **[Nombre App]** → Nueva ventana (si no singleton), Cerrar, Minimizar
      - **Editar** → Copiar, Pegar, Seleccionar todo (solo en EditorApp)
      - **Ventana** → Minimizar, Zoom, Traer al frente
- [ ] **OS-4.1.3** Los menús son accesibles por teclado (Alt abre el primer menú,
      flechas para navegar).

### OS-4.2 Indicadores de sistema en TopBar

- [ ] **OS-4.2.1** Indicador de **red**: icono WiFi/Ethernet con calidad de señal
      (leído del `networkService` existente). Click abre `NetworkApp`.
- [ ] **OS-4.2.2** Indicador de **CPU + RAM**: mini-gauge compacto con porcentaje.
      Click abre `MonitorApp`. Animación solo si el valor cambia > 5 %.
- [ ] **OS-4.2.3** Indicador de **volumen**: slider emergente (para futuras apps de
      audio). Persiste valor en store.
- [ ] **OS-4.2.4** Indicador de **batería**: visible solo si el backend reporta un
      valor > 0 en `systeminformation.battery()`. Icono cambia por nivel y
      si está cargando.
- [ ] **OS-4.2.5** **Reloj digital** en el centro de la TopBar (ya existe). Ampliar:
      click abre un popover con calendario mensual (sin dependencias de calendario
      externo — implementación propia ligera).
- [ ] **OS-4.2.6** Indicador de **actualizaciones**: reutiliza el badge de
      `useUpdateCheck` ya implementado, integrado en TopBar como icono.

### OS-4.3 Centro de notificaciones

- [ ] **OS-4.3.1** Nuevo componente `NotificationCenter.tsx` — panel deslizable
      desde la derecha de la `TopBar`. Activado con click en el área de reloj/fecha
      o atajo `Meta + N`.
- [ ] **OS-4.3.2** API de notificaciones: `useNotify()` hook con métodos
      `notify({ title, body, icon, appId, level: 'info'|'warning'|'error'|'success',
      action?: () => void })`. Almacenado en `notifications.store.ts`.
- [ ] **OS-4.3.3** Notificaciones toast en la esquina inferior derecha (duración 4s,
      configurable). Máximo 4 toasts simultáneos; el más antiguo se descarta.
- [ ] **OS-4.3.4** El panel del centro de notificaciones muestra el historial
      de las últimas 24h. Grupos por app. Botón "Limpiar todo".
- [ ] **OS-4.3.5** Las alertas del sistema `alerts.service.ts` (Fase 4) generan
      notificaciones automáticamente al superar un umbral.
- [ ] **OS-4.3.6** Badge numérico en el icono del centro de notificaciones
      cuando hay items no leídos.

---

## Fase OS-5 — Papelera y operaciones de archivos 🆕

**Objetivo:** integrar una Papelera (Trash) funcional como elemento nativo del OS,
conectada al backend y visible en el dock.

### OS-5.1 Backend: servicio de papelera

- [ ] **OS-5.1.1** Nuevo endpoint `POST /api/v1/fs/trash` — mueve archivos/carpetas
      a `$WINXOS_DATA_DIR/trash/<timestamp>-<nombre>` (en lugar de eliminar).
      Registra metadatos en `$WINIXOS_DATA_DIR/trash/.metadata.json`:
      `{ originalPath, trashedAt, size }`.
- [ ] **OS-5.1.2** `GET /api/v1/fs/trash` — lista el contenido de la papelera.
- [ ] **OS-5.1.3** `POST /api/v1/fs/trash/restore` — restaura un ítem a su
      `originalPath`. Si la ruta ya existe, añade sufijo `(restored-<timestamp>)`.
- [ ] **OS-5.1.4** `DELETE /api/v1/fs/trash/empty` — elimina permanentemente todo
      (admin + operator). Rate limit 2/min. Requiere confirmación (header
      `X-Nubix-Confirm: true`).
- [ ] **OS-5.1.5** Schema `TrashItem` en `@nubixos/shared` + validación Zod.
- [ ] **OS-5.1.6** Audit log para `trash`, `trash.restore` y `trash.empty`.

### OS-5.2 Frontend: app Papelera

- [ ] **OS-5.2.1** Nueva app `TrashApp.tsx` — lista items en papelera con nombre,
      ruta original, fecha y tamaño. Acciones: "Restaurar" (ítem individual),
      "Eliminar permanentemente" (ítem), "Vaciar papelera" (todo, con modal de
      confirmación).
- [ ] **OS-5.2.2** Icono de papelera en el dock (extremo derecho, separado del resto
      por un divisor). El icono cambia entre `TrashEmpty` y `TrashFull` según el
      contenido. ID de app: `'trash'`.
- [ ] **OS-5.2.3** Drag & drop sobre el icono de la papelera: arrastrar un icono
      del escritorio o un archivo de FilesApp sobre el icono de trash lo mueve
      a la papelera.
- [ ] **OS-5.2.4** Click derecho en el icono de la dock de la papelera: menú con
      "Abrir Papelera" y "Vaciar Papelera" (con confirmación).
- [ ] **OS-5.2.5** FilesApp actualizada: el botón "Eliminar" pasa a ser "Mover a
      la papelera" (usa el nuevo endpoint). La eliminación permanente queda como
      opción en el menú contextual del archivo con `Shift + Delete`.

### OS-5.3 Drag & drop de archivos en el escritorio

- [ ] **OS-5.3.1** FilesApp permite arrastrar archivos/carpetas al escritorio para
      crear un acceso directo (`DesktopIcon` de tipo `file`).
- [ ] **OS-5.3.2** Arrastrar un icono del escritorio a la ventana de FilesApp mueve
      el archivo a la carpeta activa de FilesApp.

---

## Fase OS-6 — Asociaciones de archivos y Quick Look 🆕

**Objetivo:** hacer doble clic en un archivo lo abre en la app correcta.
Quick Look permite previsualizar sin abrir la app completa.

### OS-6.1 Registro de tipos de archivo

- [ ] **OS-6.1.1** Mapa de asociaciones `FILE_ASSOCIATIONS` en
      `packages/shared/src/types/fileAssociations.ts` por ejemplo:
      ```
      { extensions: string[], mimeTypes: string[], handler: AppId, icon?: string }
      ```
      Asociaciones iniciales:
      - `.txt .md .json .yaml .toml .sh .ts .js .css .html` → `editor`
      - `.jpg .jpeg .png .gif .webp .svg` → `imageviewer` (nueva app OS-6.2)
      - `.csv .log` → `editor`
      - sin asociación conocida → `editor` (fallback)
- [ ] **OS-6.1.2** FilesApp usa el mapa para mostrar iconos diferenciados por tipo
      de archivo y para decidir qué app lanzar al hacer doble clic.
- [ ] **OS-6.1.3** El usuario puede cambiar la asociación de una extensión desde
      "Abrir con…" en el menú contextual del archivo. Se persiste en
      `localStorage` bajo `userFileAssociations`.

### OS-6.2 Quick Look

- [ ] **OS-6.2.1** Seleccionar un archivo en FilesApp y pulsar `Espacio` abre
      `QuickLook.tsx` — overlay de pantalla completa con preview.
- [ ] **OS-6.2.2** Quick Look soporta:
      - **Texto / código** — visor con syntax highlighting (Prism.js o `highlight.js`,
        solo para extensiones comunes; sin WebWorker).
      - **Imágenes** — `<img>` centrado con zoom con scroll.
      - **Markdown** — renderizado HTML con `marked` (ya usado en algún componente).
      - **CSV** — tabla HTML paginada (máx. 200 filas visibles).
      - **Otros** — mensaje "Sin vista previa disponible" con botón "Abrir en Editor".
- [ ] **OS-6.2.3** Navegación entre archivos dentro del Quick Look (flechas izquierda/
      derecha recorren el directorio activo de FilesApp).
- [ ] **OS-6.2.4** Botón "Abrir en [App]" en Quick Look abre el archivo en la app
      asociada.

### OS-6.3 Visor de imágenes

- [ ] **OS-6.3.1** Nueva app `ImageViewerApp.tsx` — muestra imágenes en pantalla
      completa dentro de una ventana. Zoom con rueda del ratón, pan con drag.
- [ ] **OS-6.3.2** Navegación por thumbnails de la carpeta activa (strip inferior).
- [ ] **OS-6.3.3** Acciones: descargar, copiar al portapapeles (`navigator.clipboard`),
      mover a papelera.

---

## Fase OS-7 — Búsqueda global (Spotlight) 🆕

**Objetivo:** búsqueda omnisciente accesible desde cualquier estado del sistema.

### OS-7.1 Componente Spotlight

- [ ] **OS-7.1.1** Nuevo componente `Spotlight.tsx` — overlay centrado (estilo
      macOS Spotlight). Activado con `Meta + Espacio` o `Ctrl + K`.
      Se cierra con `Escape` o click fuera.
- [ ] **OS-7.1.2** Campo de búsqueda con placeholder "Buscar apps, archivos,
      comandos…". Resultados en tiempo real (debounce 200ms).
- [ ] **OS-7.1.3** Categorías de resultados (mostradas en el orden de relevancia):
      - **Apps** — todas las `APPS` definidas, filtradas por nombre.
      - **Archivos** — búsqueda `GET /api/v1/fs/search?q=&maxResults=10`.
        Backend: implementar `search` en `filesystem.service.ts` usando `fast-glob`.
      - **Comandos del sistema** — lista predefinida: "Cerrar sesión", "Reiniciar
        servidor", "Vaciar papelera", "Abrir configuración", etc.
      - **Usuarios** (admin) — búsqueda en lista de usuarios.
      - **Historial de logs** — búsqueda en los últimos logs (`logsService`).
- [ ] **OS-7.1.4** Navegación por teclado (flechas + Enter). Enter abre el primer
      resultado o el seleccionado.
- [ ] **OS-7.1.5** Resultados enriquecidos: icono de la app, ruta del archivo,
      descripción del comando.
- [ ] **OS-7.1.6** Cálculo matemático integrado: si la query es una expresión
      numérica válida (`2 + 2`, `sqrt(16)`), mostrar el resultado en la primera
      posición. Usar `math.js` limitado a expresiones seguras (sin `eval`).

### OS-7.2 Backend: búsqueda de archivos

- [ ] **OS-7.2.1** Endpoint `GET /api/v1/fs/search?q=<query>&path=<root>&maxResults=20` —
      búsqueda recursiva con `fast-glob`. Timeout 3s; devuelve parciales si se
      supera. Validación Zod del query param. Respeta `assertSafePath`.
- [ ] **OS-7.2.2** Caché LRU de resultados (TTL 30s) para queries idénticas.

---

## Fase OS-8 — Espacios virtuales / Mission Control 🆕

**Objetivo:** múltiples escritorios virtuales (Spaces), como macOS o GNOME.

> **Dependencia:** requiere OS-3.4 (Mission Control básico).

- [ ] **OS-8.1** Store `spaces.store.ts` — lista de `Space[]` `{ id, name, windows: WindowId[] }`.
      Mínimo 1 espacio, máximo 9.
- [ ] **OS-8.2** Indicador de espacios en la `TopBar` — dots o números que muestran
      el espacio activo. Click para cambiar.
- [ ] **OS-8.3** `Ctrl + 1-9` para cambiar de espacio. `Ctrl + →/←` para espacio
      anterior/siguiente. Animación de slide horizontal al cambiar.
- [ ] **OS-8.4** Cada ventana pertenece a un espacio. Al cambiar de espacio, solo se
      muestran las ventanas de ese espacio. Las ventanas marcadas como "en todos
      los espacios" siempre visibles (opción en menú contextual).
- [ ] **OS-8.5** Añadir / eliminar espacios desde Mission Control. Arrastrar una
      ventana entre espacios en la vista Mission Control.
- [ ] **OS-8.6** Opción "Asignar app siempre a este espacio" en el menú del dock.
      Se persiste en el store.

---

## Fase OS-9 — Sistema de sonido y feedback háptico 🆕

**Objetivo:** sonidos de sistema opcionales que refuerzan la identidad sci-fi del producto.

> Todo sonido es opt-in y respeta `prefers-reduced-motion` (silencio total si la
> preferencia está activa). Configurable desde Settings.

- [ ] **OS-9.1** Store `audioSettings.store.ts`: `{ enabled, volume, theme }`.
      Theme inicial: `'nubix-sci-fi'`.
- [ ] **OS-9.2** Sonidos de sistema incluidos (formato `.ogg` + `.mp3` fallback,
      < 50KB total comprimido):
      - Boot (arranque del sistema).
      - Abrir ventana / cerrar ventana.
      - Minimizar / restaurar.
      - Notificación (3 variantes: info, warning, error).
      - Click en el dock.
      - Vaciar papelera.
      - Alerta de sistema.
- [ ] **OS-9.3** `useSystemAudio()` hook — `play(soundId: SoundId)` que gestiona
      Web Audio API con `AudioContext` lazy-inicializado (evita autoplay policy).
- [ ] **OS-9.4** Terminal tecleando: sonido de "click" de teclado retro opcional
      (off por defecto, activable en Settings). Un sonido por keypress en
      `TerminalApp`.
- [ ] **OS-9.5** Panel de configuración de audio en Settings: volumen, habilitación
      por categoría, previsualización.

---

## Fase OS-10 — Pantalla de bloqueo y salvapantallas 🆕

**Objetivo:** seguridad de sesión y comportamiento de OS cuando el usuario está inactivo.

### OS-10.1 Salvapantallas

- [ ] **OS-10.1.1** Detección de inactividad: hook `useIdleDetector(timeout)` que
      escucha `mousemove`, `keydown`, `click`. Tras N minutos de inactividad
      (configurable en Settings, por defecto 10 min) activa el salvapantallas.
- [ ] **OS-10.1.2** Componente `ScreenSaver.tsx` — overlay de pantalla completa.
      Variantes (seleccionables en Settings):
      - **Reloj flotante** — reloj grande sci-fi que se desplaza lentamente.
      - **Partículas** — simulación de partículas con Canvas 2D.
      - **Matrix rain** — lluvia de caracteres estilo Matrix.
      - **Blank** — pantalla negra.
- [ ] **OS-10.1.3** Cualquier input (mouse, teclado) desactiva el salvapantallas.

### OS-10.2 Pantalla de bloqueo

- [ ] **OS-10.2.1** Opción en Settings: "Bloquear pantalla al iniciar el salvapantallas"
      (off por defecto, on recomendado en producción).
- [ ] **OS-10.2.2** Cuando está activo, el salvapantallas se convierte en pantalla de
      bloqueo: cualquier input muestra el `LoginScreen` existente en overlay.
      La sesión backend sigue activa (no cierra la sesión).
- [ ] **OS-10.2.3** Atajo manual `Meta + L` o botón en `UserMenu` para bloquear
      inmediatamente.
- [ ] **OS-10.2.4** Timeout de bloqueo configurable independientemente del salvapantallas.

---

## Fase OS-11 — App Store interno y plugins UI 🆕

**Objetivo:** combinar el sistema de plugins del backend (Fase 12) con una interfaz
de usuario para instalar, gestionar y desinstalar apps/plugins desde dentro del OS.

> **Dependencia:** requiere Fase 12 (backend plugin system) para instalación real.
> La UI puede construirse antes con plugins estáticos.

- [ ] **OS-11.1** Nueva app `AppStoreApp.tsx` — lista de plugins disponibles con
      nombre, autor, descripción, versión, capturas de pantalla (texto + icon).
- [ ] **OS-11.2** Estado por plugin: `available / installing / installed / error`.
      Instalación llama a `POST /api/v1/plugins/install { name }`.
- [ ] **OS-11.3** "Mis apps instaladas" — sección de gestión: actualizar, desinstalar,
      habilitar/deshabilitar sin eliminar.
- [ ] **OS-11.4** Las apps instaladas desde el store aparecen automáticamente en
      el lanzador de apps (OS-1.2) y pueden añadirse al dock.
- [ ] **OS-11.5** Plugins UI de referencia incluidos en el repo:
      - `weather-widget` — widget de escritorio con clima (API pública).
      - `sticky-notes` — notas adhesivas en el escritorio.
      - `pomodoro` — timer Pomodoro como app de dock.

---

## Mapa de dependencias entre fases OS

```
OS-1 (Dock + Launcher)
  └─ prerequisito para → OS-2.1 (Drag al dock desde escritorio)
  └─ prerequisito para → OS-5.2.2 (Papelera en dock)
  └─ prerequisito para → OS-11.4 (Apps del store en lanzador)

OS-2 (Escritorio + Menú contextual)
  └─ prerequisito para → OS-5.3 (Drag de archivos al escritorio)

OS-3 (Window manager avanzado)
  └─ prerequisito para → OS-8 (Espacios virtuales)
  └─ OS-3.4 prerequisito para → OS-8.5 (Drag entre espacios)

OS-4 (TopBar + Notificaciones)
  └─ prerequisito para → OS-8.2 (Indicador de espacios en TopBar)

OS-5 (Papelera)
  └─ prerequisito para → OS-6.3.3 (Mover imagen a papelera desde viewer)

OS-6 (Asociaciones + Quick Look)
  └─ prerequisito para → OS-7.1.3 (Archivos en Spotlight con preview)

OS-7 (Spotlight)
  └─ independiente; mejora todo

OS-9 (Audio)
  └─ independiente; enhances todo

OS-10 (Lock Screen)
  └─ prerequisito: OS-1.1.6 → OS-10.2.3 (botón en UserMenu)
```

---

## Backlog de ideas / fase futura sin determinar

> Ideas recogidas pero sin fase asignada. No implementar hasta planificación formal.

- **Escritura colaborativa** — múltiples usuarios en el mismo `EditorApp` con CRDT (Yjs).
- **App de correo** — cliente IMAP/SMTP ligero integrado en el OS.
- **App de calendario** — con CalDAV opcional o almacenamiento local.
- **Copiar/pegar entre apps** — clipboard compartido entre instancias de apps
  (e.g., copiar texto de FilesApp, pegar en EditorApp).
- **Grabación de pantalla** — `MediaRecorder` API, guarda en FilesApp.
- **Modo presentación** — oculta dock y TopBar, expande ventana activa.
- **Gestos trackpad** — swipe horizontal para cambiar espacio, pinch para Mission Control.
- **Accesibilidad avanzada** — modo alto contraste, fuente grande, lector de pantalla via `aria-live`.
- **Localización i18n** — soporte ES/EN/FR como mínimo. `i18next` + archivos JSON.
- **nubixOS para tablets** — layout adaptado a pantalla táctil < 1280px.
- **Sincronización de configuración** entre hosts (temas, dock, wallpaper).
