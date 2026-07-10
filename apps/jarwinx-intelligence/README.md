# Intelligence — Agente IA con auto-extensión vía MCP

> Agente de inteligencia artificial autónomo capaz de responder a clientes y
> crear dinámicamente sus propios servidores MCP para ampliar su conocimiento
> y habilidades. Se ejecuta sobre el runtime **WinX OS JR** y puede servirse
> remotamente a través de **JarWinX Server**.

---

## Visión

El sistema construye un **coordinador vivo** integrado en WinX OS: no es un
chatbot que responde bajo demanda, sino un **proceso supervisado siempre activo**
que observa el sistema, aprende y actúa de forma proactiva. En concreto:

1. **Control total graduado del sistema**: acceso a las 40 tools del catálogo AKI
   (`fs`, `process`, `shell`, `svc`, `pkg`, `net`, `power`…) por niveles de control
   **C0–C3** — observa todo sin fricción, administra todo con confirmación.
2. **Razona de forma autónoma** sobre las necesidades del cliente usando un LLM local
   (sin telemetría, sin cloud).
3. **Núcleo Vivo (`LiveCore`)**: corre en background con tres lazos —percepción
   (eventos del SO vía JarWinX), razón (ReAct + subagentes) y gobierno
   (autoaprendizaje)—, con presupuesto de autonomía y kill-switch global.
4. **Autogobierno supervisado**: ajusta políticas, prompts y selección de tools a
   partir del feedback y de la auditoría de resultados; **nunca** se auto-concede
   permisos. Toda regla aprendida es auditable y reversible.
5. **Genera nuevas herramientas MCP** en TypeScript cuando carece de una capacidad,
   las sandboxea y las registra dinámicamente (gate humano).
6. **Interactivo y visible vía JarWinX**: presencia persistente (tray nativo +
   indicador de estado en el Web Shell), notificaciones e interacción **proactiva**
   (el agente puede iniciar un hilo "Coordinador"), con reconexión sin pérdida.
7. **Se sirve en doble modo**: como app nativa WinX OS JR o como interfaz web a
   través de JarWinX Server.

> **Plan de desarrollo canónico**: [`ROADMAP-INTELLIGENCE.md`](ROADMAP-INTELLIGENCE.md)
> (v3.1) — única fuente de verdad del plan de desarrollo.

---

## Stack tecnológico

| Capa         | Tecnología                                      |
| ------------ | ----------------------------------------------- |
| Runtime      | WinX OS JR ≥ 1.0.0 (fork de Bun)                |
| Lenguaje     | TypeScript ES2022, `strict: true`               |
| UI           | React 18 + Material UI v6                       |
| LLM local    | `qwen2.5:0.5b` (por defecto) / `qwen2.5:1.5b` (HW holgado) — catálogo `winx-models`, Apache-2.0 |
| Linter       | Biome (`@winx/biome-config`)                    |
| Bundler      | Bun build (incluido en WinX OS JR)              |
| Tests        | Bun test                                        |
| Servidor web | JarWinX Server (`JarWinX-serverd`, Rust/Axum)   |
| Protocolo IA | MCP (Model Context Protocol) sobre AKI Bridge   |

> **Modelo real**: el selector por hardware (`src/agent/providers/model-selection.ts`,
> ADR-0046) elige `qwen2.5:0.5b` en equipos modestos y `qwen2.5:1.5b` con RAM/GPU
> holgada; la descarga real la resuelve `winx-models` según la RAM. Los antiguos
> `phi4-mini-es` y `llama3-8b-q4` eran **aspiracionales que nunca se produjeron**
> (Llama quedó excluido por licencia); ninguno se hornea ni se descarga.

---

## Arquitectura

```
CLIENTE (navegador / UI nativa)
────────────────────────────────
  ChatView  ─── ToolPanel  ─── AgentLog
           ↓
     useAgent() hook
           ↓
  ┌─────────────────────────────┐
  │     Motor ReAct             │
  │  Observar → Razonar → Actuar│
  │                             │
  │  ┌────────────┐             │
  │  │ LLM local  │             │
  │  │ (Qwen2.5)  │             │
  │  └────────────┘             │
  │                             │
  │  ┌─────────────────────┐   │
  │  │  McpGenerator        │   │
  │  │  McpRegistry         │   │
  │  │  KnowledgeStore      │   │
  │  └─────────────────────┘   │
  └─────────────────────────────┘
           ↓
  AKI Bridge (@winx/aki)
           ↓
  JarWinX-serverd / AKI UNIX socket
           ↓
  Herramientas MCP del sistema
```

