# Plan de migración — `jarwinx-core` (ADR-0057 v2, opción C)

> Fuente de verdad de la decisión: [ADR-0057](decisions/ADR-0057-intelligence-jarwinx-shell-relation.md).
> Este documento es el **plan de ejecución fichero-por-fichero** de la fase de código.
> Ejecutar en **WSL** (builds + suite de 442 tests). NO ejecutable en Cowork.
> Fecha: 2026-06-28.

## 0. Objetivo y resultado esperado

Unificar el sistema JarWinX en **un cerebro headless** (`jarwinx-core`/`jarwinxd`) y
**dos caras cliente** finas (`jarwinx-shell` voz/terminal, `jarwinx-intelligence`
UI/negocio/gobernanza). Eliminar el motor de agente duplicado. Tras la migración:

- Una sola implementación de LLM / memoria / RAG / AIML / registro+ejecución de tools /
  aprendizaje / auto-build, viviendo en `jarwinx-core`.
- `jarwinx-shell` y `jarwinx-intelligence` **no** contienen motor: hablan al core por IPC
  (`/run/winx/jarwinx.sock`, JSON-RPC 2.0; contrato en ADR-0057 §2.6).
- Estado único (sin memorias/aprendizaje divergentes).

**DoD global**: (a) `grep` no encuentra los módulos retirados en `jarwinx-intelligence`;
(b) la suite 442/442 de intelligence + tests IPC de shell pasan reapuntados al core;
(c) arranque del escritorio con core activo → chat/voz/gobernanza funcionan contra el
mismo estado; (d) privacidad deny-all intacta (sin red externa).

## 1. Estructura destino

```
apps/
  jarwinx-core/            (NUEVO · Tier 3 · headless · winx-jr/bun)
    src/
      ipc/                 server JSON-RPC + handlers (de shell/ipc_server.ts)
      llm/                 providers + selección (de intelligence/agent/providers + shell/ollama_client)
      memory/              memoria + perfil + RAG (de shell/{memory,knowledge,indexer,embedder} + intelligence/context)
      aiml/                motor AIML (de shell/aiml_layer + intelligence/agent/aiml; usa lib jarwinx-aiml)
      tools/               registro + ejecución + builtin (de intelligence/agent/tools + shell/tool_executor,aki_client)
      runtime/             ReAct + LiveCore + subagentes + governance (de intelligence/agent/runtime)
      autobuild/           orchestrator + components + MCP gen/registry (de shell/orchestrator,components + intelligence/agent/mcp)
      learning/            targeting + idle + drafter (de shell/{targeting,idle_learner,drafter})
      stores/              estado del agente (de intelligence/agent/stores, subconjunto)
      types.ts             tipos internos del core
      jarwinxd.ts          entry del daemon (de shell/main.ts + intelligence/agent/service.ts)
  jarwinx-shell/           (ADELGAZA · cara voz/terminal)
    src/{main.ts(thin), voice_bridge.ts, terminal client → core IPC}
  jarwinx-intelligence/    (cara UI/negocio/gobernanza · ex intelligence)
    .../src/{App.tsx, components/*, hooks/* (recableados a core IPC), stores de negocio}
  SDK/packages/@winxos/jarwinx-ipc/   (NUEVO · contrato IPC + DTOs compartidos por core y caras)
```

`jarwinx-aiml` sigue siendo **librería** (la consume el core). `jarwinx-flow/server/meet/mesh`
sin cambios (pueden consumir el core por IPC).

## 2. Clasificación fichero-por-fichero

Leyenda: **MOVER**→core · **MANTENER** (en la cara) · **RETIRAR** (duplicado; lo sustituye el core vía IPC) · **ADAPTAR** (queda como cliente fino del core).

### 2.1 `jarwinx-shell/src` (semilla del cerebro)

