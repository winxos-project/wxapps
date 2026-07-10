# Applets del Sistema — Guía de uso

> **Tier**: 2 (desktop esencial)
> **Applets incluidos**: Bloc de notas, Calculadora, Paint, Editor del Registro, WordPad, Mapa de caracteres, Recortes

---

## 1. Bloc de notas (`notepad.exe`)

Editor de texto plano estándar.

| Función | Atajo |
| --- | --- |
| Abrir | `Ctrl+O` |
| Guardar | `Ctrl+S` |
| Guardar como | `Ctrl+Shift+S` |
| Buscar | `Ctrl+F` |
| Buscar y reemplazar | `Ctrl+H` |
| Ir a línea | `Ctrl+G` |
| Zoom +/- | `Ctrl++` / `Ctrl+-` |

**Codificaciones soportadas**: UTF-8 (por defecto), UTF-16 LE/BE, ANSI, UTF-8 con BOM.

Abrir desde terminal:
```
notepad.exe [archivo]
```

---

## 2. Calculadora (`calc.exe`)

Calculadora con múltiples modos:

| Modo | Descripción |
| --- | --- |
| Estándar | Operaciones básicas |
| Científico | Funciones trigonométricas, logaritmos, potencias |
| Programador | HEX/DEC/OCT/BIN, operaciones bit a bit (AND, OR, XOR, NOT, shifts) |
| Conversiones | Longitud, peso, temperatura, moneda (sin red — tasas locales) |

Atajo para abrir: **tecla `=`** en teclados con esa tecla dedicada, o desde Menú Inicio.

---

## 3. Paint (`mspaint.exe`)

Editor de imágenes de mapa de bits.

| Función | Descripción |
| --- | --- |
| Herramientas | Pincel, lápiz, borrador, relleno, texto, formas |
| Recortar/redimensionar | Editar → Cambiar tamaño |
| Selección libre | Para recortar formas irregulares |
| Formatos | BMP, PNG, JPG, GIF, TIFF |

Abrir imagen con Paint:
```
mspaint.exe [imagen.png]
```

---

## 4. Editor del Registro (`regedit.exe`)

> ⚠️ **Solo para usuarios avanzados.** Modificar el registro incorrectamente puede hacer el sistema inestable.

Permite explorar y editar el registro NT de WinX:

### Colmenas (hives) principales

| Hive | Descripción |
| --- | --- |
| `HKEY_LOCAL_MACHINE\SOFTWARE` | Configuración de aplicaciones |
| `HKEY_LOCAL_MACHINE\SYSTEM` | Configuración del sistema |
| `HKEY_CURRENT_USER` | Configuración del usuario actual |
| `HKEY_CLASSES_ROOT` | Asociaciones de archivos y COM |
| `HKEY_USERS` | Perfiles de todos los usuarios |

### Operaciones básicas

- **Crear clave**: Clic derecho en carpeta → "Nueva" → "Clave".
- **Crear valor**: Clic derecho en panel derecho → "Nuevo" → tipo de valor.
- **Exportar rama**: Archivo → Exportar → `.reg`.
- **Importar**: Archivo → Importar, o doble click en archivo `.reg`.

### Búsqueda

`Ctrl+F` — Buscar por nombre de clave, nombre de valor o datos.

```
regedit.exe [/e archivo.reg HKLM\SOFTWARE\MiApp]  # Exportar desde terminal
```

---

## 5. WordPad (`wordpad.exe`)

Editor de texto enriquecido (RTF + DOCX básico).

| Función | Atajo |
| --- | --- |
| Negrita | `Ctrl+B` |
| Cursiva | `Ctrl+I` |
| Subrayado | `Ctrl+U` |
| Alineación | `Ctrl+L/E/R/J` |
| Insertar imagen | Insertar → Imagen |
| Guardar como | `Ctrl+Shift+S` → RTF, DOCX, ODT, TXT |

---

## 6. Mapa de caracteres (`winx-charmap.exe`)

Permite explorar todos los caracteres de cualquier fuente instalada y copiarlos al portapapeles.

- Seleccionar fuente → Doble click en carácter → "Copiar".
- Búsqueda por nombre Unicode (ej: "LATIN SMALL LETTER A WITH TILDE").
- Filtro por bloque Unicode (Latino, Cirílico, CJK, Emoji...).

```
winx-charmap.exe [fuente]
```

---

## 7. Herramienta de recortes (`winx-snipping.exe`)

Captura de pantalla flexible.

| Modo | Descripción |
| --- | --- |
| Rectangular | Selección de área con clic y arrastre |
| Ventana | Captura una ventana completa |
| Pantalla completa | Captura todos los monitores |
| Tiempo libre | Recorte de forma libre a mano |

| Función | Atajo |
| --- | --- |
| Abrir (recorte rectangular) | `Win+Shift+S` |
| Guardar captura | `Ctrl+S` |
| Copiar al portapapeles | `Ctrl+C` |
| Enviar a Paint | `Ctrl+E` |

### Anotaciones

La captura abre en el editor de anotaciones (tinta digital):
- Bolígrafo, resaltador, borrador.
- Añadir texto.
- Guardar como PNG (con anotaciones) o copiar.
