# WinX Task Manager — Guía de uso

> **Tier**: 2 (desktop esencial)
> **Binario**: `winx-taskmgr`
> **Implementación**: React 18 + MUI v6 + TypeScript (strict) sobre `winx-jr` + WebView WPE (ADR-0032). Versión previa fork ReactOS taskmgr (C++) queda en `apps/winx-taskmgr/upstream/` como referencia.

---

## 1. Abrir WinX Task Manager

- `Ctrl+Shift+Esc` — Atajo directo.
- `Ctrl+Alt+Supr` → "Administrador de tareas".
- Clic derecho en taskbar → "Administrador de tareas".
- Desde terminal: `winx-taskmgr`.

---

## 2. Pestañas

### 2.1 Procesos

Lista de todos los procesos y apps en ejecución con uso en tiempo real de CPU, RAM, Disco y Red.

**Acciones disponibles** (clic derecho sobre un proceso):

| Acción | Descripción |
| --- | --- |
| Finalizar tarea | Kill del proceso (SIGTERM + SIGKILL si no responde) |
| Ir al proceso | Cambiar a esa app en el escritorio |
| Abrir ubicación del archivo | JarWinX Files en el directorio del ejecutable |
| Buscar en línea | Buscar el nombre del proceso (Firefox) |
| Propiedades | Información detallada del ejecutable |

### 2.2 Rendimiento

Gráficas en tiempo real de:

| Recurso | Métricas |
| --- | --- |
| CPU | Uso total + por núcleo, frecuencia, temperatura |
| Memoria | Uso, disponible, comprometida, caché de página |
| Disco | Lectura/escritura MB/s por disco, IOPS |
| Red | Envío/recepción Mbps por interfaz |
| GPU | Uso GPU %, VRAM usada/total, temperatura |

### 2.3 Historial de apps

Uso acumulado de CPU y red por aplicación desde el último reinicio.

### 2.4 Inicio

Lista de programas que inician con WinX (equivalente a `msconfig` Startup). Permite habilitar/deshabilitar el inicio automático.

### 2.5 Usuarios

Sesiones activas en el sistema. Permite desconectar o cerrar sesión de otros usuarios (requiere elevación).

### 2.6 Detalles

Lista técnica de todos los procesos con PID, usuario, prioridad, handles, threads.

**Opciones de columnas** (clic derecho en cabecera):
- PID, Estado, Nombre CPU, Tiempo CPU, Uso de memoria, Uso de paginación, Objetos GDI, Handles, Threads, Priority Base.

### 2.7 Servicios

Lista de servicios del SCM con estado (En ejecución / Detenido / Deshabilitado). Permite iniciar/detener servicios (requiere elevación).

### 2.8 IA (WinX-específico)

Pestaña exclusiva de WinX para monitorizar el subsistema IA:

| Métrica | Descripción |
| --- | --- |
| winx-models — VRAM activa | Memoria de GPU usada por modelos cargados |
| Modelos cargados | Lista de modelos winx-models en memoria |
| Tokens/s | Velocidad de inferencia en tiempo real |
| Agentes MCP activos | Nombre + tools en uso por cada agente AKI |
| Cola AKI | Herramientas pendientes de ejecutar |
| Audit log (últimas 20) | Registro de las últimas acciones IA |

---

## 3. Atajos de la aplicación

| Función | Atajo |
| --- | --- |
| Siempre encima | `Ctrl+T` |
| Minimizar cuando se usa | `Ctrl+M` |
| Actualizar datos | `F5` |
| Velocidad: Alta | `Ctrl+1` |
| Velocidad: Normal | `Ctrl+2` |
| Velocidad: Baja | `Ctrl+3` |
| Velocidad: Pausar | `Ctrl+4` |

---

## 4. Opciones

`Opciones` → Menú:

- **Velocidad de actualización**: Alta (0.5s) / Normal (1s) / Baja (2s) / Pausada.
- **Siempre visible**: mantener encima de otras ventanas.
- **Mostrar íconos en la barra de tareas**: indicador de CPU/RAM en el systray.
- **Al minimizar, mostrar en systray**: solo ícono de actividad en la bandeja.