| Fichero | Acción | Destino / nota |
| --- | --- | --- |
| `ipc_server.ts` (1026) | MOVER | `core/ipc/` — servidor JSON-RPC del core (superficie §2.6) |
| `conversation.ts` | MOVER | `core/runtime/` — orquestación de turno |
| `tool_executor.ts` | MOVER | `core/tools/` — fusiona con el ToolRegistry de intelligence |
| `aki_client.ts` | MOVER | `core/tools/` — cliente AKI del core |
| `ollama_client.ts` | MOVER | `core/llm/` — provider LLM del core (cliente de la API compat Ollama que expone **winx-models**) |
| `memory.ts` (393) | MOVER | `core/memory/` — memoria + perfil (dueño único) |
| `knowledge.ts`, `indexer.ts`, `embedder.ts` | MOVER | `core/memory/` — RAG del sistema |
| `aiml_layer.ts` | MOVER | `core/aiml/` — capa AIML (con lib `jarwinx-aiml`) |
| `targeting.ts`, `idle_learner.ts`, `drafter.ts` | MOVER | `core/learning/` — aprendizaje + idle |
| `orchestrator.ts`, `components.ts` | MOVER | `core/autobuild/` — auto-build §8.3 |
| `voice_bridge.ts` | MANTENER | `jarwinx-shell` — STT/TTS/wake-word (cara voz) |
| `main.ts` (267) | ADAPTAR | se divide: lógica de cerebro → `core/jarwinxd.ts`; queda `main.ts` fino que conecta a core IPC + arranca voz |

### 2.2 `jarwinx-intelligence` — `agent/` (motor a retirar/mover)

| Fichero(s) | Acción | Nota |
| --- | --- | --- |
| `runtime/{ReActLoop,Runtime,SubagentRunner,GovernanceLoop,HistoryCompressor,Tokenizer,LiveCore,LiveCoreLoop,FollowupSuggester}.ts` | MOVER | `core/runtime/` — bucle de agente, gobierno, subagentes, compresión |
| `runtime/EventBus.ts` | MANTENER+core | EventBus de UI en la cara; el core emite su propio stream de eventos por IPC |
| `runtime/PresencePublisher.ts` | ADAPTAR | el core publica presencia; en la cara queda un suscriptor que reemite al canal del avatar |
| `providers/{ProviderRegistry,LlmClientFactory,Phi4EsProvider,ALIALlmClient,model-selection}.ts` | MOVER | `core/llm/` — selección/registro de modelos (cerebro) |
| `providers/{LlmClient,MockLlmClient}.ts` | MANTENER | interfaz + mock offline en la cara |
| `providers/JarWinXShellClient.ts` | ADAPTAR | renombrar a `JarWinXCoreClient` — cliente fino IPC de la cara (ya delega por `ipc.connect`) |
| `providers/JarWinXLlmClient.ts` | DEGRADAR | solo fallback dev/offline (no motor de producción) |
| `aiml/{AimlEngine,match,default-es,index}.ts` | RETIRAR | el core posee AIML; la cara consume `aiml.*` por IPC |
| `context/{VecDB,AstIndex,EmbeddingProvider}.ts` | MOVER | `core/memory/` — RAG (unificar con shell/knowledge) |
| `mcp/{McpClient,McpConfigLoader,McpGenerator,McpRegistry,WorkerSandbox,transports/*}.ts` | MOVER | `core/autobuild/` + tools (MCP federation ADR-0089) |
| `tools/{Tool,ToolRegistry,ToolEvaluator}.ts` | MOVER | `core/tools/` — registro/evaluación |
| `tools/aki/AkiToolRegistry.ts` | MOVER | `core/tools/` — fusiona con shell/tool_executor+aki_client |
| `tools/builtin/{aki,ast,document,fs,git,subagent,vec,index}.ts` | MOVER | `core/tools/builtin/` |
| `tools/business/{audio,index}.ts` | MOVER | `core/tools/business/` (ejecución); datos de negocio vía IPC §2.3 |
| `tools/security/pathValidator.ts` | MOVER | `core/tools/security/` |
| `observability/{Telemetry,MetricsRegistry}.ts` | MOVER | `core/` — métricas del cerebro; la cara las lee por IPC |
| `modes/index.ts`, `prompts/index.ts` | MOVER | `core/runtime/` — política por modo + prompts |
| `buddy/*` (10) | MOVER | `core/runtime/buddy/` — proactividad (feature-flag OFF); `BuddyPanel` queda en la cara |
| `bridge/DynamicAkiBridge.ts` | ADAPTAR | bridge de la cara hacia el core (ipc.connect) |
| `service.ts` | MOVER | base del `core/jarwinxd.ts` (entry headless) |
| `types.ts` | DIVIDIR | tipos internos→core; DTOs del contrato IPC→`@winxos/jarwinx-ipc` |

