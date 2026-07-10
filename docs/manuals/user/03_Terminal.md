# La Terminal — winx-terminal

> **Relacionado**: [apps/winx-terminal.md](../apps/winx-terminal.md) (referencia completa)

---

## 1. ¿Para qué sirve la terminal?

La terminal es una forma de comunicarse con el sistema escribiendo comandos de texto. Es más potente que la interfaz gráfica para muchas tareas: gestionar archivos en masa, instalar programas, ver información del sistema, ejecutar scripts.

---

## 2. Abrir winx-terminal

- `` Win+` `` (tecla backtick, bajo el Escape) — Atajo rápido global.
- Menú Inicio → winx-terminal.
- Clic derecho en una carpeta en JarWinX Files → "Abrir en winx-terminal".

La terminal abre en tu carpeta de usuario por defecto (`C:\Users\TuNombre\` o `/home/tuusuario`).

---

## 3. El prompt

El prompt es el texto que aparece al inicio de cada línea, esperando que escribas. Ejemplos:

```
C:\Users\javier>            ← cmd.exe (WinX NT)
javier@winx:~$              ← Bash (Linux/POSIX)
PS C:\Users\javier>         ← PowerShell
```

---

## 4. Comandos básicos

### cmd.exe (Símbolo del sistema WinX)

| Comando | Qué hace |
| --- | --- |
| `dir` | Lista archivos y carpetas |
| `cd NombreCarpeta` | Entrar en una carpeta |
| `cd ..` | Subir al directorio padre |
| `md NuevaCarpeta` | Crear carpeta |
| `del archivo.txt` | Eliminar archivo |
| `copy origen destino` | Copiar archivo |
| `move origen destino` | Mover archivo |
| `cls` | Limpiar la pantalla |
| `exit` | Cerrar la terminal |
| `help` | Listar comandos disponibles |

### Bash (Linux WinX)

| Comando | Qué hace |
| --- | --- |
| `ls` | Lista archivos y carpetas |
| `ls -la` | Lista detallada (incluye ocultos) |
| `cd NombreCarpeta` | Entrar en una carpeta |
| `cd ..` | Subir al directorio padre |
| `mkdir NuevaCarpeta` | Crear carpeta |
| `rm archivo.txt` | Eliminar archivo |
| `cp origen destino` | Copiar archivo |
| `mv origen destino` | Mover/renombrar archivo |
| `cat archivo.txt` | Ver contenido de un archivo |
| `clear` | Limpiar la pantalla |
| `pwd` | Mostrar carpeta actual |
| `man comando` | Ver ayuda de un comando |

---

## 5. Historial de comandos

- Pulsa `↑` / `↓` para navegar por los comandos anteriores.
- `Ctrl+R` — Búsqueda inversa en el historial (Bash).
- Los comandos se guardan entre sesiones.

---

## 6. Autocompletado

Pulsa `Tab` para autocompletar nombres de archivos, carpetas y comandos:

```
cd Doc[Tab]  →  cd Documents\
```

Si hay varias opciones, pulsa `Tab` dos veces para verlas todas.

---

## 7. Copiar y pegar

| Acción | Atajo |
| --- | --- |
| Copiar texto seleccionado | `Ctrl+Shift+C` |
| Pegar | `Ctrl+Shift+V` |

Para seleccionar texto: clic y arrastrar, o `Shift+Flechas`.

---

## 8. Múltiples pestañas

- `Ctrl+Shift+T` — Nueva pestaña (mismo perfil).
- `Ctrl+Shift+W` — Cerrar pestaña actual.
- `Ctrl+Tab` — Cambiar a la siguiente pestaña.
- `Ctrl+Shift+Tab` — Cambiar a la pestaña anterior.

---

## 9. Panel JarWinX Shell (IA en la terminal)

`Ctrl+Shift+A` — Abre/cierra el panel de IA en la parte derecha de la terminal.

Puedes preguntarle al asistente en lenguaje natural y él ejecuta los comandos necesarios:

```
> "Borra todos los archivos .tmp de la carpeta actual"
  → Confirmar acción: rm *.tmp (4 archivos)? [Sí] [No]
```

Ver también: [05_IA_JarWinX.md](05_IA_JarWinX.md).

---

## 10. Cambiar de perfil (shell)

Click en el símbolo `+` con la flecha (▼) junto al botón de nueva pestaña para elegir un perfil distinto:

- **cmd.exe** — Símbolo del sistema WinX.
- **WinX Bash** — Shell Linux/POSIX.
- **PowerShell** — Si está instalado como addon.

---

## 11. Ajustar tamaño de texto

- `Ctrl++` / `Ctrl+-` — Aumentar/reducir tamaño del texto.
- `Ctrl+0` — Restablecer tamaño original.
