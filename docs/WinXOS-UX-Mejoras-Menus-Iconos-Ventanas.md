# WinXOS — Mejoras UX: Menús, Iconos y Sistema de Ventanas

**Versión:** rc12 → v1.1 target  
**Fecha:** 2026-06-25  
**Estado:** Especificación de mejoras pendientes  
**Fuentes:** WinXOS-Manual_es.md · AUDIT-documentacion-2026-06-24.md · Catálogo de Apps  
**Stack de referencia:** React 18 + MUI v6 + TypeScript + wlroots 0.20 + SceneFX 0.5

---

## Resumen ejecutivo

Las aplicaciones actuales de WinXOS (rc12) presentan tres carencias estructurales:

1. **Sin menús de aplicación** — Ninguna app implementa la barra Archivo / Edición / Ver / Herramientas / Ventana / Ayuda estándar.
2. **Sin iconos en acciones** — Los botones usan texto plano. FontAwesome Regular (FA6 Free) está disponible vía npm pero no se usa sistemáticamente.
3. **Ventanas sin bordes redimensionables** — El compositor (wlroots 0.20 + SceneFX 0.5) soporta decoraciones de servidor (XDG Decoration Protocol), pero las apps React no implementan xdg-toplevel resize handles.

---

## PARTE 1 — Sistema de Ventanas (transversal)

### Problema: ventanas sin bordes redimensionables

**Causa técnica:** Las apps React/winx-jr no implementan el protocolo xdg-toplevel con resize_edge. El compositor wlroots 0.20 soporta el protocolo, pero no se solicita desde las apps.

**Solución — Capa A: Compositor (wlroots / SceneFX)**

```c
// server_decoration.c — habilitar SSD con bordes redimensionables
static void handle_xdg_toplevel_request_resize(...) {
    // Activar cursor de resize por borde (N/NE/E/SE/S/SW/W/NW)
    wlr_xdg_toplevel_send_configure(...);
}
// Resize cursor map:
static const struct wlr_cursor_resize_map RESIZE_CURSORS[] = {
    { WLR_EDGE_TOP,    "n-resize"  },
    { WLR_EDGE_BOTTOM, "s-resize"  },
    { WLR_EDGE_LEFT,   "w-resize"  },
    { WLR_EDGE_RIGHT,  "e-resize"  },
    { WLR_EDGE_TOP    | WLR_EDGE_LEFT,  "nw-resize" },
    { WLR_EDGE_TOP    | WLR_EDGE_RIGHT, "ne-resize" },
    { WLR_EDGE_BOTTOM | WLR_EDGE_LEFT,  "sw-resize" },
    { WLR_EDGE_BOTTOM | WLR_EDGE_RIGHT, "se-resize" },
};
```

**Solución — Capa B: WinX Window Manager (winx-wm)**
Activar SSD sobre todas las ventanas TOPLEVEL con borde 4px en lados, 8px en esquinas (hit-test de resize). Tema Glass: border-radius 8px.

**Especificación visual del borde:**

```
┌──────────────────────────────────────────────────────────────────┐
│  8px corner  [fa-minus] [fa-expand] [fa-xmark]  Título  8px     │
│  4px ←                  CONTENIDO APP                  → 4px   │
│  8px corner                                    8px corner       │
└──────────────────────────────────────────────────────────────────┘
```

**Colores Glass (ADR-0056):**

- Borde activo: rgba(255,255,255,0.15) + backdrop-filter blur(12px)
- Borde inactivo: rgba(255,255,255,0.06)
- Handle resize hover: rgba(255,255,255,0.25) + cursor change

### Barra de título con FA — componente compartido

```tsx
// winx-titlebar.tsx
export function WinXTitlebar({ title, icon, onMinimize, onMaximize, onClose, isMaximized }) {
  return (
    <div className="winx-titlebar" data-tauri-drag-region>
      {icon && <FontAwesomeIcon icon={icon} />}
      <span>{title}</span>
      <div className="window-controls">
        <button onClick={onMinimize} title="Minimizar">
          <FontAwesomeIcon icon={faMinus} />
        </button>
        <button onClick={onMaximize} title={isMaximized ? "Restaurar" : "Maximizar"}>
          <FontAwesomeIcon icon={isMaximized ? faCompress : faExpand} />
        </button>
        <button onClick={onClose} title="Cerrar">
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>
    </div>
  );
}
```

### Tamaños mínimos por tipo de app