### 2.3 `jarwinx-intelligence` — `stores/` (estado)

| Fichero | Acción | Dueño |
| --- | --- | --- |
| `ConversationStore.ts`, `TrajectoryStore.ts`, `KnowledgeStore.ts`, `AuditLog.ts`, `FeedbackStore.ts`, `CheckpointStore.ts`, `PrivacyFilter.ts` | MOVER | **core** (estado de ejecución del agente, dueño único) |
| `BusinessStore.ts`, `TaskStore.ts` | MANTENER | **cara** (CRM/Kanban, dato de producto); accesibles al core por `business.*` IPC |
| `Store.ts` (genérico `Store<T>` + backends) | MOVER+compartir | base en core; si la cara lo necesita, extraer a `@winxos/*` |

### 2.4 `jarwinx-intelligence` — UI (se queda; recablear)

| Fichero(s) | Acción | Nota |
| --- | --- | --- |
| `components/{ChatView,ToolPanel,AgentLog,GovernanceView,TasksKanbanView,DashboardView,DocumentUploader,ToolConfirmationDialog,AudioUploader,BuddyPanel,LoginView}.tsx` | MANTENER | UI de la cara (valor diferencial) |
| `hooks/useAgent.ts` | RECABLEAR | de motor local → cliente IPC del core (`JarWinXCoreClient`) |
| `hooks/useDashboard.ts` | RECABLEAR | KPIs por IPC (`metrics.*`) |
| `App.tsx`, `main.tsx`, `main.web.tsx`, `theme.ts` | MANTENER | shell de UI (nativo + web) |
| `i18n/index.ts`, `security/csp.ts`, `utils/a11y.ts` | MANTENER | concierne a la cara |
| `packaging/Sbom.ts` | MANTENER/compartir | SBOM del paquete; candidato a `@winxos/*` |

## 3. Contrato IPC compartido (`@winxos/jarwinx-ipc`)

Paquete SDK nuevo con SOLO tipos + nombres de método (sin lógica), importado por core y
caras → evita duplicar/derivar DTOs. Métodos (ADR-0057 §2.6):

- Sesión/LLM: `session.create`, `session.close`, `llm.stream` (+ `llm.delta` streaming).
- Voz: `stt.transcribe`, `tts.speak`.
- Memoria: `memory.append|recall|recent|remember|profile|forget`.
- AIML: `aiml.match|learn|drafts|targeting`.
- Tools Tier 3 (forma MCP): `tools.list`, `tools.call`.
- Auto-build (§8.3): `component.*`, `build.*`.
- Negocio (cara→core y core→cara): `business.query|crm|report|write|...` (datos en la cara).
- Eventos/presencia: stream `state.changed` (canal `org.winx.intelligence:state.changed`,
  topic estable — NO se renombra).

Versionado **aditivo**; el catálogo AKI v1.2 sigue congelado (estas tools NO entran en
`syscalls.def`/OpenAPI; se descubren por la IPC del core — ADR-0057 §2.6).

## 4. Secuencia por fases (orden de ejecución)

1. **F1 — Crear `@winxos/jarwinx-ipc`** (contrato + DTOs). Sin lógica. Tests de forma.
2. **F2 — Crear `jarwinx-core` extrayendo la semilla de `jarwinx-shell`** (tabla §2.1):
   mover engine + ipc_server; `jarwinxd.ts` arranca y sirve el socket. Reapuntar los
   tests IPC de shell contra el core. (Shell aún funciona usando el core.)
