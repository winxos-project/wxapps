# Gestión de archivos con JarWinX Files

> **Relacionado**: [apps/jarwinx-files.md](../apps/jarwinx-files.md) (referencia completa)

---

## 1. Abrir JarWinX Files

- `Win+E` — Atajo directo.
- Menú Inicio → JarWinX Files.
- Clic en el ícono 📁 de la barra de tareas.
- Escritorio → doble click en "Este PC".

---

## 2. Navegar por tus archivos

### Panel de favoritos (izquierda)

| Acceso rápido | Dónde está |
| --- | --- |
| Escritorio | Archivos del escritorio |
| Descargas | `C:\Users\TuNombre\Downloads` |
| Documentos | `C:\Users\TuNombre\Documents` |
| Imágenes | `C:\Users\TuNombre\Pictures` |
| Música | `C:\Users\TuNombre\Music` |
| Vídeos | `C:\Users\TuNombre\Videos` |

### Este PC

Acceso a tus unidades de disco: `C:\` (sistema), `D:\` (datos, si tienes), pendrives USB.

### Linux (POSIX)

Acceso a la raíz del sistema Linux. Solo para usuarios avanzados. Carpetas importantes: `/home/tuusuario`, `/etc`.

---

## 3. Operaciones cotidianas

### Crear una carpeta nueva

1. Navega al lugar donde quieres crearla.
2. `Ctrl+Shift+N` o clic derecho → "Nueva carpeta".
3. Escribe el nombre y pulsa `Enter`.

### Copiar y mover archivos

**Copiar a otra carpeta:**
1. Selecciona el archivo/carpeta.
2. `Ctrl+C`.
3. Navega a la carpeta destino.
4. `Ctrl+V`.

**Mover a otra carpeta (cortar/pegar):**
1. Selecciona el archivo/carpeta.
2. `Ctrl+X`.
3. Navega a la carpeta destino.
4. `Ctrl+V`.

**Arrastrar y soltar:**
- Arrastrar entre el panel izquierdo y el panel de contenido.
- Por defecto: **mueve** (dentro del mismo disco) o **copia** (entre discos distintos).
- Mantener `Ctrl` mientras arrastras = siempre copia.

### Renombrar

Selecciona el archivo → `F2` → escribe el nuevo nombre → `Enter`.

### Eliminar

| Acción | Resultado |
| --- | --- |
| `Supr` | Envía a la Papelera (recuperable) |
| `Shift+Supr` | Elimina permanentemente (⚠️ no recuperable) |

Para recuperar un archivo borrado: doble click en "Papelera" en el escritorio → clic derecho en el archivo → "Restaurar".

---

## 4. Buscar archivos

`Ctrl+F` desde JarWinX Files o directamente desde el Menú Inicio.

### Búsqueda básica

- Escribe el nombre o parte del nombre.
- Comodines: `informe*.docx` (todos los informes .docx), `foto_202?.jpg`.

### Filtros

- **Fecha**: Hoy / Esta semana / Este mes / Personalizado.
- **Tipo**: Documentos / Imágenes / Vídeos / Música / Carpetas.
- **Tamaño**: Pequeño (<1MB) / Medio (1-100MB) / Grande (>100MB).

---

## 5. Selección múltiple

| Acción | Cómo |
| --- | --- |
| Seleccionar varios sueltos | `Ctrl+Click` en cada uno |
| Seleccionar rango | Click en el primero, `Shift+Click` en el último |
| Seleccionar todos | `Ctrl+A` |
| Invertir selección | Editar → Invertir selección |

---

## 6. Compartir archivos en la red

Clic derecho en carpeta → "Compartir":
- **Compartir con usuarios del equipo**: visibilidad para otras cuentas locales.
- **Compartir en red (SMB)**: accesible desde otros dispositivos con `\\NombrePC\NombreCarpeta`.

---

## 7. Propiedades de archivos y carpetas

`Alt+Enter` o clic derecho → Propiedades:

- **General**: nombre, tipo, ubicación, tamaño, fechas.
- **Seguridad**: permisos de usuario/grupo (lectura, escritura, ejecución).
- **Detalles**: metadatos (para imágenes: resolución, cámara; para música: álbum, artista).

---

## 8. Consejos y trucos

- **Vista previa rápida**: selecciona un archivo y pulsa `Espacio` para previsualizar sin abrirlo.
- **Pestaña doble** (`Ctrl+E`): divide la ventana en dos paneles para trabajar con dos ubicaciones a la vez.
- **Barra de dirección como terminal**: click en la barra de dirección, escribe una ruta y pulsa `Enter` para navegar directamente (ej: `C:\Windows\System32`).
- **Abrir en winx-terminal**: clic derecho en carpeta → "Abrir en winx-terminal" abre la terminal en esa ubicación.