---

## Estructura del proyecto

```
intelligence/
├── AGENTS.md                      ← spec del ecosistema WinX OS JR / JarWinX
├── README.md                      ← este fichero
├── package.json                   ← raíz del monorepo (Bun workspaces)
├── tsconfig.json                  ← tsconfig base
├── biome.json                     ← linter raíz
├── sdk/
│   └── packages/
│       ├── @winx/aki/             ← cliente AKI (mock + nativo)
│       ├── @winx/desktop/         ← gestión de ventanas WinX
│       └── @winx/web-bridge/      ← puente nativo ↔ web
└── apps/
    ├── wxapps/
    │   └── intelligence/          ← app principal (.wxapp)
    │       ├── wxapp.toml · package.json · tsconfig.json
    │       ├── src/
    │       │   ├── main.tsx           ← entry nativo
    │       │   ├── main.web.tsx       ← entry web (JarWinX Server)
    │       │   ├── App.tsx · theme.ts
    │       │   ├── agent/             ← núcleo del agente (ver abajo)
    │       │   ├── components/        ← UI React (ver abajo)
    │       │   ├── hooks/ · i18n/ · security/ · packaging/
    │       │   ├── types/ · utils/
    │       │   └── __tests__/
    │       └── icons/
    └── jarwinx/avatar/            ← avatar/orbe (app secundaria)

# src/agent/ — Núcleo Vivo (crecido desde Fase 4)
agent/
├── runtime/        ← LiveCore + LiveCoreLoop, GovernanceLoop, PresencePublisher,
│                     SubagentRunner, ReActLoop, Runtime, EventBus,
│                     HistoryCompressor, FollowupSuggester, Tokenizer
├── buddy/          ← "Coordinador" proactivo: Buddy, Scheduler, observers,
│                     workflows, ConversationLedger, Drafts, classify
├── mcp/            ← McpGenerator, McpRegistry, McpClient, McpConfigLoader,
│                     WorkerSandbox, transports/ (http · sse · stdio · ws),
│                     business/ (calendar/email/web-search .yaml)
├── providers/      ← LlmClient(+Factory/Registry), model-selection, MockLlmClient,
│                     JarWinXLlmClient, JarWinXShellClient, ALIALlmClient, Phi4EsProvider
├── aiml/           ← AimlEngine + corpus es (respuesta rápida sin LLM)
├── context/        ← AstIndex, VecDB, EmbeddingProvider (RAG local de código)
├── stores/         ← ConversationStore, KnowledgeStore, FeedbackStore, TaskStore,
│                     TrajectoryStore, BusinessStore, CheckpointStore, AuditLog, PrivacyFilter
├── observability/  ← MetricsRegistry, Telemetry
├── bridge/         ← DynamicAkiBridge (tools AKI + dinámicas)
├── tools/          ← aki/ + builtin/
├── prompts/ · modes/ · service.ts · types.ts
```

**`src/components/`** (UI React) incluye, además de `ChatView` · `ToolPanel` ·
`AgentLog` · `LoginView`:

- **`LearningReview.tsx`** — revisión y **aprobación humana** de lo que JarWinX
  aprendió en reposo (autoaprendizaje supervisado, ADR-0092 §8.3).
- **`BuddyPanel.tsx`** — panel del "Coordinador" proactivo (buddy/).
- **`DashboardView.tsx`** — vista de estado/actividad del Núcleo Vivo.
- **`GovernanceView.tsx`** — autogobierno: políticas, presupuesto de autonomía, auditoría.
- **`TasksKanbanView.tsx`** — tablero de tareas del agente.
- **`ToolConfirmationDialog.tsx`** — confirmación explícita de acciones sensibles (C1–C3).
- **`AudioUploader.tsx`** / **`DocumentUploader.tsx`** — entrada de audio y documentos.

---

## Roadmap

### ✅ Fase 0 — Infraestructura base

> *Estado: completada — 27 mayo 2026*

- [x] Análisis y documentación de la arquitectura
- [x] Monorepo Bun con workspaces configurado
- [x] Paquetes SDK `@winx/aki`, `@winx/desktop`, `@winx/web-bridge` con mocks
- [x] App `intelligence` con UI mínima (ChatView, ToolPanel, AgentLog)
- [x] Scripts de build (nativo + web), lint y test operativos
- [x] 0 errores TypeScript — smoke tests del AKI mock en verde