3. **F3 — Mover el motor de `jarwinx-intelligence` al core** (tablas §2.2/§2.3 MOVER):
   runtime, tools, RAG, llm-selección, autobuild, learning, stores de agente. Unificar
   duplicados (p.ej. AIML del shell + el de intelligence → uno; AkiToolRegistry +
   tool_executor → uno). Reapuntar la suite 442 al core.
3. **F4 — Recablear la cara `jarwinx-intelligence`** (tablas §2.2 ADAPTAR + §2.4):
   `useAgent`/`useDashboard` → `JarWinXCoreClient` (IPC); `JarWinXShellClient`→`JarWinXCoreClient`;
   RETIRAR `aiml/`, `context/`, `mcp/` de la cara; `JarWinXLlmClient` queda fallback offline.
4. **F5 — Adelgazar `jarwinx-shell`** a cara voz/terminal (tabla §2.1 MANTENER/ADAPTAR):
   `main.ts` fino + `voice_bridge.ts` → todo razonamiento por IPC al core.
5. **F6 — Limpieza + verificación**: borrar módulos retirados; DoD §0; `grep` de ausencia.

> Cada fase debe dejar el sistema **arrancable** (las caras degradan a offline/mock si el
> core no responde — ADR-0057 §2.4), para poder validar incrementalmente.

## 5. Riesgos y mitigaciones

- **Fusión de duplicados con APIs distintas** (AIML, tools, memoria, RAG): elegir UNA
  implementación por capacidad; conservar los tests de ambas y hacerlos pasar contra la
  elegida. Preferir la más completa/probada (intelligence suele tener más cobertura).
- **Estado**: garantizar un único `state dir`; migrar formatos si difieren (memoria JSONL
  del shell vs stores de intelligence). Escribir un migrador idempotente si hace falta.
- **Presencia/orbe**: NO renombrar el canal `org.winx.intelligence:state.*` (lo consume el
  orbe del panel y el avatar). Verificado intacto en el rename de 2026-06-28.
- **§8.3**: el auto-build que toque áreas congeladas se BLOQUEA y encola (ADR-0057 §2.9).
  La migración del orchestrator NO cambia ese gate.
- **Privacidad (ADR-0003)**: memoria/RAG/idle sin red externa; verificar deny-all tras mover.
- **Cowork mount**: este plan se ejecuta en WSL; evitar editar ficheros grandes
  desde Cowork (riesgo de truncado, NOTAS-INGENIERIA.md §11).

## 6. Verificación / DoD por fase

- **Forma IPC** (F1): typecheck del paquete `@winxos/jarwinx-ipc`.
- **Core sirve** (F2): `jarwinxd` levanta `/run/winx/jarwinx.sock`; tests IPC de shell verdes.
- **Paridad motor** (F3): suite 442/442 de intelligence verde reapuntada al core; sin
  regresiones de AIML (corpus 30/30), memoria, RAG, tools.
- **Cara fina** (F4): la cara arranca sin `agent/{aiml,context,mcp}`; `useAgent` opera por
  IPC; offline/mock funciona sin core.
- **Shell fino** (F5): voz/terminal contra el core; sin engine local.
- **Global** (F6): `grep -rIl` no halla módulos retirados en la cara; arranque de escritorio
  end-to-end (chat + voz + gobernanza sobre el mismo estado); deny-all intacto.

## 7. Notas operativas (WSL / build)

- Builds y tests: `bun` en `winx-jr`; ver NOTAS-INGENIERIA.md §9 para rutas WSL.
- Recordatorio junctions `@winxos/*` (NOTAS-INGENIERIA.md §9.38/§9.51): el nuevo `@winxos/jarwinx-ipc`
  debe añadirse al script de junctions `apps/tools/winx-junctions.ps1`.
- `bun install` en `apps/` está roto (bug bun 1.3.14, NOTAS-INGENIERIA.md §9.51): trabajar con el
  esquema de junctions; el paquete IPC nuevo se enlaza igual.
- Tras el rename de 2026-06-28, `bun.lock` de la cara aún cita `@intelligence/app`: se
  regenera al reconstruir.
