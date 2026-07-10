# Guía de inicio — WinX

> **Para**: nuevos usuarios de WinX
> **Versión**: WinX v1.0

---

## 1. Primer arranque

Al encender el equipo por primera vez después de instalar WinX, el sistema arranca automáticamente el **asistente de configuración inicial**.

### Pasos del asistente

1. **Idioma y región**
   - Idioma del sistema (español / inglés u otro si está instalado).
   - Zona horaria y formato de fecha/hora.
   - Disposición del teclado.

2. **Crear cuenta de usuario**
   - Nombre de usuario (solo letras, números y guiones).
   - Contraseña (mínimo 8 caracteres recomendado).
   - Nombre visible (puede contener espacios).

3. **Privacidad**
   - WinX informa que la telemetría está **desactivada permanentemente** y no puede activarse.
   - Opcional: activar localización del cursor de pantalla para accesibilidad.

4. **Conectar red** (opcional en este paso)
   - Wi-Fi o Ethernet.
   - Puede omitirse y configurarse después en WinX Settings → Red.

5. **¡Listo!**
   - El sistema finaliza la configuración y carga el escritorio.

---

## 2. Estructura del escritorio

```
┌─────────────────────────────────────────────────────────────────┐
│                         Escritorio WinX                          │
│                                                                   │
│   [Iconos del Escritorio]                                        │
│   • Este PC                                                       │
│   • Papelera                                                      │
│   • JarWinX Files                                                   │
│                                                                   │
│                                                                   │
│                                                                   │
│                                                                   │
├───┬──────────────────────────────────────────────────────────────┤
│ 🪟 │  [Apps fijadas] [Apps abiertas]      [Systray]  🔔  10:30  │
└───┴──────────────────────────────────────────────────────────────┘
    ↑ Botón Inicio (Menú Inicio / Open-Shell)
```

### Elementos del escritorio

| Elemento | Descripción |
| --- | --- |
| **Escritorio** | Área de trabajo principal. Clic derecho → menú contextual |
| **Barra de tareas** | En la parte inferior. Contiene el botón Inicio, apps abiertas y systray |
| **Botón Inicio** | Abre el Menú Inicio (Open-Shell) |
| **Systray** | Zona inferior derecha: reloj, red, audio, notificaciones, IA |

---

## 3. Menú Inicio

Clic en **🪟** (botón Inicio) o pulsa la tecla `Win`.

```
┌────────────────────────────────────────┐
│ 🔍 Buscar                              │
├────────────────────────────────────────┤
│ [Fijados]                              │
│  ⚙️ Settings   📁 Files  🖥️ Console   │
│  🤖 JarWinX Shell  📄 Notepad  🧮 Calc  │
├────────────────────────────────────────┤
│ [Recientes]                            │
│  📄 informe.docx                       │
│  🖼️ foto.png                          │
├────────────────────────────────────────┤
│  👤 usuario         🔄 ⏻              │
└────────────────────────────────────────┘
```

- **Buscar**: escribe para encontrar cualquier app, archivo o ajuste.
- **Fijados**: apps que colocas aquí para acceso rápido (clic derecho → "Fijar al inicio").
- **Recientes**: últimos archivos abiertos.
- **🔄 / ⏻**: apagar, reiniciar, cerrar sesión, suspender.

---

## 4. Abrir aplicaciones

| Método | Cómo |
| --- | --- |
| Menú Inicio | Buscar la app o ver en la lista |
| Escritorio | Doble click en el icono |
| Barra de tareas | Click en app fijada |
| Tecla Win + buscar | Empieza a escribir el nombre |
| Terminal | `jarwinx-files`, `winxos-settings`, etc. |

---

## 5. Apagar / reiniciar

- `Menú Inicio` → botón ⏻ (esquina inferior derecha).
- `Alt+F4` en el escritorio (sin ventana activa).
- Terminal: `shutdown -h now` / `shutdown -r now`.

---

## 6. Ayuda rápida

| Necesito... | Ir a... |
| --- | --- |
| Cambiar apariencia | WinX Settings → Apariencia |
| Conectarme a la red | WinX Settings → Red |
| Instalar una app | WinX Store o `winxos-pkg install nombre` |
| Gestionar archivos | JarWinX Files (`Win+E`) |
| Abrir terminal | winx-terminal (`Win+`\`) |
| Pedir ayuda a la IA | JarWinX Shell (`Ctrl+Shift+A` en la terminal) |
| Ver lo que usa el sistema | WinX Task Manager (`Ctrl+Shift+Esc`) |
