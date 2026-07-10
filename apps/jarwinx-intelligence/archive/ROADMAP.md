# ROADMAP — Incorporación de la filosofía REFACT en `intelligence`

> ⚠️ **DOCUMENTO HISTÓRICO / REFERENCIA ARQUITECTÓNICA (no planificar aquí).**
> Este `ROADMAP.md` v2.0 fue el plan base. Ha sido **superado** por
> [`ROADMAP-INTELLIGENCE.md`](ROADMAP-INTELLIGENCE.md) v3.1, que es la **única
> fuente de verdad** del plan de desarrollo activo (fusiona REFACT + AKI + el
> modelo empresarial phi4 + el pilar **Núcleo Vivo / autogobierno**).
> Conserva valor como mapeo detallado REFACT → intelligence (§8) y como
> contexto de diseño; las tareas, hitos y prioridades vigentes están en el
> documento canónico.

> Plan de evolución de la `.wxapp` **intelligence** para incorporar la
> arquitectura, las capacidades y la filosofía del proyecto **REFACT-MAIN**
> (`refact-lsp` + GUI React), manteniéndose 100 % dentro del modelo
> TypeScript/Bun/React/MUI del runtime **WinX OS JR** y del despliegue web
> sobre **JarWinX Server**.
> 
> Fuentes analizadas (revisión 2026-05-27, v2.0):
> 
> - `c:\Dell\Datos\prgs\refact-main\` (README.md, ROADMAP.md, DESCRIPCION_PROYECTO.md, AGENTS.md, `refact-agent/engine`, `refact-agent/gui` — incluye nuevos subsistemas `buddy/`, `agentic/`, `worktrees/`, `memories/`).
> - `c:\Dell\Datos\prgs\winx\` (AGENTS.md, `kernel/aki/`, `openapi/`, `docs/` — catálogo AKI v1.0 con 40 tools en 11 áreas, namespace `@winxos/*`).
> - `c:\Dell\Datos\prgs\intelligence\` (AGENTS.md, `apps/wxapps/intelligence/src/**`, manifest/wxapp).

---

## 0. Principio rector: **los MCPs de WinX son el núcleo**

> **El agente nace conectado al AKI de WinX.** Las herramientas que expone el
> kernel WinX (los "MCPs de WinX") son el set de capacidades **por defecto,
> pre-aprobadas y sin confirmación por uso**. Cualquier otra fuente de tools
> (MCP externos, MCP generados dinámicamente, providers BYOK) se construye
> **encima** de esta base, no la sustituye.

### 0.1 Modelo de confianza de tools

Existen **tres niveles de tools**, con políticas de aprobación distintas:

| Nivel                               | Origen                                                                                                                                                                                                                                                     | Aprobación                                                                                                                                                                                  | Sandbox                                                                             |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **L1 — AKI / WinX OS MCP (núcleo)** | Tools del kernel WinX OS expuestas por el AKI (catálogo v1.0 = 40 tools en 11 áreas: `fs`, `process`, `shell`, `net`, `reg`, `svc`, `pkg`, `display`, `audio`, `power`, `speech`), declaradas selectivamente en `wxapp.toml [app.permissions] aki = [...]` | **Pre-aprobadas en tiempo de instalación**. Ejecución directa sin diálogo, sin gate por uso.                                                                                                | Sandbox del kernel WinX OS (seccomp + namespaces + cgroups) — garantizado por el SO |
| **L2 — MCP externos**               | Servidores MCP declarados por el usuario en `~/.config/intelligence/mcp.d/*.yaml` validados contra `mcp_unified_schema.yaml` (stdio / SSE / WS / HTTP / UNIX socket)                                                                                       | Aprobación al añadir el servidor; tools individuales se ejecutan sin diálogo salvo que el catálogo del servidor las marque como destructivas. Args con rutas validados anti path-traversal. | Proceso del servidor MCP (su propio aislamiento)                                    |
| **L3 — MCP dinámicos**              | Tools generadas en runtime por `McpGenerator` (código JS evaluado)                                                                                                                                                                                         | **Aprobación humana obligatoria antes del registro** (ya implementado en `DynamicAkiBridge`); tras el registro, ejecución libre dentro del worker                                           | Web Worker + CSP estricta                                                           |

**Consecuencias prácticas**:

- L1 es el camino feliz: el agente puede leer ficheros, listar directorios,
  enviar notificaciones, copiar al portapapeles, etc. sin nunca preguntar.
  La confianza está concedida implícitamente por el usuario al instalar la
  app con esos permisos visibles en el manifest.
- L1 funciona idéntico en **nativo** (via `@winxos/aki` → UNIX socket
  `/run/winxos/aki.sock`) y en **web** (via `@winxos/web-bridge` → WS
  `WSS /api/aki` de `JarWinX-serverd`, restringido por la whitelist global
  en `jarwinx-server.toml`).
- El diálogo de confirmación humana (planificado en M2.2) se aplica **solo**
  a tools L2/L3 marcadas como destructivas y a tools L3 antes de su
  registro permanente. Nunca a L1.

### 0.2 Inversión de la jerarquía respecto a REFACT

REFACT trata el AKI como un transporte MCP más (Fase 4 de su roadmap).
En `intelligence` el AKI **es el punto de partida**, no un destino. El
resto del ecosistema MCP (stdio, SSE, dinámicos) son extensiones opcionales:

```
        ┌───────────────────────────────────┐
        │  Runtime del agente (intelligence)│
        └────────────────┬──────────────────┘
                         │
                ┌────────▼────────┐
                │   AKI Bridge    │  ◄── núcleo (L1)
                │  (sin gate)     │
                └────────┬────────┘
                         │
    ┌────────────┬───────┴────────┬────────────┐
    ▼            ▼                ▼            ▼
  @winxos/aki AKI sobre WSS    MCP externos   MCP dinámicos
  (nativo)    (web/JarWinX)    L2 (opt-in)    L3 (gate humano)
```

---

## 1. Filosofía de REFACT que adoptamos

| Principio REFACT                                                             | Cómo lo aplicaremos en `intelligence`                                                                                               |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Local-first**: todo estado en el FS del usuario, sin nube obligatoria      | Trayectorias, conocimiento, tareas, checkpoints persistidos vía `@winxos/fs` en `~/Documents/intelligence/` con escrituras atómicas |
| **Agnóstico de proveedor**: BYOK, 20+ familias de LLM                        | Capa `Provider` con adaptadores múltiples (OpenAI/Anthropic/Ollama/vLLM/LM Studio/Gemini/Groq/DeepSeek/Qwen/Kimi/JarWinX-models)    |
| **Modos de agente** (NO_TOOLS / EXPLORE / AGENT / TASK_PLANNER / TASK_AGENT) | Modos seleccionables en la UI con restricción de tools por modo                                                                     |
| **Streaming SSE con `seq` monotónico** + snapshot/reconnect                  | Bus de eventos del agente con secuencia, snapshots y reanudación tras desconexión                                                   |
| **Compresión de historial en 4 fases**                                       | Heurística + métricas de tokens reales (tokenizer JS)                                                                               |
| **Tools con confirmación humana** (`pause_required`)                         | UI de aprobación previa a ejecución de tools con efecto lateral                                                                     |
| **Trayectorias persistentes** con `version` y migración                      | `.json` por chat, escritura `.tmp` → `rename`                                                                                       |
| **Subagentes** secuenciales y paralelos                                      | Spawning de mini-loops ReAct dentro de Web Workers                                                                                  |
| **Checkpoints de workspace**                                                 | Snapshots de `~/Documents/intelligence/` con diff + restore                                                                         |
| **Knowledge graph + Tasks Kanban**                                           | Stores ya esbozados → enriquecer con UI                                                                                             |
| **AST + VecDB para contexto**                                                | tree-sitter-wasm + sqlite-vec WASM (o transformers.js) sobre OPFS                                                                   |
| **Sandbox de herramientas**                                                  | L1: sandbox del kernel WinX (gratis); L2: proceso del servidor MCP; L3: Web Worker + CSP estricta                                   |
| **Auditoría firmada** de invocaciones de tools                               | Log append-only en FS con hash Merkle — cubre L1, L2 y L3 sin excepción                                                             |
| **Privacidad por patrón** (`*.env`, secretos)                                | Filtros configurables en la capa de contexto                                                                                        |
| **Observabilidad** (tracing + métricas)                                      | `console.timing` + export OpenTelemetry-web opcional                                                                                |

---

## 2. Diagnóstico actual

### 2.1 Lo que YA existe en `intelligence`

| Módulo                                                                                    | Estado                                           | Inspirado en REFACT                                                                     |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `agent/ReActLoop.ts`                                                                      | Loop básico Reason→Act→Observe                   | Equivalente embrionario al modo `AGENT`                                                 |
| `agent/LlmClient.ts` + `JarWinXLlmClient.ts` + `MockLlmClient.ts` + `LlmClientFactory.ts` | 1 sola familia (OpenAI-compatible)               | Análogo a `providers/` pero monolítico                                                  |
| `agent/McpGenerator.ts` + `McpRegistry.ts`                                                | Generación dinámica de servidores MCP en runtime | Concepto NUEVO (REFACT solo consume MCP externos) — **ventaja diferencial a preservar** |
| `agent/DynamicAkiBridge.ts`                                                               | Puente AKI con descubrimiento dinámico           | Equivalente al transporte MCP UNIX-socket de REFACT                                     |
| `agent/ConversationStore` / `KnowledgeStore` / `FeedbackStore`                            | Stores en memoria                                | Embrión de trayectorias + knowledge + feedback de REFACT                                |
| `agent/WorkerSandbox.ts`                                                                  | Web Worker para ejecutar código de tools         | Análogo al sandbox seccomp del AKI en REFACT                                            |
| `agent/ToolEvaluator.ts`                                                                  | Heurística de elección de tool                   | Pieza nueva                                                                             |
| `components/{ChatView, ToolPanel, AgentLog, LoginView}`                                   | UI MUI v6 con `useWinXTheme`                     | GUI minimalista vs `refact-chat-js`                                                     |
| Tests `bun:test`: a11y, react-loop, mcp, phase4                                           | 4 suites                                         | Vitest equivalente                                                                      |

### 2.2 Lo que FALTA frente a REFACT

| Capacidad REFACT                                | Hueco en `intelligence`                           |
| ----------------------------------------------- | ------------------------------------------------- |
| Modos de agente (5)                             | Solo hay un loop genérico                         |
| Múltiples proveedores LLM                       | Solo OpenAI-compatible                            |
| Streaming con `seq`/snapshot/reconnect          | El streaming es lineal y no se recupera de cortes |
| Persistencia de trayectorias en FS              | Todo en memoria                                   |
| Compresión de historial multi-fase con métricas | No hay compresión                                 |
| Índice AST                                      | No existe                                         |
| VecDB / búsqueda semántica                      | No existe                                         |
| Knowledge graph visual                          | Solo Store                                        |
| Tasks Kanban                                    | No existe                                         |
| Checkpoints / rollback                          | No existe                                         |
| Subagentes paralelos                            | No existe                                         |
| Confirmación de tools antes de ejecutar         | No hay gate de aprobación                         |
| Auditoría firmada de tools                      | No hay log persistente                            |
| MCP externos vía stdio o SSE                    | Solo MCP autogenerados                            |
| Voz (TTS/STT)                                   | No usa `@winxos/speech`                           |
| Generación de commit messages, integración git  | No existe                                         |
| i18n                                            | No existe                                         |
| Observabilidad (métricas/trazas)                | No existe                                         |

### 2.3 Diferenciadores de `intelligence` que NO se pierden

- **MCP generator dinámico**: REFACT no lo tiene. Es una capacidad emergente única.
- **Dual target nativo + web** desde el primer día (REFACT lo plantea como Fase 4).
- **Tema WinX (Fluent) sincronizado** ya operativo (REFACT lo plantea para Fase 4.3).
- **Bundle ligero** (MUI v6 + Vite vs Radix UI + Vite del paquete refact-chat-js).

---

## 3. Visión objetivo

```
┌────────────────────────────────────────────────────────────────────┐
│  intelligence (.wxapp) — nativo WinX OS JR + web JarWinX Server   │
│                                                                    │
│  UI React 18 / MUI v6                                              │
│   ├─ ChatView (multi-hilo, SSE seq, snapshots, modos)              │
│   ├─ ToolPanel (registry + permisos + confirmación)                │
│   ├─ AgentLog (trayectoria + métricas + auditoría)                 │
│   ├─ KnowledgeView (grafo)                                         │
│   ├─ TasksView (Kanban)                                            │
│   ├─ CheckpointsView (diff + restore)                              │
│   └─ ProviderSetup (BYOK multi-proveedor)                          │
│                                                                    │
│  Núcleo del agente (TypeScript)                                    │
│   ├─ Modes:       no_tools | explore | agent | task_planner | task │
│   ├─ Providers:   OpenAI / Anthropic / Ollama / vLLM / JarWinX …   │
│   ├─ EventBus:    seq monótono, snapshot, reconnect                │
│   ├─ Trajectories: .json atómicas en FS via @winxos/fs             │
│   ├─ HistoryCompressor (4 fases + tokens reales)                   │
│   ├─ Tools:       registry declarativo + modo-gating + audit       │
│   ├─ MCP:         autogenerados (existente) + externos stdio/SSE   │
│   ├─ AKI Bridge:  ya operativo                                     │
│   ├─ AST:         tree-sitter-wasm                                 │
│   ├─ VecDB:       sqlite-vec WASM (OPFS) + embeddings local        │
│   ├─ Subagents:   Web Workers paralelos                            │
│   ├─ Knowledge:   grafo (existente) → persistido + UI              │
│   ├─ Tasks:       Kanban persistido                                │
│   ├─ Checkpoints: snapshots de ~/Documents/intelligence            │
│   └─ Audit:       append-only hashed log                           │
└────────────────────────────────────────────────────────────────────┘
```

---

## 4. Hitos

```
M0  Estabilización + migración nomenclatura WinX OS JR        (2 semanas)
M1  ★ Núcleo AKI/WinX OS MCP — descubrimiento, registry, UI  (3 semanas)
M2  Multi-proveedor + EventBus seq + Trayectorias persistidas (3 semanas)
M3  Modos de agente + confirmación L2/L3 + auditoría BLAKE2s  (3 semanas)
M4  Contexto inteligente: AST + VecDB + compresión            (4 semanas)
M5  Subagentes paralelos + Checkpoints + Worktrees + UI       (4 semanas)
M6  MCP externos (L2) completo + voz + commits + follow-ups   (3 semanas)
M7  Observabilidad + i18n + endurecimiento + WinX Store       (3 semanas)
M8  Buddy mode opt-in: workflows + observers + ledger         (4 semanas)
```

★ M1 es el milestone fundacional: a partir de él, el agente es plenamente
funcional sobre el set de tools del kernel WinX OS sin necesidad de nada más.

M8 es **opt-in (feature-flag OFF por defecto)**: incorpora el subsistema
"Buddy" inspirado en REFACT-MAIN (agente autónomo persistente con workflows
y observers en background). No es prerrequisito de ningún hito anterior.

Total estimado del plan: ~29 semanas de desarrollo continuo (25 base + 4 M8).

---

## 5. Fases detalladas

### Leyenda

| Símbolo | Significado              |
| ------- | ------------------------ |
| 🔴      | Bloqueante / fundacional |
| 🟡      | Mejora relevante         |
| 🟢      | Calidad de vida          |
| 🔵      | Investigación            |

---

### M0 — Estabilización + migración nomenclatura (precondición) ✅

> **Estado**: completado el 27-may-2026. Ver `docs/test-coverage-baseline-m0.md`
> para el snapshot de cobertura inicial.

| #   | Tarea                                                                                                                                                                                                                                                                                                | Notas                                             | Prio | Estado                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------- |
| 0.1 | Auditoría de cobertura de tests por módulo                                                                                                                                                                                                                                                           | Baseline antes de refactor                        | 🔴   | ✅ `docs/test-coverage-baseline-m0.md`                                                          |
| 0.2 | Mover stores en memoria a interfaces `Store<T>` con backend pluggable (`MemoryBackend`, `FsBackend`)                                                                                                                                                                                                 | Habilita persistencia sin reescribir consumidores | 🔴   | ✅ `agent/stores/Store.ts` (`MemoryStore` + `FsStore`); migración real de consumidores en M1.10 |
| 0.3 | Extraer tipos `Message`, `ToolCall`, `ToolResult`, `AgentEvent`, `ToolTrustLevel` a `src/agent/types.ts`                                                                                                                                                                                             | Tipado único compartido por loop, UI, stores      | 🔴   | ✅ barrel `agent/types.ts` reexportando tipos de cada submódulo                                 |
| 0.4 | `tsc --noEmit` con `strict` + `noUncheckedIndexedAccess` activado                                                                                                                                                                                                                                    | Endurecer types                                   | 🟡   | ✅ activado en `tsconfig.json`; sin errores                                                     |
| 0.5 | Re-organizar `src/agent/` en subcarpetas: `providers/`, `tools/`, `mcp/`, `stores/`, `runtime/`, `context/`, `bridge/`                                                                                                                                                                               | Escala mejor con lo que viene                     | 🟡   | ✅ 13 ficheros movidos; 9 ficheros con imports actualizados                                     |
| 0.6 | **Migración nomenclatura** — cambiar en todo el repo: `WinX-JR` → `WinX OS JR`, `WinX` (SO) → `WinX OS`, namespace `@winx/*` → `@winxos/*` (incluye renombrar `sdk/packages/@winx/` → `sdk/packages/@winxos/`), binario `winx-jr` → `winxos-jr` en `wxapp.toml`. Codemod simple + ajuste de imports. | Alinearse con `winx/AGENTS.md` v1.0               | 🔴   | ✅ 0 ocurrencias fuera de históricos en código                                                  |
| 0.7 | Auditar `apps/wxapps/intelligence/wxapp.toml` contra el schema oficial: confirmar IDs exactos de tools L1 (validar `fs.list_directory` vs `fs.list_dir` y resto del catálogo AKI v1.0); verificar sección `[app.web]` (ya presente, completar campos faltantes)                                      | Precondición de M1                                | 🔴   | ✅ comentario de auditoría en `wxapp.toml`; IDs alineados con `AGENTS.md §4.2`                  |
| 0.8 | Ampliar `WinXThemeTokens` (en `@winxos/web-bridge` o tipos locales) con `wallpaperUrl?: string` y `blurEnabled?: boolean`; mapearlos en `buildMuiTheme()` (background image en `Drawer/Paper` con `backdrop-filter: blur(...)`)                                                                      | Coherencia visual nuevos tokens WinX OS           | 🟡   | ✅ tokens en `types.ts` + `buildMuiTheme` aplica `Drawer/Paper` con wallpaper + blur            |

**Aceptación**: el árbol actual sigue funcionando idéntico, `bun test` pasa, types más estrictos, **0 ocurrencias de `WinX-JR` o `@winx/` fuera de históricos**, `wxapp.toml` validado.

---

### M1 — ★ Núcleo AKI / WinX OS MCP (milestone fundacional)

> **Objetivo**: dejar al agente plenamente operativo sobre las tools del kernel
> WinX OS sin gate de aprobación, en nativo y en web, con observabilidad y
> auditoría desde el primer turno. El catálogo AKI v1.0 contiene **40 tools en
> 11 áreas**; la app declarará solo el subconjunto mínimo necesario, pero el
> registry debe estar preparado para crecer sin cambios de código.

#### M1.1 Descubrimiento y registro de tools L1

| #   | Tarea                                                                                                                                                                                                                                                                                                | Detalle                                    | Prio |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---- |
| 1.1 | `AkiToolRegistry`: poblado automáticamente al arrancar invocando `aki.listTools()` del bridge base. **El registry NO asume un set fijo** — acepta cualquier subconjunto del catálogo v1.0 (40 tools en `fs`, `process`, `shell`, `net`, `reg`, `svc`, `pkg`, `display`, `audio`, `power`, `speech`). | Fuente única de verdad para tools L1       | 🔴   |
| 1.2 | Marcar cada tool descubierta con `trust: "L1"`, `source: "aki"`, `area: "fs"\|"process"\|...`, `requires_confirmation: false`                                                                                                                                                                        | Modelo §0.1 + agrupación por área para UI  | 🔴   |
| 1.3 | Validación cruzada: cada tool listada por `aki.listTools()` debe estar declarada en `wxapp.toml [app.permissions] aki`; warning en consola si hay desajuste; error si la app intenta invocar una tool no declarada                                                                                   | Garantía de coherencia                     | 🔴   |
| 1.4 | Hot-refresh del registry cuando el bridge emite `tools_changed` (si el AKI lo soporta)                                                                                                                                                                                                               | Adaptarse a permisos concedidos en runtime | 🟡   |
| 1.5 | Tests de contrato del bridge: mock `aki.listTools()` devolviendo el set declarado en `wxapp.toml` y verificar que el registry lo refleja 1:1; segundo test con un set ampliado (10 tools) y verificar que el registry escala                                                                         | Detección temprana de drift                | 🔴   |

#### M1.2 Ejecución directa sin gate

| #   | Tarea                                                                                                                           | Detalle                  | Prio |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- |
| 1.6 | `Runtime.invokeTool(toolId, args)`: si `tool.trust === "L1"`, ejecuta directamente sin emitir `pause_required`                  | Camino feliz documentado | 🔴   |
| 1.7 | Eventos `tool_call_started` / `tool_call_finished` se emiten siempre, también para L1 (observabilidad sin fricción)             | Sin saltarse logs        | 🔴   |
| 1.8 | Todas las invocaciones L1 entran al `AuditLog` (M3.3)                                                                           | Trazabilidad post-hoc    | 🔴   |
| 1.9 | Errores `AkiPermissionError` se propagan al log del agente y se exponen al LLM como observación de tool fallida (no como crash) | Resiliencia              | 🔴   |

#### M1.3 Tools L1 envueltas con tipos idiomáticos

Wrappers TypeScript sobre las tools AKI declaradas en `wxapp.toml`, con tipado fuerte y validación de args. Estos wrappers no añaden políticas — solo ergonomía:

| #    | Tool L1                                                                                | Wrapper propuesto                                                             | Prio |
| ---- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---- |
| 1.10 | `fs.read_file`                                                                         | `fs.readText(path): Promise<string>` + `fs.readBytes`                         | 🔴   |
| 1.11 | `fs.write_file`                                                                        | `fs.writeText(path, content)` con `atomicWriteJson` para JSON                 | 🔴   |
| 1.12 | `fs.list_directory` (o `fs.list_dir` según catálogo final)                             | `fs.list(path): Promise<DirEntry[]>` con tipado de `DirEntry`                 | 🔴   |
| 1.13 | `fs.stat`, `fs.glob`                                                                   | `fs.stat(path): Promise<StatInfo>`, `fs.glob(pattern): AsyncIterable<string>` | 🟡   |
| 1.14 | `fs.watch_directory`                                                                   | `fs.watch(path, onEvent): Unsubscribe` — sustituye polling planteado en M4.2  | 🟡   |
| 1.15 | `notifications.send`                                                                   | `notify({title, body, urgency?})`                                             | 🟡   |
| 1.16 | `clipboard.read` / `clipboard.write`                                                   | `clipboard.readText()` / `clipboard.writeText(s)`                             | 🟡   |
| 1.17 | Wrapper genérico `aki.invoke<T>(toolId, args)` para tools no envueltas individualmente | Escape hatch tipado                                                           | 🔴   |

#### M1.4 UI mínima del núcleo

| #    | Tarea                                                                                                                                                                   | Detalle                         | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---- |
| 1.18 | Panel **Tools** (ya existe `ToolPanel.tsx`) muestra tools agrupadas por **nivel de confianza** (L1 / L2 / L3) y por **área AKI** (fs / process / shell / ...) con badge | UX clara                        | 🔴   |
| 1.19 | Cada tool L1 muestra: nombre, descripción AKI, schema de args (collapsable), última invocación, ratio éxito/error                                                       | Confianza basada en datos       | 🟡   |
| 1.20 | Vista **Permissions**: lista los permisos AKI declarados en `wxapp.toml` con su estado real (concedido / denegado por el SO)                                            | Transparencia                   | 🟡   |
| 1.21 | Banner persistente "N tools del sistema disponibles · 0 requieren aprobación" en la cabecera del chat                                                                   | Refuerza el modelo de confianza | 🟢   |

#### M1.5 Coherencia nativo ↔ web

| #    | Tarea                                                                                                                                                      | Detalle                | Prio |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---- |
| 1.22 | Test e2e con `WINX_DEV_MOCK=1`: el set de tools L1 descubiertas es idéntico al set declarado en `wxapp.toml`                                               | Paridad                | 🔴   |
| 1.23 | Test e2e en modo web simulado: las tools L1 pasan por `@winxos/web-bridge` y respetan la whitelist global de `jarwinx-server.toml`                         | Defensa en profundidad | 🔴   |
| 1.24 | Documentar en README el mapping `wxapp.toml` → `jarwinx-server.toml [aki.whitelist]` que el admin de WinX OS debe mantener para que la app funcione en web | Operativo              | 🟡   |

**Aceptación M1**:

- [ ] Al iniciar la app, el `ToolPanel` lista las tools L1 declaradas en `wxapp.toml` (mínimo 6, escalable a 40 sin cambios de código) con badge "L1 · AKI" + área.
- [ ] El agente puede leer y escribir ficheros en `~/Documents/intelligence/`, listar directorios, notificar y usar el portapapeles **sin ningún diálogo**.
- [ ] El `AuditLog` registra cada invocación L1 (aunque el log no exista aún como UI, los append a `.ndjson` deben funcionar).
- [ ] Las pruebas e2e nativo + web pasan con el mismo set de tools.
- [ ] Banner "N tools del sistema disponibles · 0 requieren aprobación" visible en el chat.
- [ ] Tokens de tema `wallpaperUrl` y `blurEnabled` (M0.8) aplicados visualmente en `Drawer`/`Paper`.

---

### M2 — Multi-proveedor, EventBus con `seq`, Trayectorias persistidas

#### M2.1 Capa Provider

| #   | Tarea                                                                                                                                                                                                                                                                                                                                                                                   | Inspiración REFACT                              | Prio |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---- |
| 2.1 | Definir trait `LlmProvider` (`name`, `models`, `chat()`, `stream()`, `embeddings?`, `caps`)                                                                                                                                                                                                                                                                                             | `providers/`                                    | 🔴   |
| 2.2 | Implementar adapters: `OpenAIProvider`, `AnthropicProvider`, `OllamaProvider`, `VllmProvider`, `LmStudioProvider`, `JarWinXProvider` (**cliente HTTP a `http://localhost:11434/api/chat` del daemon `JarWinX-ollama`** — NO SDK in-process; comparte transporte con `OllamaProvider` y se diferencia solo por descubrimiento de modelos `JarWinX-models-*` vía L1 `pkg.list_installed`) | `providers/{anthropic,openai,ollama,vllm,…}.rs` | 🔴   |
| 2.3 | `ProviderRegistry` con descubrimiento desde config YAML del usuario (`~/.config/intelligence/providers.d/*.yaml`, leído via L1 `fs.read_file`)                                                                                                                                                                                                                                          | `providers.d/` de REFACT                        | 🟡   |
| 2.4 | UI **Provider Setup** (vista MUI con tabs por proveedor, formularios BYOK, OAuth donde aplique)                                                                                                                                                                                                                                                                                         | `features/Providers/`                           | 🟡   |
| 2.5 | Selector de modelo por defecto para `chat`, `tools`, `reasoning`, `embeddings` (4 slots)                                                                                                                                                                                                                                                                                                | Mismo patrón REFACT                             | 🟡   |
| 2.6 | Fallback multi-proveedor con backoff exponencial ante 429/503                                                                                                                                                                                                                                                                                                                           | Roadmap REFACT #25                              | 🟡   |
| 2.7 | Tokenizador local (`tiktoken` WASM o `gpt-tokenizer`) usado por compresión y estimación de coste                                                                                                                                                                                                                                                                                        | `chat/history_limit.rs`                         | 🟡   |

#### M2.2 EventBus + Streaming

| #     | Tarea                                                                                                                                                                                                                                                                                                                                                   | Detalle                      | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---- |
| 2.8   | `AgentEventBus`: emite eventos con `seq: number` monótono                                                                                                                                                                                                                                                                                               | Equivalente al SSE de REFACT | 🔴   |
| 2.9   | Eventos: `snapshot`, `stream_started`, `stream_delta`, `stream_finished`, `message_added`, `message_updated`, `tool_call_started`, `tool_call_finished`, `pause_required`, `pause_cleared`, `thread_updated`                                                                                                                                            | Idéntico set REFACT          | 🔴   |
| 2.10  | UI consume eventos con hook `useAgentStream(threadId)`; ante gap o desconexión, solicita snapshot                                                                                                                                                                                                                                                       | `chats/subscribe` reconnect  | 🔴   |
| 2.11  | Soporte de **pausa / reanudación** del loop ReAct                                                                                                                                                                                                                                                                                                       | `Idle → Generating → Paused` | 🟡   |
| 2.12  | Edición de mensajes pasados (re-fork del hilo desde mensaje N)                                                                                                                                                                                                                                                                                          | REFACT lo soporta            | 🟢   |
| 2.12b | **Suscripción a `WSS /api/events` de JarWinX Server** desde el `AgentEventBus`: reenviar eventos `theme.changed`, `notification`, `power_state_changed` (→ pausar subagentes en M5.1), `network_state_changed` (→ modo offline: deshabilitar providers cloud + transportes MCP L2 SSE/WS si `connected=false`), `app_launched`, `service_state_changed` | Reactivo al estado del SO    | 🟡   |

#### M2.3 Trayectorias persistidas (usando núcleo L1)

| #    | Tarea                                                                                                                                                   | Detalle                             | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ---- |
| 2.13 | `TrajectoryStore` con backend FS sobre **tools L1** (`fs.writeText` / `fs.readText` / `fs.list`): `~/Documents/intelligence/trajectories/{chatId}.json` | `.refact/trajectories/` — sin gates | 🔴   |
| 2.14 | Escritura atómica `.tmp` → `rename` (helper `atomicWriteJson`)                                                                                          | Patrón REFACT                       | 🔴   |
| 2.15 | Esquema con `version: number` + migrador `migrateTrajectory(v0→v1)`                                                                                     | Roadmap REFACT #5                   | 🟡   |
| 2.16 | Listado / búsqueda de trayectorias en la UI (sidebar)                                                                                                   | Equivalente a "history"             | 🟡   |
| 2.17 | Compresión / archivado de trayectorias > 30 días (opcional)                                                                                             | —                                   | 🟢   |

**Aceptación M2**: usuario configura Ollama local desde la UI, lanza chat, cierra app, reabre, recupera el hilo intacto. Toda persistencia pasa por tools L1 sin diálogos.

---

### M3 — Modos de agente, confirmación humana (L2/L3), auditoría

#### M3.1 Modos

| #   | Tarea                                                                                                                                                                | Detalle                  | Prio |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- |
| 3.1 | Enum `AgentMode = "no_tools" \| "explore" \| "agent" \| "task_planner" \| "task_agent"`                                                                              | REFACT idéntico          | 🔴   |
| 3.2 | Refactor de `ReActLoop` → `Runtime` que recibe `mode` y `ToolRegistry` filtrado                                                                                      | Modelo REFACT            | 🔴   |
| 3.3 | `ToolRegistry.forMode(mode)` aplica whitelist por modo. **Las tools L1 de lectura están disponibles en TODOS los modos** (incluido `no_tools` para el contexto base) | `tools/tools_list.rs`    | 🔴   |
| 3.4 | Selector de modo en la cabecera del chat (MUI ToggleButtonGroup)                                                                                                     | UI                       | 🟡   |
| 3.5 | Prompts del sistema por modo en `agent/prompts/{mode}.md` cargados al inicio                                                                                         | `yaml_configs/defaults/` | 🟡   |

#### M3.2 Confirmación de tools (solo L2 y L3)

> **L1 NO entra aquí**: las tools del AKI se ejecutan siempre sin diálogo.
> Esta sub-fase regula exclusivamente los niveles L2 (MCP externos
> destructivos) y L3 (MCP dinámicos previos a su registro).

| #     | Tarea                                                                                                                                                                                                                                        | Detalle                                | Prio |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ---- |
| 3.6   | Cada definición de tool L2/L3 declara `requires_confirmation: boolean \| "first_time" \| "always"` (las L1 ignoran este campo)                                                                                                               | Manifesto AKI (AGENTS.md §4.2)         | 🔴   |
| 3.7   | Antes de ejecutar una tool L2/L3 marcada, emitir `pause_required` con payload (`tool`, `args`, `risk`, `trust_level`)                                                                                                                        | REFACT                                 | 🔴   |
| 3.8   | UI `ToolConfirmationDialog` (MUI Dialog) con Aceptar/Rechazar/Editar args y badge del nivel de confianza                                                                                                                                     | —                                      | 🔴   |
| 3.9   | Persistencia de decisiones `first_time` en `~/.config/intelligence/tool-policies.json` (vía L1)                                                                                                                                              | —                                      | 🟡   |
| 3.10  | Política por defecto: "deny" para tools L3 no aprobadas; "prompt" para L2 destructivas; "allow" para L1 (siempre) y L2 no destructivas                                                                                                       | Defensa en profundidad                 | 🔴   |
| 3.10b | **Validador anti path-traversal** para args de tools L2/L3 que reciban paths (port de `mcp_path_resolution.rs` de REFACT-MAIN): normalizar, rechazar `..`, rechazar absolutos fuera de `~/Documents/intelligence/` salvo whitelist explícita | Seguridad crítica de superficie MCP    | 🔴   |
| 3.10c | `agent.mode_transition()` — el LLM puede proponer cambio de modo (p.ej. `explore` → `agent`); la UI confirma con `ModeTransitionDialog` antes de aplicar                                                                                     | UX REFACT `agentic/mode_transition.rs` | 🟢   |

#### M3.3 Auditoría firmada (cubre L1 + L2 + L3)

| #    | Tarea                                                                                                                                                                                                                                                                                                               | Detalle               | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---- |
| 3.11 | `AuditLog` append-only en `~/Documents/intelligence/audit/YYYY-MM-DD.log.ndjson` vía L1 `fs.writeText`                                                                                                                                                                                                              | REFACT Roadmap #33    | 🟡   |
| 3.12 | Cada entrada: `ts`, `chatId`, `tool`, `trust_level`, `args` (hashed si sensibles), `result_hash`, `prev_entry_hash`. **Hash-chain con BLAKE2s** (no SHA-256 ni Merkle genérico) para alinearse con `/var/log/winxos/aki-audit.log` del kernel WinX OS — permite reconciliación cruzada de eventos L1 entre app y SO | Mismo formato que AKI | 🟡   |
| 3.13 | Verificador `audit:verify` (script Bun) que recorre la cadena                                                                                                                                                                                                                                                       | —                     | 🟢   |
| 3.14 | Vista UI **Audit** con filtros por nivel de confianza y exportación CSV                                                                                                                                                                                                                                             | —                     | 🟢   |

**Aceptación M3**: cambiar de `EXPLORE` a `AGENT` cambia el set de tools disponibles; ejecutar `fs.write_file` (L1) **NO** muestra diálogo y queda registrada en el audit; ejecutar una tool L2 marcada como destructiva sí muestra diálogo; log de audit verificable.

---

### M4 — Contexto inteligente (AST + VecDB + compresión)

#### M4.1 Tokenizer y compresión

| #   | Tarea                                                                                                                                     | Detalle                 | Prio |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---- |
| 4.1 | `HistoryCompressor` con 4 fases idénticas a REFACT: dedup ficheros / compresión resultados / corrección tool-call huérfanos / límite duro | `chat/history_limit.rs` | 🔴   |
| 4.2 | Niveles `Absent → Low → Medium → High` configurables por modelo (límite de contexto)                                                      | REFACT                  | 🔴   |
| 4.3 | Métricas observables por compresión (`tokens_before`, `tokens_after`, `phase_applied`) emitidas al EventBus                               | Roadmap REFACT #3       | 🟡   |

#### M4.2 AST con tree-sitter WASM

| #   | Tarea                                                                                                                                                         | Detalle                         | Prio |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---- |
| 4.4 | Integrar `web-tree-sitter` (WASM) en el agente                                                                                                                | REFACT usa nativo               | 🔴   |
| 4.5 | Cargar grammars: TS, JS, Python, Rust, Java, C, C++, Go, Markdown, JSON, TOML                                                                                 | REFACT: 8 + GO/Ruby/PHP roadmap | 🔴   |
| 4.6 | `AstIndex` con `definitions(path)`, `references(symbol)`, `outline(path)`                                                                                     | REFACT `ast/`                   | 🔴   |
| 4.7 | Tools `ast.definition`, `ast.references`, `ast.outline` (nivel L2 — son tools del agente, no del kernel)                                                      | REFACT homólogas                | 🟡   |
| 4.8 | Indexado **incremental** por fichero modificado usando la tool L1 `fs.watch_directory` (catálogo AKI v1.0) vía el wrapper `fs.watch()` de M1.14 — sin polling | Roadmap REFACT #28              | 🟡   |

#### M4.3 VecDB y búsqueda semántica

| #    | Tarea                                                                                                                                                | Detalle                    | Prio |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---- |
| 4.9  | Integrar `sqlite-vec` WASM sobre OPFS (Origin Private File System) en web; en nativo, fichero `~/Documents/intelligence/vecdb.sqlite` escrito vía L1 | REFACT usa SQLite + vec0   | 🔴   |
| 4.10 | Generador de embeddings local: `transformers.js` con `nomic-embed-text` o `all-MiniLM-L6-v2` (≈25 MB)                                                | Default offline            | 🔴   |
| 4.11 | Cache de embeddings por hash de contenido                                                                                                            | Roadmap REFACT #30         | 🟡   |
| 4.12 | Tool `vec.search(query, k)` y `vec.index(path)` (L2)                                                                                                 | REFACT `tool_search`       | 🟡   |
| 4.13 | Modo "RAG automático": antes de cada turno, inyectar top-k chunks del workspace relevantes                                                           | REFACT context preparation | 🟡   |
| 4.14 | Filtros de privacidad por glob (`*.env`, `*secret*`, `node_modules/**`)                                                                              | Roadmap REFACT #35         | 🟡   |

**Aceptación M4**: contar con `vec.search` sobre carpeta de pruebas devolviendo top-5 fragmentos; compresión activa visible en panel.

---

### M5 — Subagentes, checkpoints, knowledge, tasks

#### M5.1 Subagentes

| #   | Tarea                                                                                                                                                                                                                         | Detalle                 | Prio |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---- |
| 5.1 | `Subagent` = `Runtime` independiente que corre en Web Worker, hereda el bridge AKI del padre (acceso a tools L1). **Reacciona al evento `power_state_changed`** (M2.12b) pausando automáticamente si el equipo entra en sleep | REFACT `subchat_update` | 🔴   |
| 5.2 | Tool `subagent.spawn({mode, prompt, tools_allowed, parallel: bool})`                                                                                                                                                          | Roadmap REFACT #17      | 🔴   |
| 5.3 | Coordinador con `Promise.all` para subagentes paralelos                                                                                                                                                                       | —                       | 🟡   |
| 5.4 | UI **AgentLog** anidada (árbol de hilos hijos)                                                                                                                                                                                | —                       | 🟡   |

#### M5.2 Checkpoints

| #   | Tarea                                                                                                                 | Detalle             | Prio |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------- | ---- |
| 5.5 | `CheckpointStore`: snapshot del directorio de trabajo de la app (`~/Documents/intelligence/workspace/`) vía L1 `fs.*` | REFACT shadow repos | 🟡   |
| 5.6 | Diff entre checkpoint y estado actual (usar `diff-match-patch` o `jsdiff`)                                            | —                   | 🟡   |
| 5.7 | UI **Checkpoints** con preview y botón Restore (confirmación obligatoria — acción humana, no de tool)                 | REFACT homólogo     | 🟡   |
| 5.8 | Checkpoint automático antes de cada tool destructiva                                                                  | —                   | 🟢   |

#### M5.3 Knowledge Graph

| #    | Tarea                                                                     | Detalle                     | Prio |
| ---- | ------------------------------------------------------------------------- | --------------------------- | ---- |
| 5.9  | Persistir `KnowledgeStore` en FS (`knowledge/*.json`) vía L1              | REFACT `knowledge_graph/`   | 🟡   |
| 5.10 | Vista de grafo con `react-flow` (nodos = conceptos, aristas = relaciones) | REFACT `features/Knowledge` | 🟡   |
| 5.11 | Tool `knowledge.add(concept, relations)` y `knowledge.query(concept)`     | —                           | 🟢   |

#### M5.4 Tasks Kanban

| #    | Tarea                                                                        | Detalle         | Prio |
| ---- | ---------------------------------------------------------------------------- | --------------- | ---- |
| 5.12 | `TaskStore` con estados `planning → active → paused → completed → abandoned` | REFACT `tasks/` | 🟡   |
| 5.13 | UI **Tasks** Kanban (MUI + drag&drop con `@dnd-kit`)                         | REFACT homólogo | 🟡   |
| 5.14 | Modo `task_planner` puebla tareas; modo `task_agent` ejecuta una tarjeta     | REFACT          | 🟡   |
| 5.15 | Tool `tasks.create/move/complete`                                            | —               | 🟢   |

#### M5.5 Worktrees (multi-workspace)

| #    | Tarea                                                                                                                                           | Detalle                                    | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---- |
| 5.16 | `WorktreeManager` con `list/switch/create` operando sobre `~/Documents/intelligence/workspaces/*` vía L1 `fs.list_directory` + `fs.glob`        | Adaptado de REFACT `engine/src/worktrees/` | 🟡   |
| 5.17 | Cambio de workspace activo sin reiniciar el runtime: invalidar caches (AST, VecDB), revalidar permisos, emitir `workspace_switched` en EventBus | REFACT homológico                          | 🟡   |
| 5.18 | UI **WorkspaceSwitcher** en cabecera (dropdown MUI)                                                                                             | —                                          | 🟡   |

#### M5.6 Trajectory memos

| #    | Tarea                                                                                                                                      | Detalle                                      | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ---- |
| 5.19 | Sub-store `TrajectoryMemoStore` sobre `TrajectoryStore` (M2.13): resúmenes, marcadores, checkpoints semánticos asociados a una trayectoria | REFACT `memories.rs` + `trajectory_memos.rs` | 🟢   |
| 5.20 | UI: timeline de memos por hilo                                                                                                             | —                                            | 🟢   |

**Aceptación M5**: spawn de 2 subagentes en paralelo desde un planner; crear checkpoint, modificar ficheros, restaurar y verificar diff; cambiar de workspace sin reiniciar y ver que el AST se recomputa solo para el nuevo árbol; pausa automática de subagentes al entrar el equipo en sleep.

---

### M6 — Integraciones MCP externas (L2), voz, VCS

#### M6.1 MCP externos (sin perder el generador dinámico)

| #    | Tarea                                                                                                                                                        | Detalle                                           | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ---- |
| 6.1  | Transporte MCP **stdio** sobre procesos hijos vía AKI tool L1 `process.start` (declarar `process.*` en `wxapp.toml` cuando aplique) — sin salir del sandbox  | REFACT `integr_mcp_stdio.rs`                      | 🔴   |
| 6.2  | Transporte MCP **SSE** sobre `fetch` con `EventSource`                                                                                                       | REFACT `integr_mcp_sse.rs`                        | 🔴   |
| 6.3  | Transporte MCP **WebSocket** (caso navegador puro)                                                                                                           | Variante para modo web                            | 🟡   |
| 6.3b | Transporte MCP **HTTP** independiente de SSE                                                                                                                 | REFACT `integr_mcp_http.rs`                       | 🟡   |
| 6.3c | Adoptar `mcp_unified_schema.yaml` (REFACT-MAIN) como fuente de verdad para configs en `~/.config/intelligence/mcp.d/*.yaml`; validar con Zod o Ajv al cargar | Validación declarativa                            | 🟡   |
| 6.4  | Catálogo en `~/.config/intelligence/mcp.d/*.yaml`: comando, args, env, transporte, `auto_approve: bool`                                                      | REFACT                                            | 🟡   |
| 6.5  | UI **MCP Servers** (lista, health, tools expuestas con badge L2, log, métricas por transporte)                                                               | REFACT `features/Integrations` + `mcp_metrics.rs` | 🟡   |
| 6.6  | El **McpGenerator dinámico** existente convive: actúa como "generador local" — produce tools L3                                                              | Diferencial preservado                            | 🔴   |
| 6.6b | Soporte de **MCP Prompts** (templates server-side) — invocables desde el chat como `/prompt nombre`                                                          | REFACT `mcp_prompts.rs`                           | 🟡   |
| 6.6c | Soporte de **MCP Resources** (URIs servidas por el server) — visibles en `ToolPanel` como source disponibles para el contexto                                | REFACT `mcp_resources.rs`                         | 🟡   |
| 6.6d | Soporte de **MCP Sampling** (el server pide al cliente que llame al LLM) — puente al `ProviderRegistry` activo                                               | REFACT `mcp_sampling.rs`                          | 🟡   |
| 6.6e | `agent.followup_suggestions(threadId)` — generar 2-3 prompts sugeridos tras cada respuesta, mostrados como chips MUI bajo el último mensaje                  | REFACT `agentic/generate_follow_up_message.rs`    | 🟡   |

#### M6.2 Integraciones VCS

| #   | Tarea                                                                                      | Detalle       | Prio |
| --- | ------------------------------------------------------------------------------------------ | ------------- | ---- |
| 6.7 | Cliente Git mínimo (usar `isomorphic-git` o delegar en AKI `git.*` si existe como tool L1) | REFACT `git/` | 🟡   |
| 6.8 | Tool `git.status / git.diff / git.commit_message_generate`                                 | REFACT        | 🟡   |
| 6.9 | UI panel "Code Review" con diff y aprobación                                               | REFACT        | 🟢   |

#### M6.3 Voz

| #    | Tarea                                                                                   | Detalle        | Prio |
| ---- | --------------------------------------------------------------------------------------- | -------------- | ---- |
| 6.10 | Integrar `@winxos/speech` para TTS de respuestas (L1 si está declarado en `wxapp.toml`) | AGENTS.md §5.6 | 🟡   |
| 6.11 | STT con dictado al input del chat                                                       | —              | 🟡   |
| 6.12 | Push-to-talk con confirmación visual                                                    | —              | 🟢   |

**Aceptación M6**: conectar a un servidor MCP filesystem-mcp externo y ver sus tools listadas en `ToolPanel` con badge "L2"; dictar un prompt y oír respuesta.

---

### M7 — Observabilidad, i18n, endurecimiento, distribución

| #    | Tarea                                                                                                                                                                                                 | Detalle            | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---- |
| 7.1  | Instrumentación con `console.timing` + helpers `withSpan(name, fn)`                                                                                                                                   | REFACT roadmap #40 | 🟡   |
| 7.2  | Export OpenTelemetry-web opcional → OTLP HTTP                                                                                                                                                         | —                  | 🟢   |
| 7.3  | Métricas Prometheus-style expuestas en dev mode (`/__metrics`)                                                                                                                                        | Roadmap REFACT #41 | 🟢   |
| 7.4  | i18n con `react-i18next`: ES + EN + FR mínimo                                                                                                                                                         | Roadmap REFACT #10 | 🟡   |
| 7.5  | Auditoría de a11y (axe-core CI) en todos los componentes nuevos                                                                                                                                       | —                  | 🔴   |
| 7.6  | Endurecimiento CSP: revisar `index.html` para permitir solo `'self'` y `wss://localhost:18443`                                                                                                        | AGENTS.md §12      | 🔴   |
| 7.7  | Empaquetado `.wxpkg` reproducible con SBOM SPDX                                                                                                                                                       | AGENTS.md §11      | 🔴   |
| 7.8  | Publicación en WinX Store (catálogo `community`)                                                                                                                                                      | Roadmap REFACT #50 | 🟡   |
| 7.9  | Storybook para componentes públicos                                                                                                                                                                   | Roadmap REFACT #12 | 🟢   |
| 7.10 | Modo CLI `intelligence-cli` (binario Bun) para invocar el agente sin UI                                                                                                                               | Roadmap REFACT #36 | 🟢   |
| 7.11 | Mensajería README/Store: enfatizar que el **MCP generator dinámico (L3)** es nuestro único diferencial frente a REFACT-MAIN (que adopta AKI y JarWinX en su Fase 4 pero **no genera MCP en runtime**) | Posicionamiento    | 🟢   |

**Aceptación M7**: paquete `.wxpkg` firmado y verificado; cobertura a11y sin violaciones WCAG 2.1 AA; UI en 3 idiomas.

---

### M8 — Buddy mode (opt-in, feature-flag, post-M7)

> Subsistema inspirado en `refact-agent/engine/src/buddy/` (22 módulos)
> de REFACT-MAIN: agente persistente autónomo con workflows + observers +
> jobs en background. **Feature-flag OFF por defecto** — orientado a uso
> personal/power-user; desactivable para entornos enterprise.

| #   | Tarea                                                                                                                                                                             | Detalle                                                     | Prio |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---- |
| 8.1 | Esqueleto `src/agent/buddy/` con `Actor` + `Scheduler` + `EventBus` dedicado (separado del bus principal)                                                                         | REFACT `buddy/actor.rs`, `runtime_queue.rs`, `scheduler.rs` | 🟡   |
| 8.2 | 3 workflows mínimos: `security_whisperer` (revisión proactiva de configs/permisos), `error_detective` (correlación de errores), `memory_gardener` (refresh/archivo de memos M5.6) | Workflows seleccionados de los 11 de REFACT                 | 🟡   |
| 8.3 | Observers core: `provider_health` (latencia/errores por provider), `trajectory_clutter` (detección de hilos abandonados)                                                          | REFACT `observers/`                                         | 🟡   |
| 8.4 | `conversation_ledger` reutilizando `AuditLog` (M3.3, BLAKE2s) como backend                                                                                                        | REFACT `buddy/conversation_ledger.rs`                       | 🟡   |
| 8.5 | `drafts` store (extiende stores M5): buffer de respuestas/sugerencias del Buddy antes de enviarse al usuario                                                                      | REFACT `buddy/drafts.rs`                                    | 🟢   |
| 8.6 | Clasificación semántica `Fact / Opportunity / Issue / Pulse` sobre eventos del bus Buddy                                                                                          | REFACT taxonomía                                            | 🟡   |
| 8.7 | UI `BuddyPanel` (lateral colapsable): actividades en curso, salud, sugerencias proactivas                                                                                         | —                                                           | 🟡   |
| 8.8 | Gamificación / pet tamagotchi (`Egg → Hatch → Sprite → Imp → Daemon → Sage → Archon`, XP, care/neglect score) — **feature-flag separado OFF por defecto** dentro del Buddy mode   | Enterprise-friendly                                         | 🟢   |

**Aceptación M8**:

- [ ] Buddy desactivado: app idéntica a M7, **0 overhead** (verificable por bundle size + CPU idle).
- [ ] Buddy activado: `BuddyPanel` muestra los 3 workflows registrados y al menos un observer emite un evento clasificado en 24h de uso simulado.
- [ ] `conversation_ledger` escribe en el mismo formato BLAKE2s NDJSON que `AuditLog`.
- [ ] Pet/gamification opcional, completamente apagable sin desactivar el resto del Buddy.

---

## 6. Estructura objetivo de `src/agent/`

```
src/agent/
├── types.ts                 # Message, ToolCall, AgentEvent, ToolTrustLevel …
├── runtime/
│   ├── Runtime.ts           # ex-ReActLoop, parametrizado por mode
│   ├── EventBus.ts          # seq, snapshot, reconnect
│   ├── HistoryCompressor.ts # 4 fases
│   └── Tokenizer.ts         # tiktoken wasm
├── modes/
│   ├── no_tools.ts
│   ├── explore.ts
│   ├── agent.ts
│   ├── task_planner.ts
│   └── task_agent.ts
├── providers/
│   ├── Provider.ts          # interface
│   ├── OpenAIProvider.ts
│   ├── AnthropicProvider.ts
│   ├── OllamaProvider.ts
│   ├── VllmProvider.ts
│   ├── LmStudioProvider.ts
│   ├── JarWinXProvider.ts   # ex-JarWinXLlmClient
│   └── ProviderRegistry.ts
├── tools/
│   ├── Tool.ts              # { id, trust: L1|L2|L3, requires_confirmation, modes, run }
│   ├── ToolRegistry.ts      # unifica L1+L2+L3 con badge
│   ├── aki/                 # ★ NÚCLEO L1
│   │   ├── AkiToolRegistry.ts # descubrimiento desde aki.listTools()
│   │   └── wrappers/        # ergonomía tipada sobre cada tool L1
│   │       ├── fs.ts
│   │       ├── notifications.ts
│   │       └── clipboard.ts
│   ├── builtin/             # tools del agente (L2: ast, vec, subagent, tasks…)
│   │   ├── ast.ts
│   │   ├── vec.ts
│   │   ├── subagent.ts
│   │   ├── tasks.ts
│   │   ├── knowledge.ts
│   │   ├── checkpoints.ts
│   │   └── git.ts
│   └── ToolEvaluator.ts     # existente, adaptado
├── mcp/
│   ├── McpTransport.ts      # interface (L2)
│   ├── transports/
│   │   ├── StdioTransport.ts
│   │   ├── SseTransport.ts
│   │   └── WebSocketTransport.ts
│   ├── McpRegistry.ts       # existente, ampliado (L2)
│   └── generator/           # L3
│       ├── McpGenerator.ts  # existente — diferencial
│       └── WorkerSandbox.ts # existente
├── context/
│   ├── AstIndex.ts          # tree-sitter-wasm
│   ├── VecDb.ts             # sqlite-vec + transformers.js
│   ├── Embedder.ts
│   └── PrivacyFilter.ts
├── stores/
│   ├── Store.ts             # interface + Memory/Fs backends
│   ├── TrajectoryStore.ts
│   ├── KnowledgeStore.ts    # existente, persistido
│   ├── TaskStore.ts
│   ├── CheckpointStore.ts
│   ├── FeedbackStore.ts     # existente
│   └── AuditLog.ts          # cubre L1+L2+L3 (BLAKE2s NDJSON)
├── worktrees/
│   └── WorktreeManager.ts   # M5.5
├── buddy/                   # M8 — opt-in
│   ├── Actor.ts
│   ├── Scheduler.ts
│   ├── BuddyEventBus.ts
│   ├── workflows/           # security_whisperer, error_detective, memory_gardener
│   ├── observers/           # provider_health, trajectory_clutter
│   ├── ConversationLedger.ts
│   └── DraftsStore.ts
└── bridge/
    └── AkiBridge.ts         # ex-DynamicAkiBridge (núcleo L1)
```

---

## 7. Estructura objetivo de `src/components/`

```
src/components/
├── chat/
│   ├── ChatView.tsx              # existente, multi-thread
│   ├── ThreadSidebar.tsx
│   ├── MessageList.tsx
│   ├── MessageInput.tsx
│   ├── ToolConfirmationDialog.tsx
│   └── ModeSelector.tsx
├── tools/
│   ├── ToolPanel.tsx             # existente, ampliado
│   └── ToolDetails.tsx
├── agent/
│   ├── AgentLog.tsx              # existente, anidado
│   └── MetricsPanel.tsx
├── providers/
│   ├── ProviderSetup.tsx
│   └── ProviderCard.tsx
├── mcp/
│   ├── McpList.tsx
│   └── McpDetails.tsx
├── knowledge/
│   ├── KnowledgeView.tsx
│   └── KnowledgeGraph.tsx        # react-flow
├── tasks/
│   ├── TasksView.tsx
│   └── TaskCard.tsx
├── checkpoints/
│   └── CheckpointsView.tsx
├── audit/
│   └── AuditView.tsx
├── settings/
│   └── SettingsView.tsx
└── LoginView.tsx                 # existente
```

---

## 8. Mapping detallado REFACT → intelligence

| Concepto REFACT                          | Fichero / módulo REFACT                                                             | Equivalente propuesto en `intelligence`                                                    |
| ---------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `refact-lsp` motor Rust                  | `refact-agent/engine/src/main.rs`                                                   | `src/agent/runtime/Runtime.ts` ejecutándose en proceso WinX OS JR o Web Worker             |
| HTTP API `/v1/*`                         | `engine/src/http/routers/v1/`                                                       | Llamadas directas in-process en TS (no necesitamos HTTP propio)                            |
| SSE `/chats/subscribe`                   | `engine/src/http/routers/v1/chat/`                                                  | `AgentEventBus` con `EventTarget` + `useAgentStream` hook                                  |
| Sesiones de chat                         | `engine/src/chat/sessions.rs`                                                       | `TrajectoryStore` + `Thread` en `Runtime`                                                  |
| Compresión 4 fases                       | `engine/src/chat/history_limit.rs`                                                  | `runtime/HistoryCompressor.ts`                                                             |
| Modos                                    | `engine/src/yaml_configs/defaults/modes.yaml`                                       | `modes/*.ts`                                                                               |
| Providers                                | `engine/src/providers/*.rs`                                                         | `providers/*Provider.ts`                                                                   |
| Tools                                    | `engine/src/tools/*.rs` + `tools_list.rs`                                           | `tools/Tool.ts` + `tools/aki/*` (L1) + `tools/builtin/*.ts` (L2) + `ToolRegistry.ts`       |
| **AKI / MCP del kernel** (Fase 4 REFACT) | — (aún no implementado en REFACT)                                                   | **Núcleo L1** — `bridge/AkiBridge.ts` + `tools/aki/AkiToolRegistry.ts` (ya existe la base) |
| AST tree-sitter                          | `engine/src/ast/`                                                                   | `context/AstIndex.ts` con `web-tree-sitter`                                                |
| VecDB SQLite+vec0                        | `engine/src/vecdb/`                                                                 | `context/VecDb.ts` con `sqlite-vec` WASM                                                   |
| Knowledge graph                          | `engine/src/knowledge_graph/`                                                       | `stores/KnowledgeStore.ts` + `KnowledgeGraph.tsx`                                          |
| Tasks Kanban                             | `engine/src/tasks/`                                                                 | `stores/TaskStore.ts` + `TasksView.tsx`                                                    |
| Checkpoints / shadow git                 | `engine/src/git/`                                                                   | `stores/CheckpointStore.ts` (snapshots planos, no git)                                     |
| MCP stdio/SSE                            | `engine/src/integrations/mcp/`                                                      | `mcp/transports/*.ts` (L2)                                                                 |
| MCP dinámico (no existe en REFACT)       | —                                                                                   | `mcp/generator/McpGenerator.ts` (L3) — **diferencial preservado**                          |
| Voice whisper-rs                         | `engine/src/voice/`                                                                 | `@winxos/speech` via SDK WinX OS (L1 si declarado en `wxapp.toml`)                         |
| GUI `refact-chat-js`                     | `refact-agent/gui/`                                                                 | UI MUI existente, ampliada                                                                 |
| Host mode `lumex`                        | Fase 4.3 REFACT                                                                     | Ya implícito — la app ES nativa y web desde el día 1                                       |
| Trayectorias `.refact/trajectories/`     | `engine/src/trajectories/`                                                          | `~/Documents/intelligence/trajectories/` vía L1                                            |
| Privacy `default_privacy.yaml`           | `engine/src/privacy.rs`                                                             | `context/PrivacyFilter.ts`                                                                 |
| **Worktrees**                            | `engine/src/worktrees/`                                                             | `agent/worktrees/WorktreeManager.ts` (M5.5)                                                |
| **Memories + trajectory memos**          | `engine/src/memories.rs` + `trajectory_memos.rs`                                    | `stores/TrajectoryMemoStore.ts` (M5.6)                                                     |
| **Agentic generators**                   | `engine/src/agentic/` (compress, code_edit, commit_msg, follow_up, mode_transition) | Distribuidos: M4.1 (compress), M6.2 (commit), M6.6e (follow-up), M3.10c (mode transition)  |
| **MCP unified schema**                   | `engine/src/integrations/mcp/mcp_unified_schema.yaml`                               | M6.3c — validación Zod/Ajv en `mcp.d/*.yaml`                                               |
| **MCP UNIX transport**                   | `engine/src/integrations/mcp/integr_mcp_unix.rs`                                    | Ya cubierto por `@winxos/aki` (núcleo L1) — valida la arquitectura                         |
| **MCP path resolution**                  | `engine/src/integrations/mcp/mcp_path_resolution.rs`                                | M3.10b — validador anti path-traversal para L2/L3                                          |
| **MCP Prompts / Resources / Sampling**   | `mcp_prompts.rs` / `mcp_resources.rs` / `mcp_sampling.rs`                           | M6.6b/c/d                                                                                  |
| **Buddy subsystem**                      | `engine/src/buddy/` (22 módulos)                                                    | `agent/buddy/*` (M8 — opt-in)                                                              |
| **Conversation ledger**                  | `buddy/conversation_ledger.rs`                                                      | Reusa `AuditLog` (M3.3) — mismo formato BLAKE2s NDJSON                                     |
| **AKI catálogo v1.0 (40 tools)**         | `winx/kernel/aki/*`                                                                 | `tools/aki/AkiToolRegistry.ts` con descubrimiento dinámico (M1.1)                          |
| **fs.watch_directory L1**                | AKI área `fs`                                                                       | Sustituye polling de M4.8                                                                  |
| **Eventos `/api/events`**                | JarWinX Server                                                                      | `AgentEventBus` se suscribe (M2.12b)                                                       |

---

## 9. Convenciones y guardarrailes (importados de REFACT-AGENTS.md)

| Regla                               | Aplicación en `intelligence`                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **L1 = sin gate, siempre**          | El `Runtime` nunca emite `pause_required` para tools L1                                                       |
| **L2/L3 = gate según política**     | Default: prompt para L2 destructivas, deny+approve para L3                                                    |
| `seq` SSE monótono, gap → reconnect | `AgentEventBus` + `useAgentStream`                                                                            |
| Escrituras atómicas                 | `atomicWriteJson(path, data)` en todos los stores FS (siempre vía L1)                                         |
| Linters: 0 warnings                 | Biome `--max-diagnostics 0` en CI                                                                             |
| Sin `any`                           | Mantener `strict` + `noUncheckedIndexedAccess`                                                                |
| Sin colores hardcodeados            | Tokens MUI desde `useWinXTheme()` (ya cumple)                                                                 |
| Permisos AKI mínimos                | Revisar `wxapp.toml` cada vez que se añade una capacidad; el `AkiToolRegistry` debe casar 1:1 con el manifest |
| Sandbox para tools generadas        | Web Worker (existente) + CSP estricta para L3                                                                 |
| Privacidad por patrón               | `*.env`, `*secret*`, `node_modules/**`, `.git/**` excluidos del contexto                                      |

---

## 10. Riesgos y mitigaciones

| Riesgo                                                                | Mitigación                                                                                                                                              |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bundle web crece (tree-sitter, transformers.js, sqlite-vec ~10-40 MB) | Code-splitting agresivo (`vite` chunks por feature); cargar perezosamente AST/VecDB; modelos de embeddings descargados bajo demanda y cacheados en OPFS |
| Performance de embeddings en navegador                                | Usar WebGPU si está disponible; fallback WASM SIMD; permitir delegar a un servidor de embeddings local (Ollama `/embeddings`)                           |
| Sandbox web vs. necesidades de tools de shell                         | Toda tool de shell pasa exclusivamente por AKI `shell.*` (ya planteado en AGENTS.md §9)                                                                 |
| Crecimiento de complejidad rompe la app actual                        | M0 introduce interfaces de Store sin cambiar consumidores; cada milestone es feature-flag (`features.providers.multi`, `features.ast`, …)               |
| Diferenciación frente a REFACT se diluye                              | El **McpGenerator dinámico** permanece y se promueve como "Local MCP factory" — un servidor MCP más en el catálogo                                      |
| Costes de mantener tantos providers                                   | Adoptar el patrón REFACT de `trait` único + tests de contrato compartidos                                                                               |
| Builds reproducibles con WASM                                         | Fijar versiones exactas en `package.json` + lockfile + `source_date_epoch`                                                                              |

---

## 11. Criterios de aceptación globales por milestone

### M0

- [ ] Stores con interfaz `Store<T>` y backend pluggable
- [ ] Tipos unificados en `agent/types.ts` (incluido `ToolTrustLevel`)
- [ ] `bun test` y `tsc --noEmit` siguen verdes
- [ ] Reorganización de carpetas sin regresiones funcionales

### M1 — Núcleo AKI

- [ ] `AkiToolRegistry` poblado automáticamente con las tools declaradas en `wxapp.toml` (mínimo 6, escalable a 40 sin cambios de código)
- [ ] Banner "N tools del sistema · 0 requieren aprobación" visible
- [ ] `Runtime.invokeTool` nunca pausa para tools L1
- [ ] Auditoría registra cada invocación L1 en NDJSON (BLAKE2s hash-chain)
- [ ] Tests e2e nativo + web con paridad de tools
- [ ] Tokens `wallpaperUrl` y `blurEnabled` aplicados visualmente

### M2

- [ ] ≥ 3 providers funcionando (OpenAI-compat, Ollama, Anthropic)
- [ ] `AgentEventBus` con tests de gap/reconnect
- [ ] Trayectorias persistidas vía L1 y recuperables tras reinicio
- [ ] UI Provider Setup operativa

### M3

- [ ] 5 modos seleccionables y respetados por el ToolRegistry
- [ ] Diálogo de confirmación bloquea ejecución solo para L2 destructivas y L3
- [ ] Tools L1 jamás muestran diálogo
- [ ] Audit log verificable con `audit:verify` con cadena **BLAKE2s** + `trust_level` por entrada
- [ ] Validador anti path-traversal activo en todas las tools L2/L3 con args de path

### M4

- [ ] Compresión de historial con métricas observables
- [ ] AST indexa al menos TS/JS/Python/Rust con `ast.outline` operativo
- [ ] `vec.search` devuelve resultados sobre carpeta indexada
- [ ] Filtros de privacidad bloquean ficheros con secretos

### M5

- [ ] Subagentes paralelos visibles en `AgentLog` anidado, heredan el bridge L1, pausan ante `power_state_changed`
- [ ] Checkpoint + restore funcional con diff
- [ ] Knowledge graph visible en `react-flow`
- [ ] Kanban con drag&drop persistido
- [ ] Cambio de worktree sin reinicio + invalidación de caches AST/VecDB

### M6

- [ ] Conexión a ≥ 1 servidor MCP externo (stdio vía `process.start` L1 o SSE) con tools etiquetadas L2
- [ ] Generación de commit messages via `git.commit_message_generate`
- [ ] TTS/STT operativos cuando `@winxos/speech` está disponible
- [ ] MCP Prompts/Resources/Sampling soportados al menos por un servidor de prueba
- [ ] Follow-up chips visibles tras cada respuesta

### M7

- [ ] OpenTelemetry exportando trazas (opcional)
- [ ] UI traducida a ES/EN/FR
- [ ] `.wxpkg` firmado, SBOM válido, publicable en Store
- [ ] CI con audit a11y, lint, types, tests, build reproducible — todos verdes
- [ ] README y Store enfatizan el **MCP generator dinámico (L3)** como diferencial único

### M8 — Buddy mode (opt-in)

- [ ] Feature-flag OFF por defecto; con flag ON aparece `BuddyPanel`
- [ ] 3 workflows registrados y al menos un observer activo emiten eventos en sesión simulada de 24h
- [ ] `conversation_ledger` comparte formato BLAKE2s NDJSON con `AuditLog`
- [ ] Gamificación/pet apagable independientemente del resto del Buddy

---

## 12. Backlog perpetuo (no asignado a milestone)

| #    | Idea                                                                        | Origen             |
| ---- | --------------------------------------------------------------------------- | ------------------ |
| B.1  | Enrutamiento dinámico de modelos según tarea                                | REFACT Roadmap #24 |
| B.2  | Coste de tokens en tiempo real en el input                                  | REFACT Roadmap #26 |
| B.3  | Modelos multimodales (visión, vídeo)                                        | REFACT Roadmap #27 |
| B.4  | Sistema de plugins de GUI (registrar paneles de terceros)                   | REFACT Roadmap #38 |
| B.5  | SDK para definir tools en JS/TS desde `~/Documents/intelligence/tools/*.js` | REFACT Roadmap #37 |
| B.6  | Diagramas Mermaid/PlantUML desde AST                                        | REFACT Roadmap #18 |
| B.7  | Conectores Jira/Linear/Notion                                               | REFACT Roadmap #19 |
| B.8  | Docker compose tools                                                        | REFACT Roadmap #20 |
| B.9  | CI/CD tools (GitHub Actions, GitLab CI)                                     | REFACT Roadmap #22 |
| B.10 | Modo offline garantizado con runtimes locales                               | REFACT Roadmap #39 |

---

## 13. Trabajo cero / quick wins inmediatos

Tareas pequeñas que se pueden hacer **antes de M0** sin desestabilizar nada:

- [x] Rename LumeX → JarWinX (completado)
- [x] **Rename namespace SDK**: `@winx/*` → `@winxos/*` en `package.json`, imports y carpetas `sdk/packages/@winx/` → `sdk/packages/@winxos/` (completado en M0.6)
- [x] **Rename runtime**: en `wxapp.toml` `runtime = "winx-jr"` → `runtime = "winxos-jr"`; en código y docs `WinX-JR` → `WinX OS JR` (completado en M0.6)
- [x] **Audit `wxapp.toml`** contra schema oficial `winx/AGENTS.md §4`: ya tiene `[app.web]`; IDs de tools alineados con el catálogo AGENTS.md §4.2 (completado en M0.7)
- [ ] Añadir `react-i18next` con scaffolding ES por defecto (~1 día)
- [ ] Mover `JARWINX_*` env vars a un `src/config.ts` central
- [ ] Documentar en README los 4 modelos que el usuario debe configurar (`chat`, `tools`, `reasoning`, `embeddings`)
- [ ] Pin de versiones exactas en `package.json` para builds reproducibles
- [ ] Añadir `CONTRIBUTING.md` adaptado del de REFACT
- [ ] Habilitar `noUncheckedIndexedAccess` en `tsconfig.json` y corregir hallazgos
- [ ] Enfatizar en README que el **MCP generator dinámico (L3)** es nuestro diferencial frente a REFACT-MAIN (que adopta AKI pero no genera MCP en runtime)

---

**Última actualización**: 27 de mayo de 2026
**Versión**: 2.0
**Mantenedor**: WinX OS Project Contributors

---

## 14. Changelog v1.0 → v2.0

Integración de 17 novedades detectadas en la revisión 2026-05-27 de las fuentes
`c:\Dell\Datos\prgs\refact-main\` y `c:\Dell\Datos\prgs\winx\`. Cada item
indica dónde ha aterrizado en el plan canónico:

### WinX OS (repositorio `winx/`)

| #   | Novedad                                                                                                                                         | Prio | Integrado en                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------- |
| A   | Rename `WinX-JR`→`WinX OS JR`, `@winx/*`→`@winxos/*`, `winx-jr`→`winxos-jr`, `jarwinx-serverd`→`JarWinX-serverd`                                | 🔴   | M0.6 + §13 quick wins                                                                  |
| B   | Catálogo AKI v1.0 expandido: 40 tools en 11 áreas (`fs`, `process`, `shell`, `net`, `reg`, `svc`, `pkg`, `display`, `audio`, `power`, `speech`) | 🔴   | M1.1 (registry dinámico), M1.3 (wrappers fs.stat/glob/watch, process.list, shell.exec) |
| C   | Nuevos SDKs `@winxos/{registry,ui,speech}`                                                                                                      | 🟡   | `@winxos/speech` en M6.3; `registry`/`ui` en §12 backlog                               |
| D   | Tokens de tema `wallpaperUrl` + `blurEnabled`                                                                                                   | 🟡   | M0.8 + aceptación M1                                                                   |
| E   | Eventos `WSS /api/events`: `power_state_changed`, `network_state_changed`, etc.                                                                 | 🟡   | M2.12b (suscripción), M5.1 (pausa subagentes)                                          |
| F   | Auditoría AKI: NDJSON + hash-chain **BLAKE2s** (no SHA-256/Merkle)                                                                              | 🟡   | M3.12 (formato alineado) + aceptación M3                                               |
| G   | `JarWinXProvider` es cliente HTTP a `http://localhost:11434/api/chat` (daemon `JarWinX-ollama`), no SDK in-process                              | 🟡   | M2.2 (clarificación)                                                                   |
| H   | Auditoría de `wxapp.toml` contra schema oficial (el fichero existe; sólo requiere `runtime = "winxos-jr"` y validación de IDs de tools)         | 🔴   | M0.7                                                                                   |

### REFACT-MAIN (repositorio `refact-main/`)

| #   | Novedad                                                                                                                                | Prio  | Integrado en                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------- |
| I   | Subsistema **Buddy** (22 módulos: workflows + observers + jobs + ledger + pet)                                                         | 🟡    | **M8 nuevo** (opt-in, feature-flag OFF)                                      |
| J   | Módulo `agentic/`: `generate_commit_message`, `generate_follow_up_message`, `mode_transition`                                          | 🟡    | M6.2, M6.6e, M3.10c                                                          |
| K   | **Worktrees**: multi-workspace sin reinicio                                                                                            | 🟡    | M5.5 (5.16-5.18 `WorktreeManager`)                                           |
| L   | **Memories** + **trajectory_memos** (resúmenes/marcadores semánticos)                                                                  | 🟢    | M5.6 (`TrajectoryMemoStore`)                                                 |
| M   | MCP transports modulares (`unix`, `http`, `sse`, `stdio`), `mcp_unified_schema.yaml`, `mcp_path_resolution`, `mcp_auth`, `mcp_metrics` | 🔴/🟡 | M3.10b (path-traversal), M6.1 (transportes), M6.3c (schema), M6.5 (métricas) |
| M⁺  | MCP **Prompts**, **Resources**, **Sampling** (capabilities ignoradas hasta ahora)                                                      | 🟡    | M6.6b/c/d                                                                    |
| N   | Entry point `main.winx.tsx` específico para JarWinX Server                                                                             | 🟢    | Confirmado: nuestro `src/main.web.tsx` cumple el rol                         |
| O   | Endpoints HTTP/SSE inferidos para Buddy/worktrees/memories                                                                             | 🟢    | No aplicable (nuestro M8 es in-process TS)                                   |
| P   | Fase 4 REFACT "WinX OS" en su roadmap (adopción de AKI, host JarWinX, tools AKI desde refact-lsp)                                      | 🟢    | M7.11 (mensajería: nuestro diferencial **L3 MCP generator** es único)        |

### Resumen de impacto

- **3 hitos modificados** (M0, M1, M3) con tareas adicionales 🔴.
- **5 hitos extendidos** (M2, M4, M5, M6, M7) con sub-items 🟡.
- **1 hito nuevo** (M8 Buddy mode) opt-in, post-M7.
- **Plan total**: 25 → **29 semanas** (4 semanas extra para M8).
- **Estructura `src/agent/`** ampliada con `worktrees/` y `buddy/`.
- **Sin renumeración** de hitos M0-M7 (compatibilidad con tracking previo).