| Tipo                            | Ancho mínimo | Alto mínimo |
| ------------------------------- | ------------ | ----------- |
| Applet (Calc, Color Picker)     | 280px        | 360px       |
| App media (Notes, Calendar)     | 480px        | 360px       |
| App compleja (Files, Settings)  | 640px        | 480px       |
| App fullscreen (System Monitor) | 800px        | 600px       |
| IDE / Dev tools                 | 1024px       | 600px       |

---

## PARTE 2 — Sistema de Menús (transversal)

### Componente WinXMenuBar compartido

```tsx
// winx-menubar.tsx — basado en MUI Menu + MenuItem
interface MenuBarItem { label: string; items: MenuItem[]; }
interface MenuItem {
  label: string;
  icon?: IconDefinition;    // FA6
  shortcut?: string;        // "Ctrl+S"
  divider?: boolean;
  disabled?: boolean;
  onClick: () => void;
}
```

**Altura:** 28px. Fuente: Inter 13px. Fondo: rgba(255,255,255,0.04) (Glass sutil).

**Menú Ayuda estándar para TODAS las apps:**

```
Ayuda
├── [fa-circle-question]  Documentación                    F1
├── [fa-keyboard]         Atajos de teclado             Ctrl+/
├── [fa-bug]              Reportar un problema
├── ─────────────────────────────────────────
├── [fa-robot]            Preguntar a JarWinX            Super+J
└── [fa-circle-info]      Acerca de {NombreApp}
```

---

## PARTE 3 — FontAwesome — Integración

### Instalación

```bash
npm install @fortawesome/fontawesome-svg-core
npm install @fortawesome/free-solid-svg-icons
npm install @fortawesome/free-regular-svg-icons
npm install @fortawesome/react-fontawesome
```

### Uso en componentes

```tsx
// Botón con icono + texto
<Button startIcon={<FontAwesomeIcon icon={faFloppyDisk} />}>Guardar</Button>

// Solo icono con tooltip
<Tooltip title="Eliminar">
  <IconButton><FontAwesomeIcon icon={faTrashCan} /></IconButton>
</Tooltip>

// Elemento de menú con icono + atajo
<MenuItem>
  <ListItemIcon><FontAwesomeIcon icon={faCopy} /></ListItemIcon>
  <ListItemText>Copiar</ListItemText>
  <Typography color="text.secondary">Ctrl+C</Typography>
</MenuItem>
```

---

## PARTE 4 — Especificación por Aplicación

---

### 4.1 winx-terminal

**Menú:**

```
Archivo          Edición                 Ver                Herramientas
├── Nueva pestaña ├── Copiar Ctrl+Shift+C ├── Zoom +  Ctrl++ ├── Preferencias
├── Nueva ventana ├── Pegar  Ctrl+Shift+V ├── Zoom -  Ctrl+- ├── Perfiles
├── Cerrar pestaña├── Selec. todo Ctrl+A  ├── Zoom reset     └── [Ayuda std]
└── Salir         ├── Buscar Ctrl+Shift+F ├── Pantalla comp.
                  └── Limpiar Ctrl+L     └── Fuente / Tamaño
```

**Iconos barra de herramientas:**

| Acción        | Icono FA             |
| ------------- | -------------------- |
| Copiar        | `faCopy`             |
| Pegar         | `faPaste`            |
| Buscar        | `faMagnifyingGlass`  |
| Limpiar       | `faArrowsRotate`     |
| Zoom + / -    | `faPlus` / `faMinus` |
| Dividir panel | `faTableColumns`     |
| Nueva pestaña | `faPlus`             |

**Resize:** mínimo 400×300px. Reenvía SIGWINCH al redimensionar.

---

### 4.2 jarwinx-files

**Menú:**

```
Archivo              Edición               Ver             Ir                Herramientas
├── Nueva carpeta     ├── Selec. todo Ctrl+A ├── Iconos       ├── Atrás  Alt+←  ├── Abrir terminal
├── Nueva ventana     ├── Copiar      Ctrl+C ├── Lista        ├── Adelante Alt+→ ├── Comprimir...
├── Propiedades Alt+↵ ├── Cortar      Ctrl+X ├── Detalles     ├── Arriba   Alt+↑ ├── Calcular tamaño
├── Abrir con...      ├── Pegar       Ctrl+V ├── Ocultos      ├── Inicio         └── Permisos...
├── Comprimir...      ├── Renombrar   F2     └── Ordenar por  └── Ruta custom
└── Salir             ├── Eliminar    Supr
                      └── Buscar...   Ctrl+F
```

**Iconos toolbar:**

