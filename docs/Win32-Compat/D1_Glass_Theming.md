# D1 — Theming Glass nativo de apps Win32

**Fase de diferenciación · Capa 4 (ventanas + GDI)** · Habilitada por hito **M2**
Dependencias: compositor Wayland (Tier 2), Glass Design System, `@winxos/ui`.

---

## 1. Problema

Wine renderiza las apps Win32 con su propio aspecto "Windows clásico" porque su objetivo es ser invisible *como Windows*, no integrarse en el escritorio anfitrión. El resultado: una app de 2008 corriendo en un escritorio moderno se ve como un injerto — bordes equivocados, fuentes equivocadas, sin dark mode, HiDPI roto, sombras incoherentes.

WinXOS tiene el objetivo opuesto: que una app Win32 antigua **parezca nativa del escritorio Glass**. Esto es puramente diferenciador — Wine no lo hace porque no es su misión.

## 2. Objetivo

Que una aplicación Win32 arbitraria, sin recompilar y sin conocimiento de WinXOS, se renderice con:

- **Chrome Glass:** barra de título, bordes, botones de ventana y sombras del Glass Design System, no los de Windows.
- **HiDPI correcto:** escalado por monitor, sin texto borroso ni controles diminutos.
- **Dark mode coherente:** que respete el tema del sistema incluso si la app no soporta dark mode nativamente.
- **Integración con el compositor:** animaciones, snapping, workspaces y efectos del compositor Wayland aplicados a la ventana Win32 como a cualquier ventana nativa.

## 3. Arquitectura

### 3.1 Separar chrome de cliente

La clave es que el **área cliente** (lo que dibuja la app con GDI/GDI+) y el **chrome no-cliente** (título, bordes) se tratan por separado:

- **Chrome (no-cliente):** WinXOS intercepta los mensajes `WM_NCPAINT`, `WM_NCCALCSIZE`, `WM_NCHITTEST` y **no deja que la app dibuje su propio marco**. En su lugar, el compositor envuelve la superficie cliente en una decoración Glass nativa (server-side decoration). Esto es lo que ya hace el compositor con apps Wayland nativas; aquí se extiende a las ventanas X11/Win32 traducidas.
- **Área cliente:** se mapea la superficie GDI de la app a un buffer que el compositor compone. Aquí no se reescribe el contenido de la app; se respeta su dibujo.

### 3.2 HiDPI

Tres estrategias por orden de calidad:

1. **DPI-aware nativo:** si la app declara DPI-awareness en su manifest (capa 2), se le reporta el DPI real y dibuja nítida. Ideal.
2. **Escalado por GDI:** interceptar las llamadas GDI de medición de fuentes/controles y aplicar factor de escala antes del raster.
3. **Upscaling del compositor:** último recurso — la app dibuja a 96 DPI y el compositor escala el bitmap (con algo de borrosidad, pero usable). Degradación elegante.

### 3.3 Dark mode forzado

Para apps que no soportan dark mode:

- **Vía tema GDI:** interceptar `GetSysColor`/`GetSysColorBrush` y los colores de `comctl32`/`uxtheme` para devolver la paleta Glass oscura. Funciona bien con apps que usan colores de sistema; falla con apps que hardcodean colores.
- **Vía post-proceso (opcional, experimental):** un shader de inversión inteligente en el compositor para apps incorregibles. Riesgoso (colores raros), reservar como opt-in por app.

## 4. Componentes a registrar (catálogo)

Antes de desarrollo, registrar en `10_Catalogo_Servicios.md`:

- `winxos-win32-decorator` — servicio de decoración server-side para ventanas Win32.
- `@winxos/uxtheme-shim` — shim de `uxtheme`/`GetSysColor` que inyecta la paleta Glass.
- `winxos-dpi-bridge` — puente de DPI-awareness entre manifest PE y compositor.

## 5. Criterios de aceptación

- [ ] Una app GUI clásica (p. ej. un editor Win32 estándar) muestra barra de título Glass, no de Windows.
- [ ] La misma app se ve nítida en un monitor HiDPI (sin upscaling borroso si declara DPI-awareness).
- [ ] Al cambiar el sistema a dark mode, la app sigue el tema sin reiniciarse (al menos vía colores de sistema).
- [ ] Snapping y workspaces del compositor funcionan sobre la ventana Win32.

## 6. Riesgos

- **Apps que dibujan su propio chrome (owner-drawn / custom frames):** Chrome, Electron-like, apps con `DwmExtendFrameIntoClientArea`. Necesitan detección y un modo "respetar chrome propio". No todas las apps se pueden Glass-ificar; documentar la lista de patrones no soportados.
- **Coste/beneficio:** D1 es cosmético. Importante para la *percepción* de calidad, pero no es el núcleo (ese es D2). Degradación elegante: si D1 falla en una app, esa app simplemente se ve "estilo Wine" — no se rompe.

## 7. Relación con otras fases

D1 hace que las apps legacy *parezcan* nativas. D2 hace que sean *operables por IA*. Juntas producen la afirmación completa: apps de Windows de siempre, más bonitas y controlables por IA de lo que nunca fueron en Windows.