### ✅ Fase 1 — Motor de agente IA

> *Estado: completada — 27 mayo 2026*

- [x] `LlmClient` — interfaz TypeScript para cualquier backend LLM
- [x] `MockLlmClient` — simula respuestas ReAct para desarrollo offline
- [x] `JarWinXLlmClient` — cliente HTTP OpenAI-compatible para `jarwinx-models`
- [x] `ReActLoop` — motor Observar → Razonar → Actuar con streaming de eventos
- [x] `useAgent` — hook actualizado con streaming de tokens y pasos de razonamiento
- [x] `ChatView` — muestra cadena de razonamiento (Thought/Action/Observation)
- [x] Placeholders `McpGenerator`, `McpRegistry`, `KnowledgeStore` (Fase 2)
- [x] Tests unitarios del bucle ReAct con mock LLM

### ✅ Fase 2 — Auto-extensión MCP

> *Estado: completada — 27 mayo 2026 | 46 tests en verde*

- [x] DSL / `ToolSchema` con descripción de lógica en lenguaje natural
- [x] `McpGenerator`: prompt al LLM → código TypeScript → validación estática
- [x] `WorkerSandbox`: validación y ejecución aislada del código generado
- [x] `DynamicAkiBridge`: envuelve AkiBridge base y añade tools dinámicas
- [x] `McpRegistry`: ciclo de vida completo (propuesta → aprobación → activación)
- [x] Meta-tool `dynamic.generate_tool` en el prompt del ReActLoop
- [x] Evento `tool_proposed` en el loop; aprobación explícita vía UI
- [x] `useAgent`: `pendingApprovals`, `approveTool`, `rejectTool`
- [x] `ToolPanel`: sección de aprobación pendiente con botones Aprobar/Rechazar
- [x] Tests unitarios del pipeline McpGenerator → sandbox → registry

### ✅ Fase 3 — Interfaz completa y JarWinX Server

> *Completada: 27 mayo 2026 — 25 tests de a11y, 0 errores TypeScript*

- [x] `useSession` hook en `@winx/web-bridge` (auth con JarWinX Server + mock)
- [x] `LoginView.tsx` — formulario de login para modo web
- [x] `main.web.tsx` refactorizado con `SessionGuard` y `ThemeProvider`
- [x] `index.html` — web entry con CSP, skip-link y loading screen accesible
- [x] `App.tsx` — HTML semántico (`main`, `aside`), skip-to-main, botón logout
- [x] `ChatView.tsx` — `role="log"`, `aria-live`, `aria-label` en input/botón
- [x] `AgentLog.tsx` — `role="log"`, `aria-live="polite"` para lectores de pantalla
- [x] `ToolPanel.tsx` — `role="region"`, `aria-label` en secciones
- [x] `a11y.test.ts` — contraste WCAG AA (cálculo matemático), completitud de tokens

### ✅ Fase 4 — Aprendizaje continuo

- [x] Persistencia de conversaciones en `~/Documents/intelligence/` — `ConversationStore`
- [x] `KnowledgeStore`: RAG sobre historial local (TF-IDF coseno, TS puro)
- [x] Sistema de feedback del usuario por respuesta — `FeedbackStore` + UI thumbs up/down
- [x] Pipeline de evaluación de tools MCP generadas — `ToolEvaluator` (análisis estático)
- [x] `phase4.test.ts` — 28 tests: ConversationStore (7), KnowledgeStore (8), FeedbackStore (5), ToolEvaluator (8)

### 🔄 Post-Fase 4 — Núcleo Vivo (en curso)

> El proyecto **no quedó congelado** en Fase 4: `src/agent/` ha crecido hacia el
> "coordinador vivo" descrito en la Visión. El plan detallado y su estado viven en
> [`ROADMAP-INTELLIGENCE.md`](ROADMAP-INTELLIGENCE.md) (v3.1, única fuente de verdad).

- [x] `runtime/LiveCore` + `LiveCoreLoop` — proceso supervisado siempre activo (percepción → razón → gobierno).
- [x] `runtime/GovernanceLoop` + `GovernanceView` — autogobierno con presupuesto de autonomía y auditoría.
- [x] `runtime/PresencePublisher` + `SubagentRunner` — presencia del orbe y subagentes.
- [x] `buddy/` — "Coordinador" proactivo (Scheduler, observers, workflows, ledger).
- [x] `mcp/transports/` — clientes MCP externos (http · sse · stdio · ws) + `McpConfigLoader`.
- [x] `context/` — RAG de código local (`AstIndex`, `VecDB`, `EmbeddingProvider`).
- [x] Autoaprendizaje supervisado: `LearningReview.tsx` (aprobación humana), `pendingApprovals`.

