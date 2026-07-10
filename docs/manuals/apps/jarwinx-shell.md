# JarWinX Shell — Guía de uso

> **Tier**: 3 (servicio opcional)
> **Binario**: `jarwinx-shell`
> **Tipo**: IA conversacional con acceso al sistema vía AKI (43 tools MCP, v1.2)

---

## 1. ¿Qué es JarWinX Shell?

JarWinX Shell es el asistente IA de WinX. Basado en un fork de **opencode** (MIT), actúa como agente ReAct (Reasoning + Acting) que puede razonar, planificar y ejecutar acciones en el sistema invocando las 43 tools MCP del AKI.

Toda inferencia es **100% local** — servida por **`winx-models`** (servidor estático llama.cpp
+ shim con API compatible Ollama en `http://127.0.0.1:11434`), con modelos **Qwen2.5 0.5B/1.5B
horneados en la ISO** (Apache-2.0, sin descarga).

---

## 2. Requisitos

- WinX Tier 3 activo (`jarwinx-shell.service` en ejecución).
- `winx-models` activo (`systemctl status winx-models`). **Ya trae modelos horneados**
  (Qwen2.5 0.5B / 1.5B, Apache-2.0) sin necesidad de descarga; `winx-models list` los muestra.
- AKI activo (módulo `aki` cargado): verificar con `svc query aki`.

---

## 3. Modos de uso

### 3.1 Desde winx-terminal (panel lateral)

Pulsar `Ctrl+Shift+A` en winx-terminal abre el panel JarWinX Shell sin salir de la terminal.

### 3.2 Como comando de terminal

```bash
# Modo ask: pregunta sin ejecutar acciones
jarwinx-shell ask "¿Cuánta RAM libre hay?"

# Modo do: ejecuta una tarea (usa tools MCP)
jarwinx-shell do "Crea un backup de ~/Documents en ~/Backups"

# Modo code: genera código y lo abre en VSCodium
jarwinx-shell code "Escribe un script Python que monitorice el uso de CPU"

# Modo chat: conversación interactiva
jarwinx-shell chat
```

### 3.3 Desde WinX Settings → IA

La sección IA de WinX Settings permite configurar y probar JarWinX Shell con interfaz gráfica.

---

## 4. Patrón ReAct

JarWinX Shell razona paso a paso antes de actuar:

```
[Usuario] "Mueve todos los .log de ~/Downloads a ~/Logs"
    │
[JarWinX Shell THINK]
    Necesito: listar archivos .log en ~/Downloads
    Luego: crear ~/Logs si no existe
    Luego: mover cada archivo
    │
[JarWinX Shell ACT]
    → fs.list({ path: "~/Downloads", pattern: "*.log" })
    → fs.mkdir({ path: "~/Logs" })
    → fs.move({ src: "...", dst: "..." }) × N
    │
[JarWinX Shell OBSERVE]
    ✅ Movidos 7 archivos
```

---

## 5. Configuración

El archivo de configuración vive en `~/.config/jarwinx-shell/config.toml`:

```toml
[model]
provider    = "winx-models"     # runtime local llama.cpp, API Ollama en :11434
endpoint    = "http://127.0.0.1:11434"
name        = "auto"            # "auto" = default RAM-consciente (Qwen2.5 1.5B / 0.5B)
temperature = 0.2               # 0.0 = más preciso, 1.0 = más creativo
ctx_size    = 8192              # Tamaño de contexto en tokens

[aki]
socket      = "/run/winx/aki.sock"
timeout_ms  = 30000

[ui]
panel_width = 420               # Píxeles del panel en winx-terminal
theme       = "auto"            # auto | dark | light

[history]
max_entries = 500
path        = "~/.local/share/jarwinx-shell/history.db"
```

---

## 6. Permisos AKI

JarWinX Shell opera por defecto con el **perfil interactivo** del AKI:

| Categoría | Permisos por defecto |
| --- | --- |
| Archivos del usuario | Leer, escribir, mover, borrar (con confirmación) |
| Archivos del sistema | Solo lectura |
| Procesos | Listar, lanzar (con confirmación para kill) |
| Red | Consultar estado; no puede abrir conexiones |
| Registro NT | Solo lectura |
| Servicios | Consultar; start/stop requiere elevación |
| Paquetes | Consultar; install/remove requiere elevación |

Las acciones destructivas (borrar archivos, matar procesos, instalar paquetes) muestran una confirmación al usuario antes de ejecutar.

---

## 7. Modelos (catálogo winx-models)

`winx-models` hornea en la ISO un catálogo pequeño **Apache-2.0 (OSI, sin descarga)**:

| Modelo | Tamaño | RAM aprox. | Rol |
| --- | --- | --- | --- |
| `qwen2.5:0.5b` | ~469 MB | ~1 GB | Equipos con poca RAM |
| `qwen2.5:1.5b` | ~1066 MB | ~2 GB | **Default (drafting)** |

La selección por defecto es **RAM-consciente** (`winx-models default` elige 1.5B o 0.5B según
la RAM disponible). Llama queda excluido (licencia no OSI).

```bash
# Listar modelos disponibles (incluidos los horneados)
winx-models list

# Descargar un modelo adicional (opcional, si se distribuye)
winx-models pull qwen2.5:1.5b

# Fijar / consultar el modelo por defecto (RAM-consciente)
winx-models default

# Cambiar modelo activo en JarWinX Shell
jarwinx-shell config set model.name qwen2.5:0.5b
```

> **Autoaprendizaje supervisado (opt-in).** JarWinX Shell puede redactar borradores de
> categorías AIML en reposo (LLM local + RAG). Está detrás del gate
> `/var/lib/winx/jarwinx.json` `{selfLearning}` (**default OFF**). Ningún borrador se aplica
> sin aprobación humana; los pendientes se cuentan en `presence.pendingApprovals` (badge en
> la topbar) y se revisan en la UI `LearningReview` de Intelligence (ADR-0092 §8.3).

---

## 8. Comandos de gestión

```bash
jarwinx-shell --version           # Versión
jarwinx-shell --help              # Ayuda completa
jarwinx-shell config show         # Ver configuración activa
jarwinx-shell config set KEY VAL  # Cambiar un valor
jarwinx-shell history             # Ver historial de conversaciones
jarwinx-shell history clear       # Borrar historial
jarwinx-shell aki tools           # Listar las 43 tools MCP disponibles
```

---

## 9. Resolución de problemas

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `error: AKI socket not found` | Módulo AKI no cargado | `svc start aki` |
| `error: winx-models not running` | Runtime detenido | `systemctl status winx-models` / `systemctl start winx-models` |
| `Timeout after 30s` | Modelo muy grande para la RAM | Usar modelo más pequeño (`qwen2.5:0.5b`) |
| Respuesta en inglés | Modelo sin instrucción de idioma | Añadir en config: `system_prompt = "Responde siempre en español."` |
