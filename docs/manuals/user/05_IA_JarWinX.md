# JarWinX — El asistente IA de WinX

> **Relacionado**: [apps/jarwinx-shell.md](../apps/jarwinx-shell.md) (referencia completa)

JarWinX es el asistente de inteligencia artificial integrado en WinX. Es completamente **local**: nunca envía datos a Internet. Usa modelos de lenguaje instalados en tu propio equipo, ejecutados por **winx-models** (runtime llama.cpp con API compatible Ollama en `http://127.0.0.1:11434`).

---

## 1. ¿Cómo acceder a JarWinX?

### En la terminal (recomendado)

Abre winx-terminal y pulsa `Ctrl+Shift+A`. Se abre el panel JarWinX a la derecha.

### Como comando

```
jarwinx-shell ask "¿Cuánta memoria libre hay en el sistema?"
jarwinx-shell do "Crea una carpeta Proyectos en el Escritorio"
jarwinx-shell chat
```

### Por voz (si WinX Speech está activo)

Di "**Oye JarWinX**" (palabra de activación) → espera el pitido → habla tu pregunta.

---

## 2. Modos de JarWinX

| Modo | Para qué | Ejemplo |
| --- | --- | --- |
| **ask** | Preguntar sin hacer nada | "¿Qué versión de WinX tengo?" |
| **do** | Ejecutar una tarea en el sistema | "Mueve las fotos de mayo a Archivo/2025" |
| **code** | Generar código | "Escribe un script que liste los 10 archivos más grandes" |
| **chat** | Conversación libre | "Explícame qué es un kernel" |

---

## 3. Qué puede hacer JarWinX

JarWinX puede ayudarte con tareas de sistema a través de las 43 herramientas MCP del AKI (v1.2):

### Archivos y carpetas
- "Lista todos los archivos .pdf de Documentos"
- "Crea una carpeta nueva llamada Proyectos en el Escritorio"
- "Mueve todas las fotos de este mes a Imágenes/Agosto"
- "¿Cuánto espacio ocupa la carpeta Downloads?"

### Procesos y sistema
- "¿Qué procesos están usando más CPU ahora mismo?"
- "Cierra Firefox"
- "¿Qué servicios están ejecutándose?"

### Información del sistema
- "¿Cuánta RAM libre hay?"
- "¿Qué versión de WinX tengo?"
- "¿Cuánto espacio libre queda en C:\"

### Paquetes y apps
- "¿Qué apps tengo instaladas?"
- "Instala VSCodium" *(requiere confirmación)*

---

## 4. JarWinX siempre te pide permiso

Para acciones que **modifican** tu sistema (mover archivos, instalar programas, cerrar apps), JarWinX **siempre muestra una confirmación** antes de ejecutar:

```
📁 Acción propuesta:
   Mover 15 archivos .tmp de C:\Temp a la Papelera

   [✅ Confirmar]  [❌ Cancelar]  [Ver lista completa]
```

Puedes revisar exactamente lo que se va a hacer antes de aceptar.

---

## 5. Dar contexto a JarWinX

Puedes arrastrar archivos al panel de JarWinX para que los use como contexto:

1. Selecciona un archivo en JarWinX Files.
2. Arrástralo al panel de JarWinX en la terminal.
3. Haz tu pregunta: "Resume este documento" / "¿De qué trata este contrato?"

---

## 6. Comandos de voz (WinX Speech)

Si tienes WinX Speech activo (WinX Settings → Servicios → WinX Speech):

```
"Oye JarWinX, ¿qué archivos he modificado hoy?"
"Oye JarWinX, abre JarWinX Files"
"Oye JarWinX, pon el volumen al 50%"
```

La transcripción de voz usa **whisper.cpp** local — tu voz no sale del equipo.

La síntesis de voz (TTS) funciona **out-of-box desde el primer arranque** gracias a **espeak-ng**, sin necesidad de descargar ningún modelo. Si quieres voces neuronales de mayor calidad, las voces **Piper** son una descarga opcional.

