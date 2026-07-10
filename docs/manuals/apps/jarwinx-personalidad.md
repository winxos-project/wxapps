# JarWinX — Personalidad Propia

> La inteligencia que vive en tu sistema operativo.

---

## Índice

1. [¿Quién es JarWinX?](#1-quién-es-jarwinx)
2. [Arquitectura de la IA WinX](#2-arquitectura-de-la-ia-winx)
3. [Modos de operación](#3-modos-de-operación)
4. [AKI — Lo que JarWinX puede hacer en tu sistema](#4-aki--lo-que-jarwinx-puede-hacer-en-tu-sistema)
5. [Casos de uso: oficina y productividad](#5-casos-de-uso-oficina-y-productividad)
6. [Casos de uso: investigación](#6-casos-de-uso-investigación)
7. [Casos de uso: laboratorio y desarrollo](#7-casos-de-uso-laboratorio-y-desarrollo)
8. [Casos de uso: trabajo colaborativo y remoto](#8-casos-de-uso-trabajo-colaborativo-y-remoto)
9. [Comandos de referencia rápida](#9-comandos-de-referencia-rápida)
10. [Privacidad garantizada](#10-privacidad-garantizada)
11. [Extensibilidad — MCP y tools personalizadas](#11-extensibilidad--mcp-y-tools-personalizadas)

---

## 1. ¿Quién es JarWinX?

JarWinX es la inteligencia artificial integrada en WinX OS. No es una aplicación que se instala encima del sistema operativo: **es parte del kernel mismo**, con acceso controlado y auditado a los recursos del equipo a través de la interfaz **AKI (AI Kernel Interface)**.

JarWinX tiene personalidad propia:

- **Curioso y proactivo**: no espera a que le pidas exactamente lo que necesitas. Si ve que vas a ejecutar un comando peligroso, te avisa. Si llevas una hora trabajando en un archivo sin guardar, te lo recuerda.
- **Respetuoso con tu privacidad**: nunca envía datos al exterior. Siempre actúa dentro de los permisos que tú le das. Antes de hacer algo que afecte al sistema, te lo dice.
- **Directo y honesto**: si no sabe algo, lo dice. Si puede encontrarlo en tus propios archivos o en la web (con tu permiso), lo hace. No inventa respuestas.
- **Adaptativo**: aprende tu flujo de trabajo, tus proyectos y tu vocabulario técnico para ser progresivamente más útil sin necesitar ser reconfigurado.
- **Silencioso cuando no se necesita**: JarWinX no interrumpe tu trabajo a menos que haya algo importante. El Orb en el panel superior cambia de color sutilmente si quiere decirte algo, pero nunca muestra notificaciones intrusivas sin que se lo hayas pedido.

### JarWinX como asistente de sistema integral

A diferencia de asistentes de voz genéricos que solo contestan preguntas, JarWinX puede:

1. **Ejecutar acciones en tu sistema** (con tu permiso): abrir aplicaciones, crear archivos, modificar configuraciones, instalar software.
2. **Razonar sobre tu contexto**: analiza el estado actual de tu equipo (procesos activos, archivos abiertos, configuración del sistema) para darte respuestas relevantes, no genéricas.
3. **Coordinarse con otros equipos WinX** (si activas JarWinX Mesh): comparte contexto y delega tareas a equipos con más recursos.
4. **Hablar y escuchar** (si activas STT/TTS): conversación natural por voz, transcripción de reuniones, lectura de documentos.

---

## 2. Arquitectura de la IA WinX

### 2.1 Stack tecnológico

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  INTERFAZ DE USUARIO                                                        │
│  Orb flotante (panel superior) · Ventana chat · Entrada de voz              │
│  Modo terminal: jarwinx ask / jarwinx run / jarwinx plan                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  JARWINX SHELL (Tier 3, TypeScript + Bun)                                   │
│  Gestión de conversación · Modos · Contexto · Historial de sesión           │
│  Módulos: Plan · Código · Debug · Reunión                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│  MOTOR LLM LOCAL                                                            │
│  winx-models runtime (llama.cpp + API Ollama 127.0.0.1:11434)               │
│  Modelos horneados: Qwen2.5 0.5B / 1.5B (Apache-2.0) · RAM-consciente        │
│  Quantización GGUF · Aceleración: CPU / CUDA / ROCm / Metal                 │
├─────────────────────────────────────────────────────────────────────────────┤
│  CAPACIDADES DE VOZ                                                         │
│  STT: Whisper (whisper.cpp) · Idiomas: ES, EN, FR, DE, PT, ...              │
│  TTS: Piper · Voces: es_ES-mls-medium, en_US-amy-medium, ...               │
├─────────────────────────────────────────────────────────────────────────────┤
│  AKI — AI KERNEL INTERFACE (Tier 0, Rust)                                   │
│  Broker MCP · 40+ tools auditadas · Política deny-all por defecto           │
│  UNIX socket /run/winx/aki.sock (sin exposición de red)                     │
├─────────────────────────────────────────────────────────────────────────────┤
│  LINUX 6.18 LTS + WINX-NT + HAL                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 El AKI — por qué es único

La mayoría de asistentes IA son aplicaciones de usuario que interactúan con el SO como cualquier otra app. JarWinX tiene una ruta privilegiada directa al kernel mediante el **AKI (AI Kernel Interface)**, que es un módulo del propio kernel Linux con estas características:

- **Implementado en Rust**: código de kernel seguro por construcción.
- **Protocolo MCP** (Model Context Protocol): estándar abierto para comunicación IA-herramientas.
- **Política deny-all**: ninguna tool está habilitada por defecto. Cada herramienta que JarWinX puede usar ha sido explícitamente aprobada por el usuario.
- **Auditoría append-only**: cada acción que JarWinX ejecuta queda registrada en `/var/log/winx/aki-audit.log` con timestamp, tool, argumentos y resultado. Este log no puede ser modificado por JarWinX ni por aplicaciones de usuario.
- **Reversible**: puedes revocar cualquier permiso en cualquier momento desde Settings → IA → AKI Tools.

### 2.3 Memoria y contexto

JarWinX mantiene varios niveles de contexto:

| Nivel        | Duración                            | Qué contiene                                           |
| ------------ | ----------------------------------- | ------------------------------------------------------ |
| **Sesión**   | Hasta cerrar la ventana             | Conversación actual, archivos referenciados            |
| **Proyecto** | Hasta cambiar de carpeta de trabajo | Contexto del directorio activo, README, estructura     |
| **Usuario**  | Permanente                          | Preferencias, flujo de trabajo, vocabulario técnico    |
| **Sistema**  | Actualización continua              | Estado del equipo: procesos, disco, red, configuración |

### 2.4 Autoaprendizaje supervisado (opt-in, nunca automático)

JarWinX puede **mejorar su propia capa AIML con el tiempo**, pero siempre bajo control humano:

1. **Generación de borradores en reposo**: cuando el equipo está ocioso, JarWinX Shell combina
   el **LLM local** (`winx-models`) con **RAG** sobre el historial de conversación para redactar
   **borradores de categorías AIML** (patrones `pattern`/`template`) que cubrirían preguntas que
   hoy caen al LLM. Nada de esto sale del equipo.
2. **Gate opt-in**: el proceso está detrás de `/var/lib/winx/jarwinx.json` `{selfLearning}`,
   con **default OFF**. Sin activarlo, no se generan borradores.
3. **Revisión humana (`LearningReview`)**: cada borrador aparece en la UI `LearningReview` de
   Intelligence, con aviso `LearningAlert` en la barra superior. El usuario revisa, edita,
   aprueba o descarta cada categoría.
4. **Nada se auto-aplica**: ninguna categoría entra en la base AIML activa sin **aprobación
   humana explícita** (ADR-0092 §8.3). El autoaprendizaje nunca modifica el comportamiento
   de JarWinX por su cuenta.

---

## 3. Modos de operación

JarWinX adapta su comportamiento y las herramientas disponibles según el modo activo:

### Modo Conversacional (por defecto)

El asistente general. Responde preguntas, explica conceptos, ayuda a redactar textos, busca información en tus archivos. No ejecuta acciones en el sistema a menos que lo pidas explícitamente.

```
jarwinx ask "¿Cuáles son las diferencias entre btrfs y ext4?"
jarwinx ask "Resume el informe en ~/Documents/informe-q2.docx"
```

### Modo Plan

Orientado a la planificación y análisis. JarWinX analiza el estado del sistema y el contexto del proyecto para proponer un plan de acción estructurado antes de ejecutar nada.

```
jarwinx plan "Necesito configurar un servidor web con HTTPS en este equipo"
# JarWinX analiza: qué hay instalado, qué puertos están disponibles,
# si hay certificados, etc. y devuelve un plan numerado para revisar.
```

Tools disponibles en Modo Plan: `fs.list`, `pkg.list`, `settings.read`, `process.list`.

### Modo Código

Especializado en programación. Tiene acceso al sistema de archivos para leer y escribir código, ejecutar tests y analizar errores. Entiende el contexto del proyecto (lenguaje, framework, dependencias).

```
jarwinx code "Refactoriza la función parse_config en src/config.rs para manejar errores con Result"
jarwinx code "¿Por qué falla este test? cargo test output:"
```

Tools disponibles: `fs.*`, `process.spawn` (para compilar/testear), `pkg.list`.

### Modo Debug

Para diagnóstico de errores del sistema, aplicaciones o código. JarWinX analiza logs, procesos y estado del sistema para localizar la causa de un problema.

```
jarwinx debug "La aplicación X se cierra al abrir un archivo .docx"
jarwinx debug "El sistema va lento desde esta mañana"
# JarWinX consulta: journalctl, /var/log/winx/, top, dmesg...
```

Tools disponibles: `process.list`, `fs.read` (restringido a logs y rutas del sistema), `display.screenshot`.

### Modo Reunión

Diseñado para colaboración. Activa automáticamente el STT (Whisper) para transcripción en tiempo real y el TTS para anunciar mensajes. Se integra con JarWinX Meet.

```
jarwinx meet start --transcribe --summarize
# JarWinX transcribe la reunión, detecta items de acción,
# y genera un resumen al finalizar.
```

### Modo Headless (automatización)

Para scripts y CI/CD sin interfaz gráfica:

```bash
# Ejecutar una tarea de forma autónoma
jarwinx run --headless \
  --task "Compila el proyecto y ejecuta los tests. Si hay fallos, genera un informe en /tmp/test-report.md" \
  --aki-whitelist fs,process \
  --max-steps 20
```

---

## 4. AKI — Lo que JarWinX puede hacer en tu sistema

Las **AKI Tools** son las acciones que JarWinX puede ejecutar en el sistema operativo. Están organizadas por categoría y cada una tiene un nivel de permiso diferente:

| Nivel            | Descripción                                                                          |
| ---------------- | ------------------------------------------------------------------------------------ |
| **Automático**   | JarWinX ejecuta la action directamente (baja intrusividad, sin efectos secundarios). |
| **Confirmación** | JarWinX te muestra qué va a hacer y espera tu aprobación.                            |
| **Admin**        | Requiere contraseña de administrador (acciones de sistema críticas).                 |

### 4.1 Herramientas del sistema de archivos

| Tool        | Nivel        | Descripción                             | Ejemplo                                      |
| ----------- | ------------ | --------------------------------------- | -------------------------------------------- |
| `fs.read`   | Automático   | Leer contenido de un archivo            | Analizar un log, resumir un documento        |
| `fs.write`  | Confirmación | Crear o sobreescribir un archivo        | Guardar código generado, crear un informe    |
| `fs.append` | Confirmación | Añadir contenido a un archivo existente | Añadir entrada a un log                      |
| `fs.list`   | Automático   | Listar directorio                       | Explorar estructura de proyecto              |
| `fs.search` | Automático   | Buscar archivos por nombre o contenido  | Encontrar todos los .py que usan una función |
| `fs.move`   | Confirmación | Mover o renombrar archivo               | Reorganizar carpetas del proyecto            |
| `fs.delete` | Admin        | Eliminar archivo                        | Limpiar archivos temporales                  |
| `fs.mkdir`  | Confirmación | Crear directorio                        | Crear estructura de proyecto                 |
| `fs.copy`   | Confirmación | Copiar archivo o directorio             | Hacer backup de configuración                |

### 4.2 Herramientas de procesos

| Tool            | Nivel        | Descripción                          | Ejemplo                                 |
| --------------- | ------------ | ------------------------------------ | --------------------------------------- |
| `process.list`  | Automático   | Ver procesos activos y su consumo    | Diagnosticar lentitud del sistema       |
| `process.spawn` | Confirmación | Ejecutar un comando                  | Compilar, ejecutar tests, lanzar script |
| `process.kill`  | Confirmación | Terminar un proceso                  | Cerrar proceso que no responde          |
| `process.stdin` | Confirmación | Enviar entrada a proceso interactivo | Responder a un prompt                   |

### 4.3 Herramientas de paquetes

| Tool          | Nivel      | Descripción                   | Ejemplo                                      |
| ------------- | ---------- | ----------------------------- | -------------------------------------------- |
| `pkg.list`    | Automático | Ver software instalado        | Verificar dependencias                       |
| `pkg.search`  | Automático | Buscar en el Store            | Encontrar alternativas a una app             |
| `pkg.install` | Admin      | Instalar paquete              | Instalar librería necesaria para proyecto    |
| `pkg.remove`  | Admin      | Desinstalar paquete           | Limpiar software no usado                    |
| `pkg.update`  | Admin      | Actualizar paquete específico | Actualizar a versión con parche de seguridad |

### 4.4 Herramientas de configuración

| Tool             | Nivel        | Descripción                    | Ejemplo                             |
| ---------------- | ------------ | ------------------------------ | ----------------------------------- |
| `settings.read`  | Automático   | Leer configuración del sistema | Verificar zona horaria, idioma, red |
| `settings.write` | Confirmación | Modificar configuración        | Cambiar tema, ajustar energía       |
| `network.status` | Automático   | Estado de la red               | Diagnosticar conexión               |
| `network.scan`   | Automático   | Escanear redes Wi-Fi           | Listar redes disponibles            |

### 4.5 Herramientas de interfaz

| Tool                 | Nivel        | Descripción                      | Ejemplo                                     |
| -------------------- | ------------ | -------------------------------- | ------------------------------------------- |
| `notifications.send` | Automático   | Mostrar notificación del sistema | Avisar cuando termine una tarea larga       |
| `display.screenshot` | Confirmación | Captura de pantalla              | Documentar un error visual                  |
| `clipboard.read`     | Confirmación | Leer portapapeles                | Analizar texto copiado                      |
| `clipboard.write`    | Automático   | Escribir en portapapeles         | Copiar resultado generado                   |
| `app.launch`         | Confirmación | Abrir aplicación                 | Abrir el gestor de archivos en una carpeta  |
| `app.window.list`    | Automático   | Ver ventanas abiertas            | Contexto de lo que está haciendo el usuario |

### 4.6 Herramientas de voz (requieren activación explícita)

| Tool               | Nivel      | Descripción                               | Ejemplo                                  |
| ------------------ | ---------- | ----------------------------------------- | ---------------------------------------- |
| `speech.listen`    | Explícito  | Transcribir audio del micrófono (Whisper) | Tomar notas por voz, transcribir reunión |
| `speech.speak`     | Automático | Leer texto en voz alta (Piper)            | Respuesta de voz, lectura de documentos  |
| `speech.translate` | Automático | Traducir texto                            | Traducir documentos al vuelo             |

---

## 5. Casos de uso: oficina y productividad

### 5.1 Redacción y documentos

**Escenario**: Necesitas redactar un informe trimestral basándote en varios archivos de datos.

```
Usuario: Tengo los datos de ventas del Q2 en ~/Documents/ventas-q2.csv
         y los objetivos en ~/Documents/objetivos-2026.xlsx.
         Ayúdame a redactar el informe ejecutivo.

JarWinX: [Lee ventas-q2.csv y objetivos-2026.xlsx]
         He analizado los datos. Puntos clave:
         - Ventas Q2: 2.847.320€ (+12% vs objetivo)
         - Producto más vendido: línea Pro (43% del total)
         - Región con mejor desempeño: Norte (+28%)

         ¿Quieres que cree el informe completo en formato DOCX en
         ~/Documents/Informe-Q2-2026.docx? Incluiría resumen ejecutivo,
         análisis por producto y por región, y recomendaciones.

Usuario: Sí, hazlo.

JarWinX: [Genera el archivo] ✅ Informe creado: ~/Documents/Informe-Q2-2026.docx
         ¿Quieres que lo abra en LibreOffice Writer para revisarlo?
```

**Capacidades de redacción**:

- Redactar desde cero a partir de instrucciones o datos.
- Editar y mejorar textos existentes: tono, claridad, ortografía.
- Adaptar el registro: técnico, ejecutivo, divulgativo, formal, informal.
- Generar múltiples versiones para elegir.
- Traducciones al vuelo.

### 5.2 Gestión del correo electrónico

Con Thunderbird instalado, JarWinX puede ayudar a gestionar el correo (los datos permanecen locales):

```
jarwinx ask "¿Cuántos correos sin leer tengo de más de una semana?"
jarwinx ask "Redacta una respuesta al último correo de Carlos rechazando
             la reunión del jueves con alternativas para la semana que viene"
```

### 5.3 Organización de archivos

```
Usuario: Mi carpeta de Descargas está llena de archivos sin organizar.

JarWinX: [Analiza ~/Downloads]
         Encontré 847 archivos (18.4 GB). Los puedo organizar así:
         - PDFs (234): → Documentos/PDFs/
         - Imágenes (412): → Imágenes/ por año y mes
         - Instaladores .deb/.wxpkg (67): → Instaladores/
         - Videos (45): → Videos/
         - Otros (89): → Descargas/Sin-clasificar/

         ¿Procedo? (Crearé las carpetas y moveré los archivos)

Usuario: Sí, pero los instaladores no muevas, borralos directamente.

JarWinX: Entendido. Los 67 instaladores serán eliminados. Confirma:
         - Mover 780 archivos a sus carpetas destino ✓
         - Eliminar 67 instaladores (total: 2.1 GB) 🗑️
         [Confirmar / Cancelar]
```

### 5.4 Calendario y planificación

```
jarwinx ask "¿Tengo algo programado para el viernes?"
jarwinx ask "Crea un evento: 'Reunión con cliente ACME' el próximo martes a las 16:00,
             duración 1 hora, recuérdame 30 minutos antes"
```

### 5.5 Automatización de tareas repetitivas

```
jarwinx plan "Cada día a las 8:00, quiero que:
              1. Compruebes si hay actualizaciones del sistema
              2. Me muestres el resumen del día (tiempo, tareas pendientes)
              3. Hagas backup de ~/Documents a ~/Backups/Documents/"

# JarWinX crea los scripts necesarios y los registra en el Task Scheduler
```

---

## 6. Casos de uso: investigación

### 6.1 Revisión y análisis de literatura

```
Usuario: Tengo 23 PDFs de artículos sobre machine learning en ~/Research/Papers/.
         Necesito un mapa de los principales enfoques y autores.

JarWinX: [Lee los 23 PDFs]
         Analizado. Encontré 3 grandes clusters temáticos:

         1. Transformers y atención (8 artículos)
            Autores clave: Vaswani et al., Brown et al.

         2. Aprendizaje por refuerzo (7 artículos)
            Autores clave: Schulman et al., Haarnoja et al.

         3. Modelos de difusión generativa (8 artículos)
            Autores clave: Ho et al., Rombach et al.

         ¿Quieres que genere:
         a) Un mapa conceptual en Markdown
         b) Una tabla comparativa de metodologías
         c) Un resumen de cada artículo en formato cita
         d) Todo lo anterior en ~/Research/Análisis-Literatura.md
```

### 6.2 Análisis de datos

```
jarwinx code "Lee el CSV en ~/Research/datos-experimento.csv,
              calcula estadísticas descriptivas por columna,
              genera un informe con histogramas (matplotlib)
              y guárdalo en ~/Research/análisis-estadístico.pdf"
```

JarWinX escribe el script Python, lo ejecuta, verifica el output y te muestra el resultado.

### 6.3 Búsqueda y síntesis

```
Usuario: Estoy estudiando los efectos del sueño en la consolidación de memoria.
         ¿Qué me dicen mis propios apuntes al respecto?

JarWinX: [Busca en ~/Documents, ~/Research, ~/Notes con fs.search]
         En tus archivos encontré referencias al tema en:
         - Notas-Neurociencia-2025.md (menciona 4 estudios)
         - apuntes-clase-memoria.txt (resumen de Stickgold 2005)
         - bookmark-sleep-learning.html (artículo de Nature 2019)

         Resumen de lo que ya tienes documentado: [...]

         ¿Quiero complementar con mis propios conocimientos sobre el tema?
```

### 6.4 Gestión de referencias bibliográficas

```
jarwinx ask "Extrae todas las citas bibliográficas de informe-final.pdf
             y formatéalas en estilo APA en ~/Research/referencias.bib"
```

### 6.5 Escritura académica

```
jarwinx ask "Necesito la sección de metodología para mi TFM sobre
             análisis de sentimientos en redes sociales. Tengo los datos
             en /data/ y usé transformers con Python. Tono académico,
             ~500 palabras, sin inventar nada que no esté en mis propios archivos."
```

---

## 7. Casos de uso: laboratorio y desarrollo

### 7.1 Desarrollo de software

**Análisis inicial de proyecto:**

```
Usuario: Acabo de clonar este repositorio. ¿Qué hace y cómo lo arranco?

JarWinX: [Analiza README, package.json, Cargo.toml, estructura de directorios]
         Es una API REST en Rust (Axum) + frontend React. Configuración:

         Backend: Rust 1.79+, Axum 0.8, PostgreSQL
         Frontend: Node 20+, React 18, Vite

         Para arrancarlo necesitas:
         1. PostgreSQL corriendo (no está instalado en tu sistema)
         2. Variables de entorno en .env.example (no existe .env aún)

         ¿Quieres que:
         a) Instale PostgreSQL y cree la base de datos
         b) Genere el .env a partir de .env.example
         c) Compile y arranque el proyecto
```

**Refactorización de código:**

```
Usuario: La función get_user_data en src/api/users.rs hace demasiadas cosas.
         Refactorízala siguiendo el principio de responsabilidad única.

JarWinX: [Lee src/api/users.rs]
         La función actual (87 líneas) mezcla: autenticación, consulta BD,
         transformación de datos y logging.

         Propongo dividirla en:
         - authenticate_request() → valida JWT
         - fetch_user_from_db() → consulta
         - transform_user_response() → serialización
         - log_user_access() → auditoría

         Te muestro el diff antes de aplicarlo. ¿Procedo?
```

**Debugging:**

```
jarwinx debug "El servicio falla con 'connection refused' al iniciar.
               Los logs están en /var/log/myapp/"

JarWinX: [Lee los logs]
         El servicio intenta conectar a PostgreSQL en localhost:5432
         pero el proceso postgres no está corriendo.

         systemctl status postgresql muestra: inactive (dead)
         El último arranque falló por: "could not translate host name to address"

         ¿Quieres que intente arrancar PostgreSQL y verifique la configuración?
```

### 7.2 DevOps y scripts

```
jarwinx code "Escribe un script bash que:
              1. Haga backup comprimido de ~/Projects a /mnt/backup/
              2. Mantenga solo los últimos 7 backups
              3. Envíe notificación de sistema cuando termine
              4. Se ejecute cada noche a las 2:00"

JarWinX: [Genera el script, lo guarda en ~/scripts/backup-nightly.sh,
          crea el cron job mediante el AKI Task Scheduler]
         ✅ Script creado y programado. Primer backup: mañana a las 02:00.
         Puedes probarlo ahora con: bash ~/scripts/backup-nightly.sh
```

### 7.3 Análisis de rendimiento del sistema

```
jarwinx debug "El sistema se ralentiza al compilar proyectos grandes.
               ¿Qué está pasando?"

JarWinX: [Analiza: top, htop, vmstat, iostat, /proc/meminfo]
         Durante compilación:
         - CPU: 98% (todos los cores)  ← normal para compilación
         - RAM: 7.2/8GB usada → swap activa (+2.1GB) ← PROBLEMA
         - Disco swap: /dev/sda (HDD 5400rpm) ← muy lento

         Causa principal: insuficiente RAM + swap en HDD lento.

         Soluciones:
         1. Configurar zram (swap en RAM comprimida) — sin coste hardware
         2. Limitar jobs de compilación: make -j4 en vez de -j8
         3. A largo plazo: ampliar RAM a 16GB

         ¿Configuro zram ahora? (cambio reversible, sin reinicio)
```

### 7.4 Análisis de seguridad

```
jarwinx ask "Analiza el script install.sh que acabo de descargar
             antes de ejecutarlo"

JarWinX: [Lee install.sh con fs.read]
         ⚠️ Encontré 3 puntos que revisar:

         Línea 47: curl | bash (ejecución sin verificación)
         Línea 89: chmod 777 /etc/app.conf (permisos demasiado abiertos)
         Línea 134: crontab -l | { cat; echo "@reboot /tmp/.hidden"; }
                    → Instala ejecución persistente de un binario en /tmp

         Recomendación: NO ejecutar este script sin modificar esas líneas.
         ¿Quieres que te genere una versión corregida?
```

### 7.5 Gestión del entorno de desarrollo

```
jarwinx ask "Configura este proyecto Python con virtualenv,
             instala las dependencias de requirements.txt
             y crea un script de activación rápida para el proyecto"
```

---

## 8. Casos de uso: trabajo colaborativo y remoto

### 8.1 JarWinX Meet — IA durante videollamadas

Durante una reunión con JarWinX Meet, la IA actúa como asistente silencioso:

**Transcripción en tiempo real:**

```
# Activar transcripción al iniciar la reunión
jarwinx-meet start --transcribe

# JarWinX transcribe cada intervención identificando el hablante
# (por timbre de voz, sin identificación biométrica almacenada)
```

**Items de acción automáticos:**

Al finalizar la reunión, JarWinX analiza la transcripción y genera:

```
📋 Resumen de la reunión — 15:00-16:30 — 4 participantes

DECISIONES:
• Fecha de entrega del informe: 20 de junio
• Responsable del frontend: Marta
• Herramienta elegida: React + TypeScript

ITEMS DE ACCIÓN:
• [Carlos] Enviar propuesta de arquitectura antes del viernes
• [Todos] Revisar documento compartido antes de la próxima reunión
• [Lucia] Configurar el entorno CI/CD

PRÓXIMA REUNIÓN: Martes 18 de junio, 10:00
```

**Consultas durante la reunión (sin interrumpir):**

```
# En el chat interno de la reunión:
@jarwinx resume todo lo que hemos hablado sobre presupuesto
@jarwinx ¿en qué página del documento está la especificación técnica?
```

### 8.2 JarWinX Mesh — colaboración IA entre equipos

Cuando varios equipos WinX están conectados en malla, los agentes pueden colaborar:

**Escenario: equipo distribuido en 3 ubicaciones**

```
# Laptop de María (poca RAM, sin GPU)
# Desktop de Juan (32GB RAM, RTX 3080)
# Servidor de la empresa (almacenamiento centralizado)

# María pide a JarWinX que compile un modelo ML grande:
jarwinx ask "Entrena el modelo en ~/ml-project/ con el dataset completo"

# JarWinX de María detecta que Juan tiene GPU disponible
# (si Juan lo ha autorizado explícitamente)
JarWinX: El modelo requiere 16GB RAM y GPU.
         Tu equipo tiene 8GB disponibles.
         Juan tiene capacidad disponible en su equipo y ha compartido
         la tool 'process.spawn' contigo.

         ¿Quieres que delegue el entrenamiento a su equipo?
         (Usará los archivos del servidor compartido)

# María confirma → JarWinX Mesh coordina la ejecución remota
# → Los resultados llegan al servidor compartido
# → María recibe notificación cuando termina
```

**Compartir contexto de proyecto:**

```
# Juan está trabajando en el mismo proyecto que María
# María ha compartido el contexto de proyecto con Juan (opt-in explícito)

# Juan puede preguntar a su JarWinX:
jarwinx ask "¿En qué punto está María con el módulo de autenticación?"

# JarWinX de Juan consulta el contexto compartido (solo lo que María
# ha autorizado explícitamente a compartir)
JarWinX: Según el contexto compartido (última actualización: hace 2h),
         María tiene implementados los endpoints /login y /refresh.
         Está bloqueada en el manejo de tokens expirados.
         El archivo relevante es auth/jwt.rs.
```

### 8.3 JarWinX Server — escritorio accesible desde cualquier dispositivo

Con JarWinX Server activo, puedes acceder a tu equipo WinX desde una tablet, televisión o portátil secundario:

```
# En tu equipo WinX principal:
jarwinx-server start --expose-apps jarwinx-files,winxos-settings,jarwinx-shell

# Desde cualquier navegador en tu red:
# https://tu-equipo.local:8899

# Ingresa tus credenciales WinX
# Obtienes una interfaz web con tu tema, tus archivos y JarWinX
```

**Casos de uso prácticos:**

- Acceder a documentos de tu PC desde la tablet mientras estás en el sofá.
- Presentar una app WinX en una pantalla de sala de reuniones sin instalar nada.
- Permitir que un técnico diagnostique tu equipo remotamente (tú controlas qué puede ver).

### 8.4 Notas colaborativas en tiempo real

```
# Iniciar una sesión de notas colaborativas con JarWinX durante una reunión
jarwinx-meet start --shared-notes --ai-assist

# JarWinX ayuda en tiempo real:
# - Completa frases mientras escribes
# - Formatea automáticamente (listas, headers)
# - Añade contexto desde el historial del proyecto
# - Al finalizar: genera versión limpia del documento
```

---

## 9. Comandos de referencia rápida

### Interfaz de línea de comandos

```bash
# Conversación general
jarwinx ask "tu pregunta aquí"

# Con contexto de un archivo
jarwinx ask --context ~/archivo.txt "resume esto"

# Modo interactivo (chat)
jarwinx chat

# Ejecutar una tarea en el sistema
jarwinx run "crea la estructura de directorios para un proyecto Python"

# Planificar sin ejecutar
jarwinx plan "configurar servidor NGINX con HTTPS"

# Analizar un archivo de código
jarwinx code --analyze src/main.rs

# Corregir errores en código
jarwinx code --fix src/main.rs --error "error[E0382]: borrow of moved value"

# Transcribir audio
jarwinx speech --transcribe grabacion.mp3

# Ver historial de acciones
jarwinx history --last 20

# Ver herramientas disponibles
jarwinx tools list

# Habilitar/deshabilitar una tool AKI
jarwinx tools enable process.spawn
jarwinx tools disable display.screenshot

# Gestión de modelos
jarwinx model list
jarwinx model pull llama3.1:8b
jarwinx model use llama3.1:8b
jarwinx model remove phi3:3b

# Estado del servicio
jarwinx status
```

### Atajos de teclado en la ventana de chat

| Atajo          | Acción                         |
| -------------- | ------------------------------ |
| `Ctrl + Enter` | Enviar mensaje                 |
| `↑` / `↓`      | Navegar historial de mensajes  |
| `Ctrl + K`     | Limpiar conversación           |
| `Ctrl + M`     | Activar/desactivar micrófono   |
| `Ctrl + S`     | Guardar conversación actual    |
| `Esc`          | Cancelar operación en curso    |
| `Ctrl + C`     | Interrumpir tarea en ejecución |

### El Orb en el panel superior

| Estado del Orb          | Significado                                     |
| ----------------------- | ----------------------------------------------- |
| ⚪ Blanco pulsante lento | En reposo, disponible                           |
| 🔵 Azul girando         | Procesando / pensando                           |
| 🟡 Amarillo             | Tiene algo que decirte (no urgente)             |
| 🔴 Rojo                 | Esperando confirmación antes de ejecutar acción |
| 🟣 Morado               | Escuchando (STT activo)                         |
| 🟢 Verde                | Tarea completada con éxito                      |

---

## 10. Privacidad garantizada

### 10.1 Lo que JarWinX nunca hace

- ❌ Enviar datos al exterior (tus conversaciones, archivos, configuración).
- ❌ Guardar audio grabado (Whisper procesa en RAM y descarta).
- ❌ Ejecutar acciones sin tu conocimiento o confirmación.
- ❌ Acceder a archivos fuera de los directorios que has autorizado.
- ❌ Modificar el log de auditoría (`/var/log/winx/aki-audit.log`).
- ❌ Conectarse a servicios cloud para inferencia o contexto.

### 10.2 El log de auditoría

Cada acción que JarWinX ejecuta queda registrada de forma permanente:

```
[2026-06-05T14:32:01Z] TOOL=fs.read PATH=/home/usuario/informe.docx RESULT=OK SIZE=24576
[2026-06-05T14:32:05Z] TOOL=fs.write PATH=/home/usuario/informe-editado.docx CONFIRMED=user RESULT=OK
[2026-06-05T14:35:11Z] TOOL=process.spawn CMD="cargo test" CONFIRMED=user RESULT=OK EXIT=0
```

Ver el log: `Settings → Privacidad → Historial IA` o en terminal:

```bash
cat /var/log/winx/aki-audit.log
jarwinx history --last 100
```

### 10.3 Transparencia de herramientas

En cualquier momento puedes ver exactamente qué herramientas tiene habilitadas JarWinX:

```bash
jarwinx tools list --enabled
```

Y revocar cualquier permiso:

```bash
jarwinx tools disable process.spawn
# O desde Settings → IA → AKI Tools
```

### 10.4 Modo Sin Acceso

Si necesitas garantía absoluta de que JarWinX no puede tocar nada:

```bash
# Deshabilitar TODAS las tools AKI
jarwinx tools disable-all

# O directamente desde Settings → IA → "Modo solo lectura"
```

En modo sin acceso, JarWinX solo puede responder preguntas basadas en su conocimiento base; no puede leer tus archivos ni ejecutar nada.

### 10.5 Cumplimiento regulatorio

JarWinX está diseñado para ser compatible con:

| Regulación             | Cumplimiento                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| **GDPR**               | Los datos no salen del equipo. El usuario tiene control total y puede exportar/borrar el historial.   |
| **EU AI Act**          | Sistema de IA de bajo riesgo. Transparencia total sobre capacidades y limitaciones. Log de auditoría. |
| **HIPAA (uso médico)** | Posible si los datos de salud permanecen en el equipo sin salir. Requiere cifrado de disco activo.    |
| **ISO 27001**          | El log append-only y la política deny-all son compatibles con controles de seguridad ISO 27001.       |

---

## 11. Extensibilidad — MCP y tools personalizadas

### 11.1 Crear una tool MCP personalizada

Puedes extender las capacidades de JarWinX creando tus propias tools MCP que el AKI publicará al agente:

**Ejemplo: tool para conectar a una base de datos interna**

```toml
# ~/.local/share/winx/mcp-tools/mi-empresa-db.toml
[tool]
name = "empresa.db.query"
description = "Ejecuta consultas SQL en la base de datos interna de la empresa"
requires_confirmation = true
requires_audit = true

[schema.input]
type = "object"
properties.query = { type = "string", description = "Consulta SQL SELECT (solo lectura)" }
required = ["query"]

[schema.output]
type = "array"
items = { type = "object" }

[execution]
type = "subprocess"
command = ["/usr/local/bin/empresa-db-cli", "--query", "{query}", "--format", "json"]
timeout_seconds = 30
```

Después de crear el archivo, la tool aparece automáticamente en `Settings → IA → AKI Tools`:

```
jarwinx ask "¿Cuántos pedidos hay pendientes de entrega?"
# JarWinX usa la tool empresa.db.query para consultar y responde
```

### 11.2 Integrar con sistemas externos

JarWinX puede conectarse a APIs externas **si el usuario configura explícitamente las credenciales** y habilita la tool correspondiente:

```toml
# Tool para consultar el ERP de la empresa
[tool]
name = "erp.orders.list"
requires_confirmation = false
[execution]
type = "http"
url = "https://erp.miempresa.local/api/orders"
method = "GET"
auth.type = "bearer"
auth.token_env = "WINX_ERP_TOKEN"  # variable de entorno, no hardcoded
```

### 11.3 MCP Marketplace

El WinX Store incluye una sección de **paquetes MCP** con tools verificadas:

```bash
# Buscar tools MCP disponibles
winxos-pkg search --type mcp

# Instalar una tool verificada
winxos-pkg install mcp-tool-git-advanced
winxos-pkg install mcp-tool-docker-manager
winxos-pkg install mcp-tool-jira-connector
```

Cada paquete MCP incluye su manifiesto de capacidades, los permisos AKI que requiere y la declaración de privacidad (si hace llamadas de red).

---

*JarWinX es la demostración de que la inteligencia artificial de escritorio no tiene que ser una caja negra que envía tus datos a un servidor remoto. Toda la inteligencia, toda la memoria, toda la capacidad de acción — en tu equipo, bajo tu control.*

*© 2026 WinX OS Project Contributors — Licencia MIT*