| Acción         | Icono               |
| -------------- | ------------------- |
| Atrás          | `faArrowLeft`       |
| Adelante       | `faArrowRight`      |
| Subir          | `faArrowUp`         |
| Inicio         | `faHouse`           |
| Nueva carpeta  | `faFolderPlus`      |
| Vista iconos   | `faBorderAll`       |
| Vista lista    | `faList`            |
| Vista detalles | `faTableList`       |
| Buscar         | `faMagnifyingGlass` |
| Propiedades    | `faCircleInfo`      |

**Menú contextual (clic derecho):**

```
[fa-folder-open]  Abrir
[fa-pen]          Renombrar                  F2
[fa-copy]         Copiar                     Ctrl+C
[fa-scissors]     Cortar                     Ctrl+X
[fa-trash-can]    Eliminar                   Supr
──────────────────────────────────────────────────
[fa-file-zipper]  Comprimir...
[fa-file-export]  Extraer aquí
──────────────────────────────────────────────────
[fa-terminal]     Abrir terminal aquí
[fa-circle-info]  Propiedades               Alt+Intro
```

**Barra de estado:**

```
[fa-folder] 3 carpetas, 12 archivos  |  [fa-database] 245 MB  |  [fa-shield] Lectura/escritura
```

**Resize:** mínimo 600×400px. Panel lateral + contenido divididos con divider draggable.

---

### 4.3 winx-notes (propuesta v1.1)

**Menú:**

```
Archivo                  Edición                  Formato           Ver          Herramientas
├── Nuevo          Ctrl+N  ├── Deshacer    Ctrl+Z   ├── Negrita Ctrl+B  ├── Zoom +  ├── Contar palabras
├── Abrir...       Ctrl+O  ├── Rehacer    Ctrl+Y   ├── Cursiva Ctrl+I  ├── Zoom -  ├── Revisar ortografía
├── Abrir reciente   ▶     ├── Cortar     Ctrl+X   ├── Subray. Ctrl+U  ├── Zoom 0  ├── Resumir con IA
├── ───────────────────    ├── Copiar     Ctrl+C   ├── ────────────    ├── ─────   ├── Traducir con IA
├── Guardar        Ctrl+S  ├── Pegar      Ctrl+V   ├── Fuente...       ├── Markdown ├── Plantillas
├── Guardar como   Ctrl+S  ├── Selec. todo Ctrl+A  └── Color texto     └── Vista prev. └── [Ayuda std]
├── Exportar PDF           ├── Buscar...  Ctrl+F
├── Imprimir...    Ctrl+P  └── Reemplazar Ctrl+H
└── Cerrar         Ctrl+W
```

**Iconos toolbar:**

| Grupo        | Iconos FA                                |
| ------------ | ---------------------------------------- |
| Archivo      | `faFile`, `faFolderOpen`, `faFloppyDisk` |
| Portapapeles | `faScissors`, `faCopy`, `faPaste`        |
| Historial    | `faRotateLeft`, `faRotateRight`          |
| Formato      | `faBold`, `faItalic`, `faUnderline`      |
| Buscar       | `faMagnifyingGlass`, `faArrowsLeftRight` |
| IA           | `faRobot`, `faLanguage`                  |

**Barra de estado:**

```
Línea 42, Col 18  |  UTF-8  |  LF  |  1.204 palabras  |  [fa-check-circle] Sin cambios
```

**Resize:** mínimo 480×360px.

---

### 4.4 winx-settings

**Menú:**

```
Ver                            Herramientas               Ayuda
├── Buscar configuración Ctrl+F ├── Exportar configuración  ├── [Ayuda std]
├── Inicio (resumen)           ├── Importar configuración
└── Pantalla completa    F11   └── Restablecer valores pred.
```

**Iconos panel lateral por sección:**

| Sección         | Icono FA         |
| --------------- | ---------------- |
| Apariencia      | `faPalette`      |
| Pantalla        | `faDesktop`      |
| Red             | `faNetworkWired` |
| Audio           | `faVolumeHigh`   |
| Cuentas         | `faUser`         |
| Privacidad      | `faShield`       |
| Actualizaciones | `faArrowsRotate` |
| IA / JarWinX    | `faRobot`        |
| Energía         | `faBolt`         |
| Firewall        | `faFireFlame`    |

**Resize:** mínimo 640×480px. Panel lateral fijo 220px, resto flexible.

---

### 4.5 winx-task-manager

**Menú:**

```
Archivo        Opciones               Ver                    Herramientas
├── Ejecutar... ├── Siempre encima     ├── Actualiz. rápida   ├── Abrir terminal
├── Nueva tarea └── Reducir al minit. ├── Actualiz. normal   └── Administrar servicios
└── Salir                             └── Actualiz. pausada
```

**Pestañas con iconos:**

