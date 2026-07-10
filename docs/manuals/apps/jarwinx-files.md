# JarWinX Files — Guía de uso

> **Tier**: 2 (desktop esencial)
> **Binario**: `jarwinx-files`
> **Implementación**: greenfield React 18 + MUI v6 + TypeScript sobre winx-jr (MIT)
> **ADR**: [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)

---

## 1. ¿Qué es JarWinX Files?

JarWinX Files es el explorador de archivos de WinX. Gestiona el espacio de nombres dual del sistema de ficheros WinX: rutas NT (`C:\`, `D:\`) y rutas POSIX (`/home`, `/etc`). El usuario puede navegar ambos espacios sin cambiar de aplicación.

---

## 2. Interfaz

```
┌─────────────────────────────────────────────────────────────┐
│ ← → ↑  📁 C:\Users\usuario\Documents           🔍  ⚙️  □ ✕ │
├─────────────┬───────────────────────────────────────────────┤
│ 📌 Favoritos│ Nombre          Tamaño   Modificado    Tipo   │
│   Escritorio│ 📁 Proyectos                             Dir  │
│   Descargas │ 📁 Imágenes                              Dir  │
│   Documentos│ 📄 notas.txt    4 KB     Hoy 10:22     .txt  │
├─────────────┤ 📄 presupuesto  18 KB    Ayer 16:05    .xlsx │
│ 💻 Este PC  │                                               │
│   C:\       │                                               │
│   D:\       │                                               │
├─────────────┤                                               │
│ 🐧 Linux    │                                               │
│   /home     │                                               │
│   /etc      │                                               │
└─────────────┴───────────────────────────────────────────────┘
```

---

## 3. Navegación

### Barra de dirección

- Escribir una ruta directamente: `C:\Users\usuario` o `/home/usuario`.
- Click en cualquier segmento de la ruta para navegar a él.
- `Alt+←` / `Alt+→` — Atrás / Adelante.
- `Alt+↑` — Subir al directorio padre.

### Panel izquierdo

| Sección | Contenido |
| --- | --- |
| **Favoritos** | Accesos directos anclados por el usuario |
| **Este PC** | Unidades NT: C:\, D:\, unidades de red |
| **Linux** | Raíz del sistema POSIX: /, /home, /etc, /var, ... |
| **Red** | Carpetas compartidas SMB/NFS descubiertas |

---

## 4. Vistas

| Vista | Atajo | Descripción |
| --- | --- | --- |
| Íconos grandes | `Ctrl+1` | Miniaturas 96×96 |
| Íconos medianos | `Ctrl+2` | Miniaturas 48×48 |
| Lista | `Ctrl+3` | Columnas: nombre, tamaño, fecha, tipo |
| Detalles | `Ctrl+4` | Lista + panel de propiedades lateral |

`Ctrl+Shift+H` — Mostrar/ocultar archivos ocultos.

---

## 5. Operaciones básicas

| Operación | Método |
| --- | --- |
| Abrir archivo | Doble click o `Enter` |
| Seleccionar varios | `Shift+Click` (rango) / `Ctrl+Click` (individual) |
| Copiar | `Ctrl+C` |
| Cortar | `Ctrl+X` |
| Pegar | `Ctrl+V` |
| Renombrar | `F2` o click lento en el nombre |
| Eliminar | `Supr` (a la papelera) / `Shift+Supr` (permanente) |
| Nueva carpeta | `Ctrl+Shift+N` |
| Propiedades | `Alt+Enter` |

---

## 6. Búsqueda

`Ctrl+F` abre la barra de búsqueda:

```
🔍 [ *.txt                    ]  [Buscar en subcarpetas ✓]
```

- Soporta comodines: `*.pdf`, `proyecto*`, `informe_202?`.
- Filtros: por fecha (`Hoy`, `Esta semana`, `Este mes`, rango personalizado) y por tamaño.
- Resultados en tiempo real (índice del sistema de ficheros de WinX).

---

## 7. Menú contextual (clic derecho)

```
Abrir
Abrir con ►
Abrir en winx-terminal
───────────────────────
Cortar
Copiar
Pegar acceso directo
───────────────────────
Compartir...
───────────────────────
Renombrar
Eliminar
───────────────────────
🤖 Preguntar a JarWinX...     ← Envía el archivo como contexto a JarWinX Shell
───────────────────────
Propiedades
```

La opción **"Preguntar a JarWinX..."** envía la ruta del archivo seleccionado al contexto de JarWinX Shell para análisis o tareas relacionadas.

---

## 8. Pestaña doble (split view)

`Ctrl+E` divide la ventana en dos paneles de exploración independientes para copiar/mover entre ubicaciones sin ventanas adicionales.

---

## 9. Integración con el espacio de nombres dual

WinX usa un espacio de nombres virtual que mapea las rutas NT a rutas POSIX internas:

| Ruta NT | Ruta POSIX equivalente |
| --- | --- |
| `C:\` | `/winx/c` |
| `C:\Users\usuario` | `/home/usuario` |
| `D:\` | `/winx/d` |

JarWinX Files muestra ambas representaciones. Al navegar vía el árbol "Linux" se accede directamente al VFS POSIX sin pasar por el mapeador NT.

---

## 10. Configuración

`⚙️` (engranaje) → Opciones de JarWinX Files:

- **Extensiones de archivo**: mostrar siempre / nunca / solo conocidas.
- **Archivos del sistema**: ocultar / mostrar con advertencia / mostrar siempre.
- **Thumbnails**: generar para imágenes / vídeos / PDFs.
- **Panel de vista previa**: habilitar/deshabilitar.
- **Ordenación**: sensible a mayúsculas, carpetas primero.
