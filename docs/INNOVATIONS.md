# INNOVATIONS.md — Análisis de Innovaciones OSS para WinX OS

> **Propósito**: análisis de tres repositorios OSS relevantes
> ([Kilo Code](https://github.com/Kilo-Org/kilocode),
> [Goose / AAIF](https://github.com/aaif-goose/goose),
> [MakeMoneyWithAI](https://github.com/garylab/MakeMoneyWithAI))
> para identificar innovaciones concretas aplicables a WinX OS.
> 
> **Estado**: propuesta viva. Cada innovación marcada con 🟢 ya tiene ADR o
> referencia de implementación. Las marcadas con 🔵 son propuestas que necesitan
> un ADR formal antes de codear.
> 
> **Última actualización**: 1 de junio de 2026
> **Autores**: análisis automatizado + revisión core-team

---

## Índice

1. [Evaluación: Kilo Code (Kilo-Org/kilocode)](#1-evaluación-kilo-code)
2. [Evaluación: Goose / AAIF (aaif-goose/goose)](#2-evaluación-goose--aaif)
3. [Evaluación: MakeMoneyWithAI — curated OSS AI tools](#3-evaluación-makemoneywithai)
4. [Innovaciones por tier — resumen ejecutivo](#4-innovaciones-por-tier)
5. [ADRs propuestos](#5-adrs-propuestos)
6. [Roadmap de integración](#6-roadmap-de-integración)
7. [Dependencias excluidas y alternativas](#7-dependencias-excluidas-y-alternativas)

---

## 1. Evaluación: Kilo Code

| Dato               | Valor                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------- |
| Repo               | https://github.com/Kilo-Org/kilocode                                                     |
| Stars              | ★19.8k                                                                                   |
| Licencia           | **MIT** ✅ OSI-approved                                                                   |
| Lenguajes          | TypeScript 85.7%, Kotlin 10.5% (JetBrains plugin)                                        |
| Descripción        | Plataforma de ingeniería agéntica: VS Code ext, JetBrains, CLI, Slack, Cloud             |
| Relevancia WinX OS | Alta — arquitectura multi-modo + MCP Marketplace directamente aplicables a JarWinX Shell |

### 1.1 Innovaciones identificadas

#### A) Multi-modo de agente: Architect / Coder / Debugger

Kilo Code expone el agente en **tres modos especializados** con contexto y herramientas distintas:

- **Architect**: planificación, decomposición de tareas, generación de specs.
- **Coder**: ejecución de código, tests, diff review.
- **Debugger**: trazado de errores, análisis de logs, sugerencias de fix.

**Aplicación WinX OS — Tier 3 (JarWinX Shell)**:
Actualmente JarWinX Shell es un agente de propósito general. Añadir modos especializados
permite reducir tokens de contexto, mejorar precisión y dar al usuario control
sobre qué capacidades AKI expone en cada modo.

> **Nota de numeración (corregida 2026-06-01)**: los ADR propuestos en este
> documento se renumeran a **ADR-0038/0039/0040** porque los números 0019/0020/0021
> ya estaban asignados (libc, ntdll, win32 DLLs). Las referencias a "JarWinX Flow
> (ADR-0014)" se corrigen a **ADR-0027** (ADR-0014 es el namespace virtual del FS).

```
JarWinX Shell modes (propuesta):
  jarwinx-shell --mode plan     → contexto: AKI tools: fs.list, pkg.list, settings.read
  jarwinx-shell --mode code     → contexto: AKI tools: fs.*, process.*, pkg.*
  jarwinx-shell --mode debug    → contexto: AKI tools: process.list, fs.read, journal
  jarwinx-shell --mode meet     → contexto: AKI tools: speech.*, notifications.*
```

**Estado**: 🔵 Propuesta → ADR-0038

---

#### B) MCP Server Marketplace integrado

Kilo Code incluye un **marketplace de MCP servers** descubrible desde la UI del agente.
El usuario puede instalar nuevas tools MCP con un clic sin configuración manual.

**Aplicación WinX OS**:

- `winxos-store` ya distribuye `.wxpkg`. Añadir soporte para paquetes tipo
  `winxos-mcp-<tool>.wxpkg` con metadatos MCP (capabilities, permisos, whitelist AKI).
- JarWinX Shell descubre paquetes MCP instalados automáticamente via AKI
  (`aki.listTools()` ya existe).
- WinX OS Settings → IA/MCP muestra el catálogo de tools con toggle por tool.

**Estado**: 🔵 Propuesta → ADR-0038

---

#### C) Modo autónomo CI/CD (`--auto` flag)

Kilo Code soporta `kilo run --auto "descripción de tarea"` para pipelines CI/CD sin
interacción humana. Deshabilita prompts de confirmación y ejecuta cualquier acción.

**Aplicación WinX OS — JarWinX Shell**:
Añadir modo headless al daemon `JarWinX-shelld` para invocaciones programáticas:

```bash
JarWinX-shell run --headless --task "run lint and fix failures" --aki-whitelist fs,process
```

Restricciones de privacidad: el flag `--headless` **requiere** que la whitelist AKI
sea explícita en la línea de comandos. No hay override silencioso de permisos.

**Estado**: 🔵 Propuesta → extender spec `docs/specs/tier3-jarwinx-shell.md`

---

#### D) Agent Manager con worktrees paralelos

Kilo Code tiene un `AgentManagerApp` que permite gestionar múltiples agentes ejecutando
tareas en paralelo sobre worktrees de Git separados.

**Aplicación WinX OS**:

- JarWinX Shell podría soportar **sesiones paralelas** con contexto AKI aislado
  por sesión (namespaces de proceso).
- Cada sesión recibe su propia whitelist AKI independiente.
- JarWinX Web Shell (Tier 3) puede mostrar las sesiones como pestañas separadas.

**Estado**: 🔵 Propuesta post-v1.0

---

#### E) Visual regression testing para UI

Kilo Code mantiene capturas de referencia para test visual de su UI (`.kilocode/skills/vscode-visual-regression`).

**Aplicación WinX OS — Tier 2**:
Extensión natural del pipeline de tests de `winxos-compositor` y `WinX OS Settings`:
usar `perceptualdiff` (ya en la política de tests) con capturas de referencia
versionadas en CI. ADR-0013 ya establece el uso de VirtualBox CLI para acceptance tests
de ISO; las capturas pueden tomarse automáticamente en ese contexto.

**Estado**: 🔵 Propuesta → añadir a política de tests en `PROJECT-GUIDELINES.md`

---

### 1.2 Análisis de compatibilidad de licencia

| Componente Kilo Code  | Licencia | ¿Reutilizable en WinX OS?                |
| --------------------- | -------- | ---------------------------------------- |
| Core del agente       | MIT      | ✅ Sí, con headers SPDX                   |
| Plugin JetBrains      | MIT      | ✅ Irrelevante (no hay JetBrains en WinX) |
| CLI (`@kilocode/cli`) | MIT      | ✅ Como referencia de diseño              |

---

## 2. Evaluación: Goose / AAIF

| Dato               | Valor                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| Repo               | https://github.com/aaif-goose/goose                                                  |
| Stars              | ★46.2k                                                                               |
| Licencia           | **Apache-2.0** ✅ OSI-approved                                                        |
| Lenguajes          | Rust 63.4%, TypeScript 29.7%                                                         |
| Organización       | Agentic AI Foundation (AAIF) / Linux Foundation                                      |
| Descripción        | Agente IA nativo de propósito general: desktop, CLI, API. Built in Rust.             |
| Relevancia WinX OS | Muy alta — arquitectura Rust, ACP, recipe system, hooks directamente mapeables a AKI |

### 2.1 Innovaciones identificadas

#### A) Agent Communication Protocol (ACP)

Goose define **ACP** como protocolo para que los agentes consuman LLM providers usando
suscripciones existentes (asistentes LLM propietarios de terceros) sin exponer API keys directamente.
ACP actúa como capa de autenticación/proxy entre el agente y el provider.

**Aplicación WinX OS — Tier 0 (AKI) y Tier 3 (JarWinX Shell)**:
WinX OS requiere inferencia 100% local. Sin embargo, ACP es relevante para:

1. **JarWinX Shell multimodelo**: el router de modelos puede implementar ACP para
   abstraer los bindings específicos de cada proveedor local (winx-models, llamacpp, mlc).
2. **JarWinX Mesh**: usar ACP sobre mTLS para comunicación entre instancias de
   JarWinX Shell en equipos federados, manteniendo la privacidad local.

**Estado**: 🔵 Propuesta → referencia para diseño de JarWinX Mesh (ADR-relacionado)

---

#### B) Recipe System — workflows reutilizables declarativos

Goose tiene un sistema de **recipes**: archivos YAML que definen flujos de trabajo
agénticos reutilizables. Una recipe describe inputs, pasos, tools MCP y condiciones
de salida.

**Aplicación WinX OS — Tier 3 (JarWinX Flow)**:
JarWinX Flow (ADR-0027) ya propone un motor de automatización. El formato de
recetas de Goose es una referencia de diseño directa:

```yaml
# Ejemplo de formato de recipe adaptado para JarWinX Flow (.jxf)
name: "lint-and-fix"
description: "Ejecutar lint completo y corregir errores automáticamente"
version: "1.0.0"
tools:
  - fs.read_file
  - fs.write_file
  - process.list
steps:
  - name: "run-lint"
    tool: process.exec
    args:
      command: "make lint"
  - name: "fix-errors"
    tool: JarWinX-shell
    condition: "steps.run-lint.exit_code != 0"
    args:
      mode: code
      task: "fix lint errors in ${steps.run-lint.output}"
```

El formato `.jxf` (JarWinX Flow recipe) sería el equivalente nativo WinX OS.

**Estado**: 🔵 Propuesta → integrar en spec `docs/specs/tier3-jarwinx-flow.md`

---

#### C) Hooks System (pre/post tool execution)

Goose implementa **hooks** que se ejecutan antes y después de cada tool MCP:
validación de inputs, logging, transformación de outputs, gate de seguridad.

**Aplicación WinX OS — Tier 0 (AKI)**:
El AKI ya tiene auditoría append-only (`/var/log/winxos/aki-audit.log`). Añadir
un sistema de hooks a nivel AKI permite:

- **Pre-hook**: validar que el path de un `fs.write_file` está dentro del sandbox
  declarado en `wxapp.toml` (refuerzo de seguridad).
- **Post-hook**: emitir evento al bus `@winxos/interwinxos` cuando ciertas tools
  se ejecutan (por ejemplo, `pkg.install` → notificación al gestor de paquetes).
- **Audit hook**: enriquecer el log de auditoría con contexto de aplicación.

```rust
// En kernel/aki/hooks.rs
pub trait AkiHook: Send + Sync {
    fn pre_invoke(&self, ctx: &InvokeCtx) -> Result<(), AkiError>;
    fn post_invoke(&self, ctx: &InvokeCtx, result: &ToolResult);
}
```

**Estado**: 🔵 Propuesta → ADR-0039

---

#### D) Custom Distributions — perfiles de agente configurados

Goose permite crear **distribuciones personalizadas** con providers, extensiones y
branding preconfigurados (ver `CUSTOM_DISTROS.md`).

**Aplicación WinX OS**:
Definir **perfiles de JarWinX Shell** entregados como `.wxpkg` especiales:

| Perfil                      | Descripción                              | Tools AKI habilitadas     |
| --------------------------- | ---------------------------------------- | ------------------------- |
| `jarwinx-profile-developer` | Dev completo: code, debug, lint, git     | fs.*, process.*, pkg.*    |
| `jarwinx-profile-privacy`   | Mínimo: solo notas y búsqueda local      | fs.read, fs.list          |
| `jarwinx-profile-meeting`   | Reuniones: transcripción + resumen       | speech.*, notifications.* |
| `jarwinx-profile-sysadmin`  | Administración: servicios, paquetes, red | svc.*, pkg.*, net.*       |

El usuario instala el perfil que necesita desde el WinX Store. El perfil configura
el contexto de sistema, whitelist AKI y modelo de winx-models recomendado.

**Estado**: 🔵 Propuesta → extender spec JarWinX Shell

---

#### E) Inferencia local con Vulkan (cualquier GPU)

Goose añadió soporte de **Vulkan para inferencia local en Linux** (no solo CUDA/Metal).
Esto permite ejecutar modelos localmente en GPUs AMD, Intel Arc y cualquier GPU
con driver Vulkan.

**Aplicación WinX OS — Tier 3 (JarWinX Shell + winx-models)**:
WinX OS ya usa winx-models (runtime llama.cpp, API compat Ollama :11434) como backend de inferencia. Exponer soporte Vulkan en el
paquete `winx-models.wxpkg` incluido en la ISO base permite:

- Inferencia en GPUs AMD (RDNA2+) sin drivers propietarios ROCm.
- Inferencia en GPUs Intel Arc (Xe) que son comunes en laptops ARM/x86.
- Fallback a CPU si no hay GPU compatible (ya soportado por llama.cpp).

**Estado**: 🔵 Propuesta → añadir a spec `docs/specs/tier3-jarwinx-shell.md` y
tarea de empaquetado winx-models.

---

#### F) i18n con react-intl en la UI del agente

Goose implementó infraestructura i18n para su UI con `react-intl`.

**Aplicación WinX OS**:
Ya requerido por `PROJECT-GUIDELINES.md` (locales `es_ES` y `en_US` en v1.0).
Adoptar **`react-intl`** como librería estándar de i18n para todas las apps
`.wxapp` (React + MUI). Añadir como dependencia canónica en `AGENTS.md`.

```json
{
  "dependencies": {
    "react-intl": "^7.0.0"
  }
}
```

**Estado**: 🟢 Ya requerido — añadir `react-intl` como dep estándar en `AGENTS.md`

---

#### G) Agente de propósito general (no solo código)

Goose no es "un asistente de código" sino un **agente de propósito general**:
investigación, escritura, automatización, análisis de datos, además de código.

**Aplicación WinX OS**:
JarWinX Shell debe posicionarse igual. La descripción interna y los prompts de sistema
deben reflejar capacidades de dominio general, no solo desarrollo. Las 43 tools AKI
v1.0 (process, fs, reg, net, svc, pkg, display, audio, power, speech, shell) ya
soportan esto; el prompt de sistema debe guiar al agente a usarlas en contexto no-coding.

**Estado**: 🔵 Propuesta → actualizar spec y system prompt en
`docs/specs/tier3-jarwinx-shell.md`

---

### 2.2 Análisis de compatibilidad de licencia

| Componente Goose         | Licencia   | ¿Reutilizable en WinX OS?        |
| ------------------------ | ---------- | -------------------------------- |
| Core Rust (`crates/`)    | Apache-2.0 | ✅ Sí, compatible con MIT         |
| UI TypeScript            | Apache-2.0 | ✅ Sí                             |
| Recipe format (concepto) | Apache-2.0 | ✅ Solo como referencia de diseño |

> **Nota SPDX**: Si se incorpora código Apache-2.0 en archivos WinX OS, los headers
> deben declarar dual licencia: `SPDX-License-Identifier: MIT AND Apache-2.0`.

---

## 3. Evaluación: MakeMoneyWithAI

| Dato               | Valor                                                                       |
| ------------------ | --------------------------------------------------------------------------- |
| Repo               | https://github.com/garylab/MakeMoneyWithAI                                  |
| Stars              | ★445                                                                        |
| Licencia           | Python scripts: MIT implícito                                               |
| Descripción        | Lista curada de 371 proyectos OSS de IA con análisis de monetización        |
| Relevancia WinX OS | Media — útil como inventario de dependencias OSS candidatas para WinX Store |

### 3.1 Herramientas OSS relevantes del catálogo

Del catálogo de 371 proyectos se extraen las más relevantes para WinX OS,
filtrando por **licencia OSI-approved**, **multi-arch**, y **privacidad compatible**:

#### Tier 3 / JarWinX Shell — Motores de inferencia locales

| Proyecto                                     | Licencia   | Relevancia WinX OS                                                     | Stars |
| -------------------------------------------- | ---------- | ---------------------------------------------------------------------- | ----- |
| [ollama](https://github.com/ollama/ollama)   | MIT        | API de referencia: winx-models expone shim compatible :11434 (motor real: llama.cpp) | ★153k |
| [mlc-llm](https://github.com/mlc-ai/mlc-llm) | Apache-2.0 | Motor de compilación ML para inferencia cross-device (x86+ARM)         | ★21k  |
| [web-llm](https://github.com/mlc-ai/web-llm) | Apache-2.0 | Inferencia LLM en el navegador — aplicable a JarWinX Server web apps   | ★17k  |
| [LocalAI](https://github.com/mudler/LocalAI) | MIT        | Backend alternativo multi-modelo compatible con API OpenAI             | ★36k  |
| [jan](https://github.com/menloresearch/jan)  | Apache-2.0 | UI de conversación offline-first — referencia de UX para JarWinX Shell | ★38k  |

#### Tier 3 / JarWinX Flow — Automatización y orquestación

| Proyecto                                                     | Licencia | Relevancia WinX OS                                                | Stars | Notas                          |
| ------------------------------------------------------------ | -------- | ----------------------------------------------------------------- | ----- | ------------------------------ |
| [activepieces](https://github.com/activepieces/activepieces) | MIT      | Motor de automatización con 400+ conectores y MCP nativos         | ★18k  | **Alternativa OSI a n8n**      |
| [pipecat](https://github.com/pipecat-ai/pipecat)             | BSD-2    | Framework de conversación de voz multi-modal                      | ★10k  | Referencia para JarWinX Speech |
| [langgraph](https://github.com/langchain-ai/langgraph)       | MIT      | Orquestación de agentes como grafo — referencia para JarWinX Flow | ★19k  | Solo diseño, no depender       |

> ⚠️ **n8n excluido**: Sustainable Use License (no OSI-approved). JarWinX Flow es la
> alternativa nativa WinX OS (ADR-0027).

#### Tier 3 / JarWinX Meet — Transcripción y voz

| Proyecto                                                 | Licencia    | Relevancia WinX OS                                                       | Stars |
| -------------------------------------------------------- | ----------- | ------------------------------------------------------------------------ | ----- |
| [meetily](https://github.com/Zackriya-Solutions/meetily) | MIT         | Transcripción en tiempo real, diarización, resumen local. **Rust-based** | ★10k  |
| [bark](https://github.com/suno-ai/bark)                  | MIT         | TTS generativo (texto → audio natural) — candidato para JarWinX Speech   | ★38k  |
| [ChatTTS](https://github.com/2noise/ChatTTS)             | CC BY-NC ⚠️ | TTS para diálogos — **excluido**: CC BY-NC no es OSI                     | ★38k  |

> ⚠️ **ChatTTS excluido**: Creative Commons BY-NC no es OSI-approved.
> Alternativa: Bark (MIT) o Kokoro (Apache-2.0, no en la lista pero recomendado).

#### Tier 4 / Addons — Productividad

| Proyecto                                                      | Licencia    | Relevancia WinX OS                                         | Stars |
| ------------------------------------------------------------- | ----------- | ---------------------------------------------------------- | ----- |
| [screenpipe](https://github.com/mediar-ai/screenpipe)         | MIT         | Historial de pantalla + mic 100% local con AI store propio | ★16k  |
| [khoj](https://github.com/khoj-ai/khoj)                       | AGPL-3.0 ⚠️ | Agente de investigación autónomo auto-alojado              | ★31k  |
| [mem0](https://github.com/mem0ai/mem0)                        | Apache-2.0  | Capa de memoria universal para agentes IA                  | ★41k  |
| [letta](https://github.com/letta-ai/letta)                    | Apache-2.0  | Agentes con memoria persistente y auto-mejora              | ★19k  |
| [anything-llm](https://github.com/Mintplex-Labs/anything-llm) | MIT         | RAG + agentes + builder no-code compatible MCP             | ★50k  |

> ⚠️ **khoj excluido del catálogo oficial WinX Store**: AGPL-3.0 en componentes
> kernel-space o Tier 1 está prohibido (copyleft fuerte). Como addon Tier 4
> distribuidlo por separado con aviso de licencia. En el Store oficial solo entran
> paquetes bajo licencias permitidas (ver `docs/06_Fuentes_OSS.md`).

#### Memoria y contexto persistente para JarWinX Shell

| Proyecto                                        | Licencia   | Aplicación WinX OS                                               |
| ----------------------------------------------- | ---------- | ---------------------------------------------------------------- |
| [mem0](https://github.com/mem0ai/mem0)          | Apache-2.0 | Memoria de usuario persistente para JarWinX Shell entre sesiones |
| [letta](https://github.com/letta-ai/letta)      | Apache-2.0 | Agentes con memoria de largo plazo y auto-mejora                 |
| [cognee](https://github.com/topoteretes/cognee) | Apache-2.0 | Memoria ligera (6 líneas de código) para agentes AKI             |

**Propuesta**: JarWinX Shell v1.1 añade una capa de **memoria persistente local**
usando SQLite cifrado en `~/.config/jarwinx/memory.db`. El esquema es compatible
con mem0 API para posibilitar migración futura. 100% local, cero red.

#### Seguridad y privacidad

| Proyecto                                            | Licencia   | Aplicación WinX OS                                                |
| --------------------------------------------------- | ---------- | ----------------------------------------------------------------- |
| [gitleaks](https://github.com/gitleaks/gitleaks)    | MIT        | Detección de secrets en repos — añadir como hook de CI            |
| [PentestGPT](https://github.com/GreyDGL/PentestGPT) | MIT        | Agente de pentesting LLM — candidato para WinX OS Security Tier 4 |
| [daytona](https://github.com/daytonaio/daytona)     | Apache-2.0 | Sandboxing de código ejecutado por agentes — refuerza modelo AKI  |

---

## 4. Innovaciones por tier — resumen ejecutivo

### Tier 0 — Kernel / AKI

| Innovación                                | Origen                    | Estado                            | Esfuerzo |
| ----------------------------------------- | ------------------------- | --------------------------------- | -------- |
| AKI Hooks System (pre/post tool)          | Goose hooks               | 🔵 Propuesta → ADR-0039           | M        |
| AKI MCP Marketplace metadata en `.wxpkg`  | Kilo Code MCP Marketplace | 🔵 Propuesta → ADR-0038           | S        |
| Auditoría enriquecida con contexto de app | Goose + Kilo Code         | 🔵 Propuesta → extender AKI audit | S        |

### Tier 1 — Sistema Base

| Innovación                               | Origen          | Estado                   | Esfuerzo |
| ---------------------------------------- | --------------- | ------------------------ | -------- |
| Gitleaks como hook en CI de `winxos-pkg` | MakeMoneyWithAI | 🔵 Propuesta → CI script | XS       |

### Tier 2 — Desktop

| Innovación                                         | Origen     | Estado                     | Esfuerzo |
| -------------------------------------------------- | ---------- | -------------------------- | -------- |
| Visual regression testing con capturas versionadas | Kilo Code  | 🔵 Propuesta → CI pipeline | S        |
| i18n `react-intl` estándar para apps `.wxapp`      | Goose i18n | 🟢 Actualizar AGENTS.md    | XS       |

### Tier 3 — Servicios

| Innovación                                               | Origen                 | Estado                         | Esfuerzo |
| -------------------------------------------------------- | ---------------------- | ------------------------------ | -------- |
| JarWinX Shell multi-modo (Plan/Code/Debug/Meet)          | Kilo Code modes        | 🔵 ADR-0038                    | M        |
| JarWinX Shell modo headless CI (`--headless`)            | Kilo Code `--auto`     | 🔵 Extender spec               | S        |
| JarWinX Shell perfiles empaquetados (`.wxpkg`)           | Goose custom distros   | 🔵 Propuesta                   | M        |
| Memoria persistente local (SQLite cifrado)               | mem0 / letta           | 🔵 Propuesta → v1.1            | M        |
| JarWinX Flow formato recipe `.jxf` (YAML)                | Goose recipe system    | 🔵 Integrar en ADR-0027        | M        |
| Inferencia Vulkan (AMD/Intel Arc sin ROCm)               | Goose Vulkan           | 🔵 Propuesta → winx-models pkg | S        |
| JarWinX Meet transcripción Rust-based                    | meetily (MIT, Rust)    | 🔵 Evaluar fork vs integración | L        |
| JarWinX Shell sesiones paralelas (worktrees)             | Kilo Code AgentManager | 🔵 Post-v1.0                   | XL       |
| System prompt propósito general (no solo código)         | Goose general-purpose  | 🔵 Actualizar spec             | XS       |
| Bark TTS como motor WinX OS Speech                       | MakeMoneyWithAI        | 🔵 Evaluar vs Kokoro           | M        |
| JarWinX Server: web-llm en iframe (in-browser inference) | web-llm (Apache-2.0)   | 🔵 Post-v1.0                   | L        |

### Tier 4 — Addons

| Innovación                                       | Origen          | Estado                   | Esfuerzo |
| ------------------------------------------------ | --------------- | ------------------------ | -------- |
| screenpipe.wxpkg (historial local pantalla+mic)  | MakeMoneyWithAI | 🔵 Evaluar privacidad    | M        |
| anything-llm.wxpkg (RAG + no-code agent builder) | MakeMoneyWithAI | 🔵 Evaluar licencia MIT  | M        |
| cognee.wxpkg (memoria ligera para agentes)       | MakeMoneyWithAI | 🔵 Apache-2.0 compatible | S        |

---

## 5. ADRs propuestos

Los siguientes ADRs deben crearse **antes de comenzar implementación**:

### ADR-0038 — JarWinX Shell multi-modo y MCP Marketplace

**Contexto**: JarWinX Shell es actualmente un agente de propósito general sin
modos especializados. Kilo Code demuestra que los modos mejoran la precisión
y reducen el contexto de tokens.

**Decisión propuesta**: Añadir tres modos (`plan`, `code`, `debug`) con perfiles
de whitelist AKI predefinidos y la infraestructura de MCP Marketplace integrada
en el WinX Store.

**Impacto**: Tier 3, JarWinX Shell. Compatible con Tier 0 AKI existente.

---

### ADR-0039 — AKI Hooks System

**Contexto**: El AKI actual ejecuta tools MCP sin puntos de extensión pre/post.
Goose demuestra que un sistema de hooks es esencial para validación de seguridad,
transformación de outputs y eventos inter-subsistema.

**Decisión propuesta**: Añadir trait `AkiHook` en Rust al broker AKI. Los hooks
se registran como módulos cargables (`.so`) firmados con la clave de release WinX OS.

**Impacto**: Tier 0 (AKI). Requiere revisión humana antes de merge (ver sección 8.3
de `PROJECT-GUIDELINES.md`).

---

### ADR-0040 — Memoria Persistente Local para JarWinX Shell

**Contexto**: JarWinX Shell no tiene memoria entre sesiones. El usuario repite
contexto en cada conversación. mem0 y letta demuestran el valor de memoria persistente
local para agentes.

**Decisión propuesta**: Añadir `~/.config/jarwinx/memory.db` (SQLite cifrado con
`sqlcipher`) como almacenamiento de memoria de usuario. API compatible con mem0
para facilitar migración. 100% local, sin red. El AKI tool `memory.*` controla
el acceso con confirmación del usuario en la primera vez.

**Impacto**: Tier 3. Nuevas tools AKI `memory.read`, `memory.write`, `memory.forget`
(requieren aprobación explícita del usuario).

---

## 6. Roadmap de integración

```
v1.0 (actual scope)
├── 🟢 i18n react-intl como estándar en AGENTS.md
└── 🟢 System prompt propósito general en spec JarWinX Shell

v1.1 (post-v1.0 MVP)
├── 🔵 ADR-0038: JarWinX Shell multi-modo + MCP Marketplace
├── 🔵 ADR-0039: AKI Hooks System
├── 🔵 ADR-0040: Memoria persistente local
├── 🔵 Inferencia Vulkan en winx-models.wxpkg
├── 🔵 JarWinX Shell modo headless (--headless flag)
└── 🔵 Formato recipe .jxf en JarWinX Flow (integrar en ADR-0027)

v1.2
├── 🔵 JarWinX Shell perfiles .wxpkg (developer/privacy/meeting/sysadmin)
├── 🔵 Visual regression testing en CI Tier 2
├── 🔵 screenpipe.wxpkg (Tier 4, opt-in, con consent UI)
└── 🔵 Bark TTS integración en WinX OS Speech

v1.3 (post-v1.0, innovaciones largas)
├── 🔵 JarWinX Shell sesiones paralelas (worktrees)
├── 🔵 JarWinX Meet transcripción Rust-based (evaluar meetily fork)
└── 🔵 JarWinX Server: web-llm in-browser inference
```

---

## 7. Dependencias excluidas y alternativas

| Proyecto                 | Licencia                | Motivo de exclusión                   | Alternativa WinX OS                                |
| ------------------------ | ----------------------- | ------------------------------------- | -------------------------------------------------- |
| n8n                      | Sustainable Use License | No OSI-approved                       | JarWinX Flow (MIT, ADR-0027)                       |
| ChatTTS                  | CC BY-NC                | No OSI-approved                       | Bark (MIT) o Kokoro (Apache-2.0)                   |
| Nmap                     | NPSL                    | No OSI-approved                       | Instalación manual fuera del Store                 |
| khoj                     | AGPL-3.0                | Copyleft fuerte — riesgo en Tier 0/1  | Addon Tier 4 con aviso, fuera del catálogo oficial |
| LangChain                | MIT                     | Dependencia externa cloud por defecto | Diseño propio AKI; solo como referencia            |
| APIs LLM propietarias de terceros | Propietario             | Requiere cuenta cloud                 | winx-models local (llama.cpp, MIT)                 |

---

## Notas para agentes IA

- Todo nuevo componente derivado de este análisis **debe** registrarse primero en
  `docs/10_Catalogo_Servicios.md` antes de crear código.
- Los ADRs propuestos (0019–0021) deben ser aprobados por `@core-team` antes de
  implementación; no codear sin ADR aceptado.
- Los hooks AKI (ADR-0039) afectan `kernel/aki/` → **requieren revisión humana**
  (ver restricciones de agentes en sección 8.3 de `.github/PROJECT-GUIDELINES.md`).
- Cualquier nueva dependencia OSS debe actualizarse en `docs/06_Fuentes_OSS.md`
  mediante PR separado.

---

**Última actualización**: 1 de junio de 2026
**Versión**: 1.0