```tsx
<Tab icon={<FontAwesomeIcon icon={faListCheck} />}    label="Procesos" />
<Tab icon={<FontAwesomeIcon icon={faChartLine} />}    label="Rendimiento" />
<Tab icon={<FontAwesomeIcon icon={faNetworkWired} />} label="Red" />
<Tab icon={<FontAwesomeIcon icon={faRobot} />}        label="IA / winx-models" />
<Tab icon={<FontAwesomeIcon icon={faGears} />}        label="Servicios" />
```

**Toolbar Procesos:** `faStop` (Finalizar), `faPlus` (Nueva tarea), `faMagnifyingGlass` (Buscar), `faArrowsRotate` (Actualizar).

**Resize:** mínimo 640×480px.

---

### 4.6 winx-calc

**Menú:**

```
Ver                                   Edición              Ayuda
├── Básica (actual)                    ├── Copiar resultado  ├── [Ayuda std]
├── Científica              Ctrl+2     └── Pegar
├── Programador             Ctrl+3
├── Conversión de unidades  Ctrl+4
└── Historial               Ctrl+H
```

**Botones con iconos:**

| Botón            | Icono FA            |
| ---------------- | ------------------- |
| Borrar todo (C)  | `faDeleteLeft`      |
| Borrar (CE)      | `faBackspace`       |
| =                | `faEquals`          |
| Historial        | `faClockRotateLeft` |
| Copiar resultado | `faCopy`            |

**Resize:** mínimo 280×420px (básica), expande hasta 480×560px (científica).

---

### 4.7 winx-regedit

**Menú:**

```
Archivo               Edición                       Favoritos     Ayuda
├── Importar .reg      ├── Nuevo ▶ (Clave, Valores)  ├── Añadir    ├── [Ayuda std]
├── Exportar .reg      ├── Permisos...               └── [Lista]   └── Explicar clave
└── Salir              ├── Copiar nombre   Ctrl+C                     con JarWinX
                       ├── Eliminar        Supr
                       ├── Renombrar       F2
                       ├── Buscar...       Ctrl+F
                       └── Buscar sig.     F3
```

**Toolbar:**

| Acción           | Icono FA                           |
| ---------------- | ---------------------------------- |
| Atrás / Adelante | `faChevronLeft` / `faChevronRight` |
| Subir nivel      | `faArrowUp`                        |
| Buscar           | `faMagnifyingGlass`                |
| Favoritos        | `faStar`                           |
| Explicar con IA  | `faRobot`                          |

**Panel lateral JarWinX:** Al seleccionar una clave, panel derecho deslizable con explicación vía ALIAProviderAdapter.

**Resize:** mínimo 700×500px. Panel árbol 280px por defecto, divider redimensionable.

---

### 4.8 winx-screenshot

**Menú:**

```
Archivo                 Herramientas          Ver
├── Nueva captura  F1   ├── Lápiz       P     ├── Cuadrícula
├── Abrir imagen...     ├── Resaltador  H     └── Regla
├── Guardar     Ctrl+S  ├── Flecha      A
├── Copiar      Ctrl+C  ├── Rectángulo  R
└── Salir               ├── Texto       T
                        ├── Blur pixelado B
                        └── OCR — Copiar texto Ctrl+Shift+C
```

**Modos de captura (ToggleButtonGroup):**

| Modo              | Icono FA           |
| ----------------- | ------------------ |
| Rectangular       | `faVectorSquare`   |
| Ventana           | `faWindowMaximize` |
| Pantalla completa | `faDesktop`        |
| Forma libre       | `faPenNib`         |

**Barra de anotaciones:**
`faArrowPointer`, `faPen`, `faHighlighter`, `faArrowRight`, `faSquare`, `faFont`, `faBorderNone` (blur), `faFileAlt` (OCR), `faRotateLeft`, `faRotateRight`

**Resize:** mínimo 480×360px.

---

### 4.9 winx-system-monitor

**Pestañas:**
`faMicrochip` (CPU), `faMemory` (RAM), `faHardDrive` (Disco), `faNetworkWired` (Red), `faBolt` (GPU), `faRobot` (IA/winx-models), `faGears` (Procesos)

**Pestaña IA/winx-models (específica de WinXOS):**

```
Modelo activo: salamandra-7b | Latencia P50: 842ms | Latencia P95: 2.1s
VRAM usada: 4.2/10 GB       | Tokens/seg: 18.4   | Cola: 0 requests
[Gráfica Recharts — latencia últimos 5 minutos]
Modelos instalados:
  ● salamandra-7b-instruct  4.5 GB  [Activo]   [fa-circle-play]
  ○ salamandra-2b-instruct  1.5 GB  [Inactivo] [fa-circle-stop]
  ○ MrBERT-es               0.5 GB  [Inactivo] [fa-circle-stop]
```