---

## Riesgos y mitigaciones

| Riesgo                                   | Severidad | Mitigación                                                        |
| ---------------------------------------- | --------- | ----------------------------------------------------------------- |
| IA genera código malicioso como MCP tool | Crítica   | Worker sandbox + revisión humana antes de activar                 |
| Escalada de permisos autónoma            | Crítica   | AKI whitelist inmutable por código de la IA                       |
| Tool destructiva sin confirmación        | Alta      | `fs.delete_file`, `process.kill` siempre requieren OK del usuario |
| Bundle LLM demasiado grande              | Media     | Weights en paquete separado `jarwinx-models-*`                    |
| Latencia LLM local                       | Media     | Streaming de tokens, UI de progreso progresivo                    |

---

## Seguridad

- Sin telemetría. Sin datos enviados a servidores externos.
- El agente **no puede auto-asignarse permisos** en `wxapp.toml`.
- Toda tool MCP generada corre en worker aislado (seccomp + namespace).
- Historial de conversaciones cifrado en reposo en `~/Documents/intelligence/`.
- Las operaciones destructivas requieren confirmación explícita del usuario.
- Ver [AGENTS.md](AGENTS.md) §12 para el modelo de seguridad completo.

---

## Desarrollo

### Opción A — Web independiente (Node + npm + Vite, sin WinX OS JR/Bun) ⭐

Permite ejecutar la app como SPA en cualquier navegador moderno sin depender
del runtime WinX OS JR ni de WinX OS. Usa **Vite** como bundler/dev server y
arranca por defecto en **modo mock** (sin JarWinX Server real):

```powershell
# Requisitos: Node 18+ y npm 9+
npm install                                  # desde la raíz del monorepo

# Dev server con HMR (mock por defecto: WINX_DEV_MOCK=1)
cd apps/wxapps/intelligence
npx vite                                     # http://localhost:5173

# Build de producción
npx vite build                               # genera dist/
npx vite preview --port 4173                 # sirve dist/ en http://localhost:4173
```

Variables de entorno opcionales (leídas por `vite.config.ts`):

| Variable             | Por defecto | Efecto                                                      |
| -------------------- | ----------- | ----------------------------------------------------------- |
| `WINX_DEV_MOCK`      | `1`         | Activa MockLlmClient + MockAkiBridge + sesión mock          |
| `JARWINX_SERVER_URL` | —           | URL del JarWinX Server real (ej. `https://localhost:18443`) |
| `JARWINX_MODELS_URL` | —           | Endpoint OpenAI-compatible del LLM local                    |
| `JARWINX_MODEL_ID`   | —           | ID del modelo a usar (ej. `qwen2.5-7b-q4`)                  |

> En modo mock, cualquier usuario/contraseña en `LoginView` es aceptado y el
> agente responde con guiones simulados ReAct útiles para validar la UI.

### Opción B — Modo nativo WinX OS JR (.wxapp)

Requiere `WinX OS JR` y `bun` instalados (solo disponible en WinX OS):

```bash
bun install
cd apps/wxapps/intelligence
WinX OS JR dev src/main.tsx        # hot-reload nativo
bun run build:native             # genera out/intelligence.wxapp
bun test                         # tests Bun (no funcionan con Node)
bun run lint                     # Biome
```

### Notas

- Los tests bajo `src/__tests__/` usan `bun:test`; **no** son ejecutables con
  Node y por eso están excluidos del `tsconfig.json` de la app.
- En producción servida por JarWinX Server, la **CSP estricta** la aplica
  `JarWinX-serverd` vía headers HTTP. La CSP del `index.html` está relajada para
  permitir HMR de Vite en desarrollo local.

---

*Fases 0–4 completadas (27 mayo 2026). Desarrollo en curso hacia el **Núcleo Vivo**
(runtime LiveCore, buddy/Coordinador, MCP externo, autoaprendizaje supervisado) — ver
[`ROADMAP-INTELLIGENCE.md`](ROADMAP-INTELLIGENCE.md) v3.1 para el estado detallado.*