---

## 7. JarWinX en otras apps

### JarWinX Files

Clic derecho en un archivo → "Preguntar a JarWinX" → pregunta algo sobre ese archivo.

### JarWinX Meet

En reuniones: transcripción automática + resumen al finalizar. Ver [apps/jarwinx-meet.md](../apps/jarwinx-meet.md).

### WinX Task Manager (pestaña IA)

Monitorización en tiempo real de lo que JarWinX está haciendo: herramientas usadas, velocidad de respuesta, modelos cargados.

---

## 8. Configurar el modelo IA

WinX Settings (`Win+I`) → IA y MCP → JarWinX Shell:

| Ajuste | Descripción |
| --- | --- |
| Modelo activo | Qué modelo de **winx-models** usa JarWinX |
| Velocidad vs precisión | Temperatura del modelo (0=preciso, 1=creativo) |
| Idioma de respuesta | Español / Inglés / Automático |
| Historial | Borrar conversaciones guardadas |

Los modelos se ejecutan con **winx-models**: un servidor local basado en llama.cpp (`winx-llama-server`) que expone una **API compatible con Ollama en `http://127.0.0.1:11434`**.

### Modelos incluidos en WinX (horneados en la ISO)

WinX viene con un catálogo de modelos **Apache-2.0 ya instalados** — no requieren descarga inicial, se copian a disco durante la instalación:

| Modelo | Tamaño | Uso |
| --- | --- | --- |
| **Qwen2.5 0.5B** | ~469 MB | Modelo ligero para equipos con poca RAM |
| **Qwen2.5 1.5B** | ~1066 MB | Por defecto (drafting) |

El comando `winx-models default` elige automáticamente el modelo más grande que cabe en tu RAM (selección **RAM-consciente**). Al ser modelos ligeros (0.5B / 1.5B), no necesitas 4–8 GB de RAM por modelo como en runtimes anteriores.

El **dashboard IA** muestra el catálogo completo y permite descargar más modelos.

### Gestionar y descargar modelos

Abre winx-terminal y ejecuta:

```bash
winx-models list              # Ver modelos instalados
winx-models pull <modelo>     # Descargar un modelo adicional del catálogo
winx-models default           # Elegir el mayor modelo que cabe en la RAM
```

---

## 9. Autoaprendizaje supervisado (opt-in)

El chat de **JarWinX Intelligence** usa ahora un **LLM real** (winx-models), no solo respuestas AIML predefinidas.

Además, JarWinX puede aprender de lo que no sabe contestar mediante **autoaprendizaje supervisado**:

- Cuando el sistema está **en reposo**, JarWinX Shell redacta **borradores** de nuevas categorías AIML (usando el LLM local + RAG) para las preguntas que no supo responder.
- **Nada se aplica automáticamente** (ADR-0092 §8.3): cada borrador requiere **aprobación humana**.
- Revisas y apruebas los borradores en la vista **LearningReview** de JarWinX Intelligence.
- La barra superior muestra un aviso (**LearningAlert**) con el número de validaciones pendientes.

Esta función está **desactivada por defecto**. Para activarla:

**Ajustes ▸ JarWinX ▸ Autoaprendizaje** (opt-in).

Todo el proceso es **100% local**: los borradores se generan en tu equipo y nada sale a Internet.

---

## 10. Privacidad del asistente IA

- Toda inferencia es **100% local** — ningún dato llega a servidores externos. Los modelos se ejecutan con **winx-models** (runtime llama.cpp con API compatible Ollama en `:11434`).
- El **registro de auditoría AKI** guarda cada acción que JarWinX realiza en el sistema. Puedes verlo en WinX Settings → IA y MCP → Registro de auditoría.
- Puedes revocar permisos específicos de JarWinX en cualquier momento: WinX Settings → IA y MCP → AKI Permisos por agente.