**Resize:** mínimo 800×600px.

---

### 4.10 winx-firewall-ui

**Menú:**

```
Archivo                   Reglas                    Ver               Ayuda
├── Importar reglas (.nft) ├── Nueva regla   Ctrl+N  ├── Activas        ├── [Ayuda std]
├── Exportar reglas        ├── Editar        F2      ├── Deshabilitadas
├── Guardar cambios Ctrl+S ├── Activar/Desact. Space └── Todas
└── Salir                  └── Restablecer predeter.
```

**Toolbar:**
`faPlus` (Nueva), `faPen` (Editar), `faTrashCan` (Eliminar), `faToggleOn/Off` (Activar), `faCheck` (Aplicar), `faArrowsRotate` (Recargar)

**Indicador de estado:**

```tsx
<Chip icon={<FontAwesomeIcon icon={faShield} />} label="Firewall activo" color="success" />
```

---

### 4.11 winx-store-gui

**Filtros de categoría con iconos:**
`faGlobe` (Todas), `faBriefcase` (Productividad), `faCode` (Desarrollo), `faFilm` (Multimedia), `faRobot` (IA), `faShield` (Seguridad)

**Botones de estado por app:**

```tsx
// No instalada
<Button startIcon={<FontAwesomeIcon icon={faDownload} />}>Instalar</Button>
// Instalada
<Button startIcon={<FontAwesomeIcon icon={faTrashCan} />} color="error">Desinstalar</Button>
// Actualización disponible
<Button startIcon={<FontAwesomeIcon icon={faArrowsRotate} />} color="warning">Actualizar</Button>
// Badge permisos AKI
<Chip icon={<FontAwesomeIcon icon={faShieldHalved} />} label="2 permisos AKI" />
```

---

## PARTE 5 — Componentes Compartidos

### WinXNotification — iconos por tipo

| Tipo         | Icono FA                | Color   |
| ------------ | ----------------------- | ------- |
| Información  | `faCircleInfo`          | Azul    |
| Éxito        | `faCircleCheck`         | Verde   |
| Advertencia  | `faTriangleExclamation` | Ámbar   |
| Error        | `faCircleXmark`         | Rojo    |
| IA / JarWinX | `faRobot`               | Violeta |

### WinXStatusBar — barra de estado estándar

```tsx
<StatusBar>
  <StatusItem icon={faCircleCheck} text="Listo" />
  <StatusDivider />
  <StatusItem icon={faFont} text="UTF-8" />
  <StatusDivider />
  <StatusItem icon={faCode} text="TypeScript" />
</StatusBar>
```

Altura: 22px, texto 12px.

---

## PARTE 6 — Plan de Implementación

| Fase | Trabajo                                                                                            | Esfuerzo    |
| ---- | -------------------------------------------------------------------------------------------------- | ----------- |
| 1    | Sistema de ventanas — compositor C (resize handles 8 direcciones)                                  | 2 semanas   |
| 2    | FA library + WinXMenuBar + WinXTitlebar + WinXStatusBar en @winxos/ui                              | 1 semana    |
| 3    | Actualizar apps existentes (terminal, files, settings, calc, regedit, screenshot, firewall, store) | 3–4 semanas |
| 4    | Nuevas apps con spec completa: system-monitor, notes, clipboard, quick-launcher                    | paralelo    |

---

## Definition of Done — Criterios de aceptación por app

- [ ] Barra de menú con los ítems relevantes (Archivo / Edición / Ver / Herramientas / Ventana / Ayuda)
- [ ] Menú Ayuda estándar con ítem "Preguntar a JarWinX"
- [ ] Todos los botones de toolbar tienen icono FA + tooltip
- [ ] Todos los ítems de menú con acción tienen icono FA
- [ ] Atajos de teclado alineados a la derecha en los menús
- [ ] Ventana con borde Glass y handles de resize en 8 direcciones
- [ ] Se puede redimensionar arrastrando cualquier borde o esquina
- [ ] Tamaño mínimo implementado
- [ ] Botones minimizar/maximizar/cerrar usan fa-minus/fa-expand/fa-xmark
- [ ] Los diálogos tienen botones con iconos
- [ ] Barra de estado con iconos FA (donde aplique)

---

*Basado en: WinXOS-Manual_es.md · AUDIT-documentacion-2026-06-24.md (rc12, wlroots 0.20 + SceneFX 0.5, React 18 + MUI v6)*  
*Fecha: 2026-06-25*
