# ROADMAP-INTELLIGENCE — AutoBot Empresarial en Español

> Documento unificado que fusiona el roadmap base de **`intelligence`**
> (arquitectura REFACT + AKI/WinX OS) con las extensiones empresariales
> de **`phi4/`** para transformar la app en un AutoBot de gestión
> empresarial totalmente en español sobre **Phi-4-mini-es**.
> 
> **Modelo activo:** `phi4-mini-es` — Phi-4-mini-instruct (3.8 B, MIT)
> especializado en español conversacional mediante fine-tuning LoRA + SFT
> (ver `phi4/REQUISITO-0.md` y `phi4/training/`).
> 
> Fuentes fusionadas:
> 
> - `phi4/ROADMAP.md` v2.0 (28-may-2026) — extensiones empresariales Phi-4
> - `phi4/REQUISITO-0.md` — prerequisito de entrenamiento del modelo
> 
> Versión: 3.2 · Fecha: 29-may-2026 · incluye **snapshot de implementación real**

---

## Índice

- [0. Principios rectores](#0-principios-rectores)
- [Estado actual del código — snapshot 29-may-2026](#estado-actual-del-código--snapshot-29-may-2026)
- [REQUISITO-0 — Gate de entrenamiento (bloqueante)](#requisito-0--gate-de-entrenamiento-bloqueante)
- [M0 — Estabilización ✅](#m0--estabilización--completado)
- [M0.5 — Prototipo funcional (Fases 1–4) ✅](#m05--prototipo-funcional-fases-14--completado)
- [M1 — Núcleo AKI + Provider Phi-4-mini-es](#m1--núcleo-aki--provider-phi-4-mini-es)
- [M2 — Multi-proveedor + EventBus + Stores empresariales](#m2--multi-proveedor--eventbus--stores-empresariales)
- [M3 — Modos de agente + Tools empresariales L1/L2/L3](#m3--modos-de-agente--tools-empresariales-l1l2l3)
- [M4 — Contexto inteligente + Document Intelligence](#m4--contexto-inteligente--document-intelligence)
- [M5 — Subagentes + Knowledge + Kanban empresarial](#m5--subagentes--knowledge--kanban-empresarial)
- [M6 — MCPs empresariales + Voz + VCS](#m6--mcps-empresariales--voz--vcs)
- [M7 — Observabilidad + Métricas de negocio + Distribución](#m7--observabilidad--métricas-de-negocio--distribución)
- [M8 — Buddy mode empresarial (opt-in)](#m8--buddy-mode-empresarial-opt-in)
- [Estructura objetivo de src/agent/](#estructura-objetivo-de-srcagent)
- [Referencias](#referencias)

---

## 0. Principios rectores

### 0.1 Modelo de confianza de tools (sin cambios)

| Nivel                      | Origen                                                                                                                    | Aprobación                                                                       | Sandbox                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------- |
| **L1 — AKI / WinX OS MCP** | 40 tools del kernel WinX OS (`fs`, `process`, `shell`, `net`, `reg`, `svc`, `pkg`, `display`, `audio`, `power`, `speech`) | Pre-aprobadas en instalación — ejecución directa sin diálogo                     | Sandbox del kernel WinX OS |
| **L2 — MCP externos**      | Servidores declarados en `~/.config/intelligence/mcp.d/*.yaml`                                                            | Aprobación al añadir; tools individuales sin diálogo salvo marcadas destructivas | Proceso del servidor MCP   |
| **L3 — MCP dinámicos**     | Tools generadas en runtime por `McpGenerator`                                                                             | Gate humano obligatorio antes del registro                                       | Web Worker + CSP estricta  |

### 0.2 Principios del AutoBot empresarial

| #   | Principio                      | Implicación técnica                                                                                                            |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| P1  | **Español nativo**             | Phi-4-mini-es como provider preferente; system prompts en español; i18n ES por defecto                                         |
| P2  | **Un mensaje → un objetivo**   | Runtime con `mode: "task_agent"` para flujos empresariales                                                                     |
| P3  | **Local-first**                | FS vía `@winx/aki` + `BusinessStore`; sin nube obligatoria                                                                     |
| P4  | **Gate humano solo L3**        | Modelo de confianza §0.1; tools L1 ejecutan directamente                                                                       |
| P5  | **Auditabilidad total**        | `AuditLog` BLAKE2s cubre L1 + L2 + L3                                                                                          |
| P6  | **Sin duplicación**            | Todo lo genérico vive en `intelligence`; `phi4/` es solo referencia técnica del modelo                                         |
| P7  | **REQUISITO-0 como gate**      | El modelo `phi4-mini-es` debe estar entrenado y validado antes de M1                                                           |
| P8  | **Núcleo Vivo desde el día 1** | El agente es un proceso supervisado siempre activo (no un chat bajo demanda); el autogobierno es transversal, no opt-in tardío |
| P9  | **Control total graduado**     | Acceso a las 40 tools del catálogo AKI por niveles de control C0–C3, con confirmación proporcional al riesgo, no "todo o nada" |

> **Documento canónico.** Este `ROADMAP-INTELLIGENCE.md` v3.1 es la **única
> fuente de verdad** del plan de desarrollo.

---

## 0.3 El Núcleo Vivo — proceso autónomo siempre activo (pilar transversal)

> **Cambio de filosofía respecto al plan anterior.** El subsistema autónomo en
> background (antes "Buddy mode", relegado a M8 opt-in) se eleva a **pilar
> arquitectónico central**. El objetivo del producto NO es un chatbot que
> responde cuando se le invoca, sino un **coordinador vivo** que observa el
> sistema, aprende y actúa de forma proactiva y supervisada.

### 0.3.1 Qué es el Núcleo Vivo (`LiveCore`)

Un `Runtime` de larga duración que arranca con la sesión del usuario y permanece
activo en background. Se compone de tres lazos concurrentes:

```
┌──────────────────────── LiveCore (siempre activo) ────────────────────────┐
│                                                                            │
│  ┌─ Lazo de PERCEPCIÓN ──┐  ┌─ Lazo de RAZÓN ───┐  ┌─ Lazo de GOBIERNO ─┐  │
│  │ Suscrito a eventos    │  │ ReAct supervisado  │  │ Evalúa resultados   │  │
│  │ del SO vía            │→ │ + planificación    │→ │ y ajusta políticas, │  │
│  │ JarWinX /api/events   │  │ de tareas en cola  │  │ prompts, selección  │  │
│  │ + observers internos  │  │ (subagentes)       │  │ de tools (P8)       │  │
│  └───────────────────────┘  └────────────────────┘  └─────────┬───────────┘  │
│            ▲                                                   │              │
│            └───────────── retroalimentación (autoaprendizaje) ─┘              │
└────────────────────────────────────────────────────────────────────────────┘
```

### 0.3.2 Garantías de seguridad del proceso vivo

El autogobierno NO relaja el modelo de confianza §0.1. Por el contrario:

- El `LiveCore` opera por defecto en modo `explore` (solo tools L1 de lectura);
  cualquier acción con efecto lateral (L2 destructiva / L3) sigue el gate humano.
- **Presupuesto de autonomía**: límites configurables de acciones/hora, tokens/día
  y tools por ciclo. Al agotarse, el núcleo pasa a `idle` y notifica.
- **Kill-switch global** siempre accesible (UI + tray + `intelligence-cli pause`).
- Toda acción autónoma se registra en el `AuditLog` BLAKE2s (§M3.3) con flag
  `initiated_by: "autonomous"` para distinguirla de las iniciadas por el usuario.
- El usuario puede revisar y **revertir** cualquier acción autónoma vía Checkpoints (§M5.2).

### 0.3.3 Reubicación en los hitos (antes todo en M8)

| Capacidad del Núcleo Vivo                                    | Antes | Ahora                                                     |
| ------------------------------------------------------------ | ----- | --------------------------------------------------------- |
| Servicio en background + autostart + kill-switch             | M8    | **M2** (`LiveCore` mínimo: percepción + idle supervisado) |
| Presupuesto de autonomía + AuditLog `initiated_by`           | M8    | **M3** (junto a la confirmación L2/L3)                    |
| Lazo de gobierno (autoaprendizaje que ajusta comportamiento) | M8    | **M5** (sobre subagentes + knowledge)                     |
| Workflows/observers empresariales completos                  | M8    | **M8** (se mantiene: catálogo amplio opt-in)              |

`M8` deja de ser "el momento en que el agente se vuelve autónomo" y pasa a ser
"el catálogo extendido de workflows/observers de dominio". La autonomía base ya
vive desde M2.

## 0.4 Control total del sistema — niveles de control C0–C3 (P9)

El "control total" se modela como una **escala graduada** ortogonal a los niveles
de confianza de origen (L1/L2/L3). Determina qué tan invasiva puede ser una acción
y qué confirmación exige, independientemente de su origen:

| Nivel                   | Alcance                                          | Áreas AKI típicas                                                                                            | Confirmación por defecto |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------ |
| **C0 — Observación**    | Solo lectura del estado del sistema              | `fs.read*`, `fs.list`, `fs.stat`, `process.list`, `svc.status`, `net.status`, `display.info`, `power.status` | Nunca                    |
| **C1 — Asistencia**     | Cambios reversibles de bajo impacto              | `fs.write` (en sandbox app), `notifications`, `clipboard`, `display.set_brightness`, `audio.set_volume`      | Nunca (L1)               |
| **C2 — Operación**      | Cambios de estado del sistema reversibles        | `svc.start/stop`, `process.start`, `pkg.install`, `net.*`, `power.set_profile`, `reg.write`                  | `first_time`             |
| **C3 — Administración** | Acciones potencialmente irreversibles o críticas | `process.kill`, `pkg.remove`, `svc.disable`, `power.shutdown/reboot`, `fs.delete` fuera del sandbox          | `always`                 |

**Consecuencias**:

- "Control total" = el manifiesto declara tools de las 11 áreas AKI, pero la
  política `C-level` regula la fricción de cada una. El agente puede *observar*
  todo (C0) sin nunca preguntar, y *administrar* todo (C3) con confirmación.
- El `LiveCore` autónomo está limitado a **C0–C1** salvo aprobación explícita de
  elevación temporal por el usuario (`Runtime.requestElevation(level, ttl)`).
- La escala C0–C3 se almacena junto a cada tool en el `AkiToolRegistry` (§M1.1)
  derivada del área AKI y se muestra como badge en el `ToolPanel`.

## 0.5 Presencia e interactividad en JarWinX (visibilidad del proceso vivo)

Como el agente es un proceso vivo, su presencia debe ser **persistente y visible**
en ambos modos de despliegue, no solo cuando hay una ventana de chat abierta.

### 0.5.1 Modo nativo (WinX OS JR)

- **Servicio en background**: la app declara `[app.service] background = true` y
  `autostart = "on_login"` (extensión del schema `wxapp.toml`, ya oficializada
  en `AGENTS.md §4`, ver §gap-A abajo). El `LiveCore` corre sin ventana; la UI es
  un cliente que se conecta a él.
- **Avatar JarWinX como superficie de presencia** (`org.winx.jarwinx.avatar`,
  app existente): overlay flotante siempre visible que traduce el estado del
  servicio a una nube de partículas de color. Es el feedback visual permanente
  del trabajo autónomo mientras el humano hace otras tareas. El servicio publica
  `AgentPresenceEvent` en el canal `org.winx.intelligence:state.changed`
  (contrato `PRESENCE_CHANNEL` de `@winx/web-bridge`); el avatar se suscribe.
  Estados: `idle` (blanco), `perceiving` (cian), `thinking` (rojo), `working`
  (ámbar), `communicating` (verde), `correcting` (azul), `asking` (violeta) y
  `paused` (gris).
- **Tray persistente** (`@winx/desktop` `Tray`): icono con estado y menú con
  pausar/reanudar (kill-switch), abrir chat, ver actividad reciente.
- **Notificaciones proactivas** (`notifications.send`, C1): el agente inicia
  comunicación cuando un observer detecta algo relevante.

### 0.5.2 Modo web (JarWinX Server)

- El `LiveCore` corre en el **equipo WinX OS** (no en el navegador); el JarWinX
  Web Shell muestra un cliente ligero conectado vía `WSS /api/events` + `WSS /api/aki`.
- **Indicador de estado en el shell**: badge en la taskbar/launcher del Web Shell
  que refleja el estado del núcleo (requiere que la app exponga `GET /apps/:id/status`).
- **Interacción proactiva remota**: las notificaciones del agente se reenvían por
  `WSS /api/events` (evento `notification`) y aparecen en el Web Shell aunque el
  iframe de la app no esté en primer plano.
- **Reconexión sin pérdida**: al reabrir el navegador, el cliente solicita
  `snapshot` al `AgentEventBus` (§M2.2) y recupera el estado del núcleo intacto.

### 0.5.3 Interacción bidireccional (no solo request→response)

- El agente puede **iniciar** un hilo (`thread_initiated_by: "agent"`) cuando un
  workflow/observer lo justifica, respetando un anti-spam (máx. N proactivos/hora).
- Las sugerencias proactivas (§M6.6e follow-ups) y las alertas de observers
  (§M8.3) se canalizan como mensajes del agente en un hilo "Coordinador".
- **Pregunta por voz cuando tiene dudas**: ante una decisión ambigua o una
  solicitud de elevación de control (C2/C3), el servicio entra en estado
  `asking` y emite un `voice` (`VoicePrompt`) en el `AgentPresenceEvent`. El
  avatar lo pronuncia por TTS (`@winx/speech`) y escucha la respuesta del
  humano por STT (`microphone = true` en el avatar). Así el comportamiento es
  comunicativo y "consciente": no actúa a ciegas, dialoga. La E/S de voz vive en
  el avatar; el servicio Intelligence solo decide *qué* preguntar.

### gap-A — Extensión del schema `wxapp.toml` (✅ implementada en M0.9)

El schema original (`AGENTS.md §4`) **no contemplaba** ejecución headless ni
autostart. Se añadió la sección `[app.service]` (ya oficializada en
`AGENTS.md §4.1` + §4.3):

```toml
[app.service]
# Proceso de fondo sin ventana (LiveCore).
background = true
# Cuándo arranca: "never" | "on_login" | "on_demand".
autostart  = "on_login"
# Punto de entrada headless del servicio (sin UI).
service_entry = "src/service.ts"
# Tools AKI usables autónomamente (subconjunto C0–C1 de aki[]).
autonomous_aki = ["fs.read", "fs.list", "notifications.send"]
# Control máximo autónomo sin elevación aprobada por el humano.
max_autonomous_control = "C1"
# Canal InterWinX de presencia (consumido por el avatar).
presence_channel = "org.winx.intelligence:state.changed"
# Habilita el diálogo por voz (TTS pregunta + STT respuesta) en estado "asking".
voice_interaction = true
```

> **M0.9 (hecho)**: schema oficializado en `AGENTS.md §4`; reflejado en el
> `wxapp.toml` de Intelligence y del avatar; contrato de presencia/voz
> (`AgentPresenceEvent`, `VoicePrompt`, `CLevel`, `PRESENCE_CHANNEL`) en
> `@winx/web-bridge`; tipos `LiveCoreState`, `AutonomyBudget`,
> `ControlElevation`, `LiveCoreStatus` en `agent/runtime/LiveCore.ts`. Mientras
> no exista soporte nativo, el `LiveCore` se simula como ventana oculta en dev
> (`WINX_DEV_MOCK=1`).

## 0.6 Autoaprendizaje y autogobierno (lazo de gobierno)

El autoaprendizaje deja de ser pasivo (solo RAG sobre historial) y se convierte en
un **lazo de gobierno** que ajusta el comportamiento del agente:

| Señal de entrada                                       | Mecanismo                                  | Ajuste de comportamiento                             |
| ------------------------------------------------------ | ------------------------------------------ | ---------------------------------------------------- |
| Feedback 👍/👎 del usuario (`FeedbackStore`)           | Correlación feedback ↔ trayectoria ↔ tools | Re-ranking de tools y ejemplos few-shot por contexto |
| Ratio éxito/error de tools (`AuditLog`)                | `ToolEvaluator` extendido                  | Penaliza tools L3 inestables; sugiere regenerarlas   |
| Resultado de tareas `task_agent` (completada/abortada) | Métrica `business_goal_completion_rate`    | Ajusta planificación y descomposición en subtareas   |
| Patrones recurrentes en `KnowledgeStore`               | Síntesis periódica (`memory_gardener`)     | Crea "memos de procedimiento" reutilizables          |

- Los ajustes se persisten en `~/.config/intelligence/policies.json` (vía L1) y
  son **auditables y reversibles** — el autogobierno nunca modifica `wxapp.toml`
  ni se auto-concede permisos (límite duro del modelo de seguridad).
- Toda regla aprendida se muestra al usuario en una vista **Governance** con opción
  de aceptar/descartar (autogobierno supervisado, no caja negra).

---

## Estado actual del código — snapshot 29-may-2026

> **Propósito de esta sección.** Inventario **autoritativo y fichero a fichero**
> de lo que ya existe en el código vs. lo que está pendiente, para que cualquier
> agente sepa exactamente sobre qué construir **sin ambigüedad**. Si esta tabla
> y el código divergen, **el código manda**: actualiza esta sección al añadir
> ficheros nuevos. Rutas relativas a `apps/wxapps/intelligence/src/` salvo nota.

### A. Lo que YA está implementado y probado (✅ no rehacer)

| Área                    | Artefacto (ruta real)                                                                    | Qué hace hoy                                                                                                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Razonamiento            | `agent/runtime/ReActLoop.ts`                                                             | Ciclo ReAct con streaming de tokens, parser `Thought/Action/Action Input/Observation/Final Answer`, invocación de tools vía bridge, meta-tool `dynamic.generate_tool` con gate humano. **Probado** (`__tests__/react-loop.test.ts`).                                       |
| Presencia (productor)   | `agent/runtime/PresencePublisher.ts`                                                     | Publica `AgentPresenceEvent` en el canal InterWinX `org.winx.intelligence:state.changed`. **Probado** (`__tests__/presence.test.ts`).                                                                                                                                      |
| Núcleo Vivo (tipos)     | `agent/runtime/LiveCore.ts`                                                              | **Solo tipos**: `LiveCoreState`, `AutonomyBudget`, `ControlElevation`, `LiveCoreStatus`, `PRESENCE_PROJECTION`. El loop NO está implementado.                                                                                                                              |
| Herramientas (contrato) | `agent/tools/Tool.ts`                                                                    | Contrato unificado `ToolDefinition` (`trust` L1/L2/L3, `cLevel` C0–C3, `requiresConfirmation`, `modes`, `run`) + predicados `isToolAvailableInMode`/`needsConfirmation`. **Probado** (`__tests__/m1-tools.test.ts`).                                                       |
| Registro de tools       | `agent/tools/ToolRegistry.ts`                                                            | Índice unificado L1/L2/L3 con `forMode(mode)`, `byTrust`, `clearTrust`, `upsert(All)`. **Probado** (`m1-tools.test.ts`).                                                                                                                                                   |
| Adaptador AKI           | `agent/tools/aki/AkiToolRegistry.ts`                                                     | Convierte `AkiToolMeta`→`ToolDefinition` con mapeo de seguridad C0–C3 (`akiControlLevel`, `confirmationForControl`, `modesForControl`), inyección de `AkiBridge`. **Probado** (`m1-tools.test.ts`).                                                                        |
| Bus de eventos          | `agent/runtime/EventBus.ts`                                                              | `AgentEventBus` con `seq` monótono, `snapshot(afterSeq)`, buffer circular y entrega tolerante a fallos. **Probado** (`m1-tools.test.ts`).                                                                                                                                  |
| Gobernador de ejecución | `agent/runtime/Runtime.ts`                                                               | `Runtime(registry, {mode, eventBus, confirm})`: filtrado por modo, gate de confirmación con memoria `first_time`, kill-switch `pause`/`resume`, eventos `tool_call_*`. **Probado** (`m1-tools.test.ts`).                                                                   |
| Servicio headless       | `agent/service.ts`                                                                       | `createLiveCoreService`: arranque `stopped→starting→idle`, proyección de presencia, kill-switch, `DEFAULT_AUTONOMY_BUDGET` (C1). **Probado** (`__tests__/service.test.ts`).                                                                                                |
| Providers LLM           | `agent/providers/{LlmClient,MockLlmClient,JarWinXLlmClient,LlmClientFactory}.ts`         | Interfaz `LlmClient` (`complete`/`stream`); mock offline; cliente HTTP OpenAI-compatible (Ollama/llama.cpp/`jarwinx-models-daemon`) con validación anti-SSRF de URL; factory que elige cliente según entorno. **Probado** (`__tests__/react-loop.test.ts`, `aki.test.ts`). |
| MCP dinámico (L3)       | `agent/mcp/{McpGenerator,McpRegistry,WorkerSandbox}.ts` + `agent/tools/ToolEvaluator.ts` | Generación de tools en runtime, ciclo de vida `pending_approval→active→deprecated`, sandbox y validación estática 0–100. **Probado** (`__tests__/mcp-phase2.test.ts`, `phase4.test.ts`).                                                                                   |
| Bridge AKI              | `agent/bridge/DynamicAkiBridge.ts`                                                       | Envuelve el `AkiBridge` base y enruta tools dinámicas con prefijo `dynamic.`. **Probado** (`aki.test.ts`).                                                                                                                                                                 |
| Stores                  | `agent/stores/{Store,ConversationStore,FeedbackStore,KnowledgeStore}.ts`                 | `Store<T>` genérico + `MemoryStore`; persistencia de conversaciones, feedback 👍/👎 y knowledge con TF-IDF. **Probado** (`phase4.test.ts`).                                                                                                                                |
| Contrato compartido     | `sdk/packages/@winx/web-bridge/src/{presence,theme,session,runtime,types,index}.ts`      | `AgentPresenceEvent`, `VoicePrompt`, `CLevel`, `ActivityOrigin`, `PRESENCE_CHANNEL`, `AGENT_PRESENCE_STATES`; `useWinXTheme()`; detección `native`/`web`; sesión JWT.                                                                                                      |
| Avatar (consumidor)     | `apps/jarwinx/avatar/src/**`                                                             | App completa: `FloatingAvatar`, `AvatarCloud`, `ContextMenu`; hooks `useAvatarState` (suscriptor de presencia + TTS de `VoicePrompt`), `useDrag`, `useParticleCloud`. 8 estados de presencia. **Probado** (`avatar.test.ts`).                                              |
| UI Intelligence         | `components/{ChatView,AgentLog,ToolPanel,LoginView}.tsx` + `hooks/useAgent.ts`           | Chat, log del agente, panel de tools, login PAM; hook que orquesta el `ReActLoop` y publica presencia.                                                                                                                                                                     |

> **Equivalencia de "Fases" internas → este roadmap.** El código usó una
> numeración propia (Fase 1 = ReAct+LLM, Fase 2 = MCP dinámico, Fase 4 =
> aprendizaje continuo) que corresponde al **prototipo M0.5** (abajo), **no** a
> los hitos M1–M8 canónicos. No confundir `phase4.test.ts` con el hito M4.

### B. Lo que está PENDIENTE (🔴 = bloqueante del hito, 🟡 = importante, 🟢 = nice-to-have)

| Pendiente (ruta objetivo)                                                                   | Hito                | Prio | Bloquea a                       |
| ------------------------------------------------------------------------------------------- | ------------------- | ---- | ------------------------------- |
| `agent/runtime/{LiveCore loop real, GovernanceLoop}.ts` (bucle autónomo sobre `service.ts`) | M2.18 / M5.26       | 🔴   | Núcleo Vivo                     |
| Integración `ReActLoop`↔`Runtime`/`ToolRegistry` (delegar tools al gobernador)              | M3.2                | 🔴   | M3–M8                           |
| `agent/runtime/{HistoryCompressor,Tokenizer}.ts`                                            | M4.1                | 🔴   | Contexto largo                  |
| `agent/tools/{business,builtin}/**`                                                         | M3.4 / M4 / M5      | 🔴   | Tools empresariales             |
| `agent/providers/{Phi4EsProvider,ProviderRegistry}.ts` y adapters cloud                     | M1.3 / M2.1         | 🔴   | Multi-proveedor (ver nota M1.3) |
| `agent/stores/{TrajectoryStore,BusinessStore,TaskStore,CheckpointStore,AuditLog}.ts`        | M2 / M3 / M5        | 🔴   | Datos de negocio + auditoría    |
| `agent/context/{AstIndex,VecDB,EmbeddingProvider}.ts`                                       | M4                  | 🔴   | RAG / Document Intelligence     |
| `agent/mcp/transports/{stdio,sse,ws,http}.ts`                                               | M6.1                | 🔴   | MCP externos L2                 |
| `agent/modes/**` y `agent/prompts/**-es.md`                                                 | M3.1 / M1.15        | 🟡   | Modos + prompts ES              |
| `agent/buddy/**` (Actor, Scheduler, workflows, observers)                                   | M8                  | 🟡   | Buddy empresarial               |
| `components/DashboardView.tsx` + `hooks/useDashboard.ts`                                    | M2.16               | 🟡   | KPIs de negocio                 |
| `components/{ToolConfirmationDialog,BuddyPanel}.tsx`, vista Governance                      | M3.8 / M8.5 / M5.29 | 🟡   | Gate L2/L3 + autogobierno       |

### C. Fuera de este workspace (proyecto externo)

- **`phi4/`** (entrenamiento del modelo `phi4-mini-es`) **NO existe** en este
  repositorio: es un proyecto separado y el **gate REQUISITO-0**. Todas las
  rutas `phi4/...` de este documento referencian ese proyecto externo, no
  ficheros locales. M1.3 (provider) puede prototiparse contra `JarWinXLlmClient`
  (genérico OpenAI-compatible, ya existente) sin esperar a `phi4/`.

### D. Orden de ataque sin ambigüedad (próximos 6 ficheros) ✅ COMPLETADA

Los 6 ficheros base de M1→M2→M3 ya existen, probados (`m1-tools.test.ts`,
`service.test.ts`, 35 tests nuevos; suite total 141 pass / 0 fail):

1. ✅ `agent/tools/Tool.ts` — tipo `{ id, trust, cLevel, requiresConfirmation, modes, run }`.
2. ✅ `agent/tools/ToolRegistry.ts` — unifica L1/L2/L3 + `forMode(mode)`.
3. ✅ `agent/tools/aki/AkiToolRegistry.ts` — poblado vía `aki.listTools()` (M1.1).
4. ✅ `agent/runtime/EventBus.ts` — `AgentEventBus` con `seq` y `snapshot` (M2.8).
5. ✅ `agent/runtime/Runtime.ts` — gobernador por modo + confirmación + kill-switch (M3.2).
6. ✅ `agent/service.ts` — entry headless mínimo del LiveCore en `idle` (M2.21).

**Siguiente frente** (ver §B): bucle autónomo real del LiveCore sobre
`service.ts`, integración `ReActLoop`↔`Runtime`, `AuditLog` + elevación C2/C3.

> **Definición de Hecho (DoD) común a todo fichero nuevo**: tipos `strict` sin
> `any`; sin imports de valor de `@winx/*` en lógica testeable (usar
> `import type` para no requerir `node_modules` en `bun test`); test unitario en
> `__tests__/`; cabecera SPDX MIT; `bun test` y `tsc --noEmit` en verde.

---

## REQUISITO-0 — Gate de entrenamiento (bloqueante)

> **Estado**: pendiente · **Prerrequisito absoluto** de M1 y de todos los hitos siguientes.
> Ver especificación completa en `phi4/REQUISITO-0.md`.

El modelo `phi4-mini-es` es el corazón del AutoBot. Antes de implementar
cualquier provider se debe disponer del modelo entrenado y validado.

### R0 — Checklist de aceptación del gate

| #     | Criterio                                                                              | Artefacto esperado                                     |
| ----- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| R0.1  | Phi-4-mini-instruct descargado y verificado en español                                | `phi4/training/models/phi4-mini-base/`                 |
| R0.2  | Dataset SFT ≥ 500 conversaciones en español                                           | `phi4/training/data/processed/es_conversations.jsonl`  |
| R0.3  | Fine-tuning LoRA completado sin errores                                               | `phi4/training/models/phi4-mini-es/lora_adapters/`     |
| R0.4  | Modelo fine-tuneado supera al base en ≥ 3 de 8 preguntas                              | `phi4/training/data/eval/results/eval_report_*.md`     |
| R0.5  | Modelo ONNX int4 generado; responde < 2 s (512 tokens, CPU i7)                        | `phi4/training/models/phi4-mini-es/onnx/`              |
| R0.6  | Al menos un MCP tool call generada correctamente en español                           | Test en `phi4/training/scripts/test_onnx_inference.py` |
| R0.7  | `eval_report.md` documenta resultados cuantitativos                                   | `phi4/training/data/eval/results/`                     |
| R0.8  | Corpus SFT con ≥ 200 trayectorias function calling + categoría `tool_calling` en eval | `phi4/training/data/processed/tool_calling_es.jsonl`   |
| R0.9  | No-regresión de function calling (tasa ≥ base tras SFT)                               | `phi4/training/scripts/evaluate_model.py` (gate)       |
| R0.10 | Contexto largo (> 8 K tokens) preservado tras int4 (LongRoPE)                         | Test en `evaluate_model.py` / `test_onnx_inference.py` |
| R0.11 | Control graduado: ante acción C3 el modelo pide confirmación                          | Categoría `control_graduado` en `preguntas_es.jsonl`   |

> **Gate agéntico (v3.1).** R0.8–R0.11 blindan que el modelo sea agéntico y
> autónomo supervisado, no solo conversacional. Detalle de las mejoras Olive
> que los satisfacen en `phi4/ROADMAP.md` §7.

### R0 — Pasos de ejecución

```bash
cd phi4/training/

# 1. Entorno
python -m venv .venv ; .venv\Scripts\activate
pip install -r requirements.txt

# 2. Descargar modelo base
python scripts/download_base_model.py

# 3. Verificar respuesta en español
python scripts/verify_model.py

# 4. Añadir corpus en data/raw/ y preparar dataset
python scripts/prepare_dataset.py

# 5. Fine-tuning (LoRA fp16 ≥16 GB VRAM / QLoRA 4-bit ≥8 GB VRAM)
olive run --config configs/finetune_lora.json
# o: olive run --config configs/finetune_qlora.json

# 6. Exportar a ONNX int4
olive run --config configs/optimize_onnx.json

# 7. Evaluar
python scripts/evaluate_model.py

# 8. Test inferencia ONNX
python scripts/test_onnx_inference.py
```

### R0 — Capacidades del modelo resultante

| Capacidad                     | phi4-mini-es            | Nota                                              |
| ----------------------------- | ----------------------- | ------------------------------------------------- |
| Texto en español              | ✅ Nativo + fine-tuneado | Objetivo principal del requisito                  |
| Function calling `<\|tool\|>` | ✅ Nativo Phi-4          | Crítico para tools L1/L2/L3                       |
| Contexto 128K tokens          | ✅                       | LongRoPE nativo                                   |
| Visión (imágenes/PDF)         | ❌                       | Requiere Phi-4-Multimodal (opcional M4)           |
| Audio / ASR                   | ❌                       | Requiere Phi-4-Multimodal o Whisper (opcional M6) |
| Inferencia ONNX int4 CPU      | ✅                       | < 2 GB RAM, edge/portátil                         |
| Inferencia vLLM (GPU)         | ✅                       | Para despliegue con carga concurrente             |

---

## M0 — Estabilización ✅ (completado)

> **Estado**: completado el 27-may-2026.

| #   | Tarea                                                                                                                                                                                                                                                                                                                                                                                 | Estado                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 0.1 | Auditoría de cobertura de tests (baseline)                                                                                                                                                                                                                                                                                                                                            | ✅ `archive/test-coverage-baseline-m0.md` |
| 0.2 | Stores `Store<T>` con `MemoryBackend` / `FsBackend`                                                                                                                                                                                                                                                                                                                                   | ✅ `agent/stores/Store.ts`                |
| 0.3 | Tipos `Message`, `ToolCall`, `ToolResult`, `AgentEvent`, `ToolTrustLevel` en barrel `agent/types.ts`                                                                                                                                                                                                                                                                                  | ✅                                        |
| 0.4 | `tsc --noEmit --strict --noUncheckedIndexedAccess` sin errores                                                                                                                                                                                                                                                                                                                        | ✅                                        |
| 0.5 | Reorganización `src/agent/` en `providers/`, `tools/`, `mcp/`, `stores/`, `runtime/`, `context/`, `bridge/`                                                                                                                                                                                                                                                                           | ✅                                        |
| 0.6 | Migración nomenclatura: `WinX-JR` → `WinX OS JR`, `@winx/*` → `@winx/*`                                                                                                                                                                                                                                                                                                               | ✅                                        |
| 0.7 | `wxapp.toml` auditado contra schema oficial y catálogo AKI v1.0                                                                                                                                                                                                                                                                                                                       | ✅                                        |
| 0.8 | `WinXThemeTokens` con `wallpaperUrl` + `blurEnabled`; aplicados en `Drawer/Paper`                                                                                                                                                                                                                                                                                                     | ✅                                        |
| 0.9 | **[Núcleo Vivo]** Oficializar `[app.service]` en `AGENTS.md §4` (§0.5 gap-A) y reflejarlo en ambos `wxapp.toml`; contrato de presencia/voz (`AgentPresenceEvent`, `VoicePrompt`, `CLevel`, `PRESENCE_CHANNEL`) en `@winx/web-bridge`; tipos `LiveCoreState`, `AutonomyBudget`, `ControlElevation`, `LiveCoreStatus` en `agent/runtime/LiveCore.ts`; avatar ampliado a 8 estados + voz | 🟢 hecho                                 |

---

## M0.5 — Prototipo funcional (Fases 1–4) ✅ (completado)

> **Estado**: completado el 29-may-2026. Base sobre la que se construyen M1–M8.
> Detalle fichero a fichero en [Estado actual del código](#estado-actual-del-código--snapshot-29-may-2026) §A.
> Este hito recoge el trabajo del prototipo que **ya existe y está probado**; no
> debe rehacerse, solo extenderse.

| #     | Capacidad                                                                 | Artefacto                                                                          | Estado |
| ----- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------ |
| 0.5.1 | Ciclo ReAct con streaming, parser y gate de tools dinámicas               | `agent/runtime/ReActLoop.ts`                                                       | ✅      |
| 0.5.2 | Clientes LLM (interfaz + mock + HTTP OpenAI-compatible + factory)         | `agent/providers/{LlmClient,MockLlmClient,JarWinXLlmClient,LlmClientFactory}.ts`   | ✅      |
| 0.5.3 | Generación dinámica de MCP (L3) con sandbox, ciclo de vida y evaluador    | `agent/mcp/{McpGenerator,McpRegistry,WorkerSandbox}.ts` + `tools/ToolEvaluator.ts` | ✅      |
| 0.5.4 | Bridge AKI con enrutado de tools dinámicas                                | `agent/bridge/DynamicAkiBridge.ts`                                                 | ✅      |
| 0.5.5 | Stores de aprendizaje continuo (conversación, feedback, knowledge TF-IDF) | `agent/stores/{Store,ConversationStore,FeedbackStore,KnowledgeStore}.ts`           | ✅      |
| 0.5.6 | Productor de presencia → canal InterWinX                                  | `agent/runtime/PresencePublisher.ts`                                               | ✅      |
| 0.5.7 | Avatar consumidor de presencia + TTS de `VoicePrompt`                     | `apps/jarwinx/avatar/src/**`                                                       | ✅      |
| 0.5.8 | UI base (chat, log, panel de tools, login) + `useAgent`                   | `components/**` + `hooks/useAgent.ts`                                              | ✅      |
| 0.5.9 | Cobertura de tests (106 pass / 0 fail, 6 ficheros)                        | `__tests__/{react-loop,presence,aki,mcp-phase2,phase4,a11y}.test.ts`               | ✅      |

> **Límite del prototipo**: NO hay `Runtime` parametrizado por modo, NI
> `EventBus` con `seq`, NI loop real del `LiveCore`, NI `ToolRegistry` unificado,
> NI stores de negocio. Eso es exactamente el contenido de M1–M5 (ver §B del
> snapshot).

---

## M1 — Núcleo AKI + Provider Phi-4-mini-es

> **Prerrequisito**: REQUISITO-0 completado (R0.1–R0.7).
> 
> **Objetivo**: dejar al agente plenamente operativo en **español** sobre
> las tools del kernel WinX OS, con Phi-4-mini-es como provider preferente.

### M1.1 Descubrimiento y registro de tools L1 (AKI)

| #   | Tarea                                                                                                                                                 | Detalle                   | Prio |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---- |
| 1.1 | `AkiToolRegistry`: poblado automáticamente invocando `aki.listTools()`. No asume set fijo — acepta cualquier subconjunto del catálogo v1.0 (40 tools) | Fuente única de verdad L1 | 🔴   |
| 1.2 | Marcar cada tool con `trust: "L1"`, `source: "aki"`, `area`, `requires_confirmation: false`                                                           | Modelo §0.1               | 🔴   |
| 1.3 | Validación cruzada `wxapp.toml ↔ aki.listTools()`: warning si desajuste; error si se invoca tool no declarada                                         | Coherencia                | 🔴   |
| 1.4 | Hot-refresh del registry en `tools_changed`                                                                                                           | —                         | 🟡   |
| 1.5 | Tests de contrato del bridge                                                                                                                          | —                         | 🔴   |

### M1.2 Ejecución directa L1 + auditoría

| #   | Tarea                                                                                   | Detalle        | Prio |
| --- | --------------------------------------------------------------------------------------- | -------------- | ---- |
| 1.6 | `Runtime.invokeTool`: si `trust === "L1"` → ejecutar directamente, sin `pause_required` | Camino feliz   | 🔴   |
| 1.7 | Eventos `tool_call_started` / `tool_call_finished` para toda invocación L1              | Observabilidad | 🔴   |
| 1.8 | Toda invocación L1 entra al `AuditLog` (BLAKE2s, M3.3)                                  | Trazabilidad   | 🔴   |
| 1.9 | `AkiPermissionError` → observación de tool fallida (no crash)                           | Resiliencia    | 🔴   |

### M1.3 Provider Phi-4-mini-es

> Implementación del provider para el modelo entrenado en REQUISITO-0.
> Dos modos de despliegue según hardware disponible.
> 
> **Estado base (M0.5)**: ya existe `agent/providers/JarWinXLlmClient.ts`, un
> cliente HTTP OpenAI-compatible (con validación anti-SSRF) que sirve como
> provider genérico para Ollama / llama.cpp / `jarwinx-models-daemon`. M1.3
> **especializa** ese cliente para el formato nativo `<\|tool\|>` de Phi-4; NO se
> parte de cero. El parser de `<\|tool_call\|>` (1.13) se añade al `ReActLoop`
> existente sin romper el parser ReAct textual actual.

| #    | Tarea                                                                                                                                                                                                       | Detalle                     | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---- |
| 1.10 | `Phi4EsProvider` en `agent/providers/Phi4EsProvider.ts`: adapta `VllmProvider` para el formato nativo `<\|tool\|>…<\|/tool\|>` de Phi-4                                                                     | Provider en español nativo  | 🔴   |
| 1.11 | **Modo ONNX** (CPU/NPU, edge): usa `onnxruntime-genai` via proceso hijo Python o binding WASM. Configurar en `providers.d/phi4-mini-es-onnx.yaml` con `model_path: phi4/training/models/phi4-mini-es/onnx/` | Para máquinas sin GPU       | 🔴   |
| 1.12 | **Modo vLLM** (GPU): `VLLM_URL` apuntando a `python -m vllm.entrypoints.openai.api_server --model phi4/training/models/phi4-mini-es/lora_adapters`. Configurar en `providers.d/phi4-mini-es-vllm.yaml`      | Para GPU ≥ 8 GB VRAM        | 🔴   |
| 1.13 | Parser de respuesta en `Runtime.ts`: detectar `<\|tool_call\|>` en stream, extraer JSON, emitir `tool_call_started` al `EventBus`. Sin afectar otros providers                                              | Compatible con stack actual | 🔴   |
| 1.14 | Capacidades declaradas del provider: `{ function_calling: "native", context_window: 131072, spanish: true, vision: false, audio: false }`                                                                   | Condiciona M4/M6            | 🔴   |
| 1.15 | System prompt base en español (`agent/prompts/phi4-es-system.md`) con instrucciones de cortesía y registro conversacional del corpus SFT                                                                    | Coherencia con fine-tuning  | 🟡   |
| 1.16 | UI **Provider Setup**: tab "Phi-4-mini-es" con selector ONNX/vLLM, campo de ruta del modelo, test de conexión con respuesta en español                                                                      | UX                          | 🟡   |
| 1.17 | Tests de contrato: mock devuelve respuesta con `<\|tool_call\|>` → verificar parser extrae y enruta correctamente                                                                                           | Regresión                   | 🔴   |

### M1.4 Wrappers L1 idiomáticos

| #    | Tool L1                                        | Wrapper                              | Prio |
| ---- | ---------------------------------------------- | ------------------------------------ | ---- |
| 1.18 | `fs.read`                                      | `fs.readText(path)` + `fs.readBytes` | 🔴   |
| 1.19 | `fs.write`                                     | `fs.writeText` + `atomicWriteJson`   | 🔴   |
| 1.20 | `fs.list`                                      | `fs.list(path): Promise<DirEntry[]>` | 🔴   |
| 1.21 | `fs.stat`, `fs.glob`                           | tipos fuertes                        | 🟡   |
| 1.22 | `fs.watch_directory`                           | `fs.watch(path, onEvent)`            | 🟡   |
| 1.23 | `notifications.send`                           | `notify({title, body, urgency?})`    | 🟡   |
| 1.24 | `clipboard.read/write`                         | `clipboard.readText/writeText`       | 🟡   |
| 1.25 | Wrapper genérico `aki.invoke<T>(toolId, args)` | Escape hatch                         | 🔴   |

### M1.5 UI del núcleo

| #    | Tarea                                                                         | Detalle                      | Prio |
| ---- | ----------------------------------------------------------------------------- | ---------------------------- | ---- |
| 1.26 | `ToolPanel`: tools agrupadas por nivel (L1/L2/L3) y área AKI (fs/process/…)   | Claridad                     | 🔴   |
| 1.27 | Vista **Permissions**: permisos declarados en `wxapp.toml` vs estado real SO  | Transparencia                | 🟡   |
| 1.28 | Banner "N tools disponibles · Modelo: Phi-4-mini-es · 0 requieren aprobación" | Refuerza modelo de confianza | 🟢   |

**Aceptación M1:**

- [ ] `ToolPanel` lista tools L1 con badge AKI + área.
- [ ] Agente lee/escribe en `~/Documents/intelligence/` **sin diálogos**.
- [ ] Respuestas del agente en español nativo (Phi-4-mini-es).
- [ ] Parser `<\|tool_call\|>` extrae y enruta correctamente.
- [ ] Tests e2e nativo + web pasan con mismo set de tools.

---

## M2 — Multi-proveedor + EventBus + Stores empresariales

### M2.1 Capa Provider (multi-modelo)

| #   | Tarea                                                                                                                                                   | Detalle         | Prio |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---- |
| 2.1 | Trait `LlmProvider` (`name`, `models`, `chat()`, `stream()`, `embeddings?`, `caps`)                                                                     | Interfaz común  | 🔴   |
| 2.2 | Adapters: `Phi4EsProvider` (preferente), `OpenAIProvider`, `AnthropicProvider`, `OllamaProvider`, `VllmProvider`, `LmStudioProvider`, `JarWinXProvider` | Multi-modelo    | 🔴   |
| 2.3 | `ProviderRegistry` desde `~/.config/intelligence/providers.d/*.yaml` (L1 `fs.read`)                                                                     | Descubrimiento  | 🟡   |
| 2.4 | UI **Provider Setup** con tabs, formularios BYOK, estado de conexión                                                                                    | UX              | 🟡   |
| 2.5 | Selector de modelo por rol: `chat` (Phi-4-mini-es por defecto), `tools`, `reasoning`, `embeddings`                                                      | Especialización | 🟡   |
| 2.6 | Fallback multi-proveedor con backoff exponencial ante 429/503                                                                                           | Resiliencia     | 🟡   |
| 2.7 | Tokenizador local (`tiktoken` WASM) para compresión y estimación de coste                                                                               | —               | 🟡   |

### M2.2 EventBus + Streaming

| #    | Tarea                                                                                                                                                                                                  | Detalle                   | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ---- |
| 2.8  | `AgentEventBus` con `seq: number` monótono                                                                                                                                                             | Base del sistema reactivo | 🔴   |
| 2.9  | Eventos: `snapshot`, `stream_delta`, `message_added`, `tool_call_started`, `tool_call_finished`, `pause_required`, `pause_cleared`, `thread_updated`                                                   | Set completo              | 🔴   |
| 2.10 | UI consume eventos con `useAgentStream(threadId)`; reconnect con snapshot                                                                                                                              | Resiliencia UI            | 🔴   |
| 2.11 | Pausa / reanudación del loop ReAct                                                                                                                                                                     | —                         | 🟡   |
| 2.12 | Suscripción a `WSS /api/events` de JarWinX Server: `theme.changed`, `power_state_changed` (pausar subagentes en sleep), `network_state_changed` (modo offline: deshabilitar providers cloud + MCPs L2) | Reactivo al SO            | 🟡   |

### M2.3 Stores empresariales (nuevo)

> Añade stores de dominio de negocio sobre la infraestructura FS de `intelligence`.

| #    | Tarea                                                                                                                                                           | Detalle                        | Prio |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---- |
| 2.13 | `TrajectoryStore` con `FsBackend` en `~/Documents/intelligence/trajectories/{chatId}.json`. Escritura atómica `.tmp` → `rename` (`atomicWriteJson`)             | Trayectorias persistentes      | 🔴   |
| 2.14 | `BusinessStore` (extiende `Store<T>`): colecciones `invoices`, `contracts`, `clients`, `reports`, `drafts` en `~/Documents/intelligence/business/*.json` via L1 | Datos de negocio               | 🔴   |
| 2.15 | Tipos en `agent/types.ts`: `InvoiceRecord`, `ContractRecord`, `ClientRecord`, `BusinessKpi`                                                                     | Tipado compartido              | 🔴   |
| 2.16 | `DashboardView` (nueva ruta `/dashboard`): grid MUI con KPIs del `BusinessStore` + `TaskStore`, `AgentActivityFeed` (últimas N acciones del `AuditLog`)         | Vista principal de negocio     | 🟡   |
| 2.17 | Migración de esquema con `version` + migrador `migrateTrajectory`                                                                                               | Evolución sin pérdida de datos | 🟡   |

### M2.4 Núcleo Vivo mínimo (`LiveCore`) — §0.3

| #    | Tarea                                                                                                                                                         | Detalle                | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---- |
| 2.18 | `LiveCore`: `Runtime` de larga duración que arranca con la sesión y permanece en `idle`; expone `start()`, `pause()`, `resume()`, `getState(): LiveCoreState` | Proceso siempre activo | 🔴   |
| 2.19 | **Lazo de percepción**: el `LiveCore` se suscribe a `WSS /api/events` (§M2.2 2.12) y a observers internos; encola "señales" sin actuar todavía                | Base reactiva          | 🔴   |
| 2.20 | **Kill-switch global** accesible desde UI + tray (nativo) + `intelligence-cli pause`; estado persistido en `~/.config/intelligence/livecore.json`             | Seguridad §0.3.2       | 🔴   |
| 2.21 | Entry headless `src/service.ts` (modo nativo) y simulación como ventana oculta con `WINX_DEV_MOCK=1`; cliente UI se conecta al núcleo, no lo crea             | §0.5.1 / gap-A         | 🔴   |
| 2.22 | Tray persistente (`@winx/desktop` `Tray`) con estado `idle/pensando/actuando/atención` y menú pausar/abrir chat                                               | §0.5.1                 | 🟡   |
| 2.23 | Indicador de estado en JarWinX Web Shell vía `GET /apps/:id/status` + reenvío de `notification` por `WSS /api/events`                                         | §0.5.2                 | 🟡   |

**Aceptación M2**: configurar Phi-4-mini-es desde UI, lanzar chat, cerrar y reabrir recuperando el hilo; `DashboardView` muestra KPIs vacíos (estructura lista); el `LiveCore` arranca en `idle`, percibe eventos del SO y es pausable desde el kill-switch sin cerrar la app.

---

## M3 — Modos de agente + Tools empresariales L1/L2/L3

### M3.1 Modos de agente

| #   | Tarea                                                                                                   | Detalle        | Prio |
| --- | ------------------------------------------------------------------------------------------------------- | -------------- | ---- |
| 3.1 | `AgentMode = "no_tools" \| "explore" \| "agent" \| "task_planner" \| "task_agent"`                      | —              | 🔴   |
| 3.2 | Refactor `ReActLoop` → `Runtime(mode, ToolRegistry)`                                                    | Parametrizable | 🔴   |
| 3.3 | `ToolRegistry.forMode(mode)`: tools L1 lectura disponibles en **todos los modos** incluyendo `no_tools` | —              | 🔴   |
| 3.4 | Selector de modo en cabecera del chat                                                                   | UI             | 🟡   |
| 3.5 | Prompts por modo en `agent/prompts/{mode}-es.md` (en español)                                           | —              | 🟡   |

### M3.2 Confirmación de tools (solo L2 y L3)

| #    | Tarea                                                                                                        | Detalle           | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------ | ----------------- | ---- |
| 3.6  | `requires_confirmation: boolean \| "first_time" \| "always"` en definición L2/L3                             | Manifesto         | 🔴   |
| 3.7  | `pause_required` con payload `{tool, args, risk, trust_level}` antes de ejecutar tool marcada                | —                 | 🔴   |
| 3.8  | `ToolConfirmationDialog` (MUI) con Aceptar/Rechazar/Editar args                                              | UI de gate        | 🔴   |
| 3.9  | Persistencia `"first_time"` en `~/.config/intelligence/tool-policies.json` via L1                            | —                 | 🟡   |
| 3.10 | Validador anti path-traversal para args paths de L2/L3: rechazar `..`, rechazar absolutos fuera de whitelist | Seguridad crítica | 🔴   |

### M3.2b Control graduado C0–C3 + presupuesto de autonomía (§0.4 / §0.3.2)

| #     | Tarea                                                                                                                            | Detalle                  | Prio |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- |
| 3.10d | Asignar `CLevel` (C0–C3) a cada tool del `AkiToolRegistry` derivado del área AKI; badge en `ToolPanel`                           | §0.4                     | 🔴   |
| 3.10e | `AutonomyBudget`: límites de acciones/hora, tokens/día y tools por ciclo para el `LiveCore`; al agotarse → `idle` + notificación | Seguridad §0.3.2         | 🔴   |
| 3.10f | El `LiveCore` autónomo limitado a C0–C1; `Runtime.requestElevation(level, ttl)` exige confirmación humana para C2/C3 temporal    | §0.4                     | 🔴   |
| 3.10g | Vista **Governance**: reglas aprendidas (§0.6) con aceptar/descartar; el autogobierno nunca toca `wxapp.toml`                    | Autogobierno supervisado | 🟡   |

### M3.3 Auditoría BLAKE2s

| #    | Tarea                                                                                                                                                                                                              | Detalle                             | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ---- |
| 3.11 | `AuditLog` append-only en `~/Documents/intelligence/audit/YYYY-MM-DD.log.ndjson` via L1                                                                                                                            | —                                   | 🟡   |
| 3.12 | Entrada: `ts`, `chatId`, `tool`, `trust_level`, `c_level`, `initiated_by` (`"user"`\|`"autonomous"`), `args_hash`, `result_hash`, `prev_hash` (BLAKE2s hash-chain, compatible con `/var/log/winxos/aki-audit.log`) | Distingue acción autónoma de manual | 🟡   |
| 3.13 | Script `audit:verify` (Bun) que recorre la cadena                                                                                                                                                                  | —                                   | 🟢   |

### M3.4 Tools empresariales registradas en el ToolRegistry

#### L1 — Sin gate (lectura de BusinessStore)

| #    | Tool                                 | Descripción                                     | Modos              |
| ---- | ------------------------------------ | ----------------------------------------------- | ------------------ |
| 3.14 | `business.query(collection, filter)` | Lee del `BusinessStore` via L1 `fs.readText`    | todos              |
| 3.15 | `calendar.list(range)`               | Lee ficheros `.ics` locales via L1              | `explore`, `agent` |
| 3.16 | `crm.get(clientId)`                  | Lee cliente del `BusinessStore`                 | `explore`, `agent` |
| 3.17 | `report.generate(template, data)`    | Renderiza Markdown desde plantilla + datos      | `task_agent`       |
| 3.18 | `search.business(query)`             | Full-text sobre `BusinessStore` (sqlite-vec M4) | todos              |

#### L2 — Opt-in (escritura controlada)

| #    | Tool                                 | Descripción                                              | Confirmación             |
| ---- | ------------------------------------ | -------------------------------------------------------- | ------------------------ |
| 3.19 | `business.write(collection, record)` | Escribe en `BusinessStore` via `FsBackend`               | `"first_time"`           |
| 3.20 | `task.create(title, assignee, due)`  | Crea en `TaskStore` (M5)                                 | `false` (no destructiva) |
| 3.21 | `calendar.create(event)`             | Crea evento `.ics` local                                 | `"first_time"`           |
| 3.22 | `report.save(name, content)`         | Guarda en `~/Documents/intelligence/reports/` via L1     | `false`                  |
| 3.23 | `email.draft(to, subject, body)`     | Guarda borrador en `BusinessStore.drafts` — **no envía** | `false`                  |

#### L3 — Gate en cada uso (irreversibles)

| #    | Tool                                    | Riesgo                                     | Gate UI                                       |
| ---- | --------------------------------------- | ------------------------------------------ | --------------------------------------------- |
| 3.24 | `email.send(draftId)`                   | Envío definitivo via SMTP                  | `ToolConfirmationDialog` con preview completo |
| 3.25 | `record.delete(collection, id)`         | Elimina registro `BusinessStore`           | Diálogo con nombre y consecuencias            |
| 3.26 | `api.post_external(url, payload)`       | POST a API externa (ERP, pasarela de pago) | Diálogo con URL + payload resumido            |
| 3.27 | `report.publish(reportId, destination)` | Publica en canal externo                   | Diálogo con lista de destinatarios            |

**Aceptación M3**: cambiar de `EXPLORE` a `AGENT` cambia set de tools; `fs.write` (L1) no muestra diálogo; `email.send` (L3) muestra diálogo; audit log verificable.

---

## M4 — Contexto inteligente + Document Intelligence

### M4.1 Tokenizer y compresión de historial

| #   | Tarea                                                                                                    | Detalle | Prio |
| --- | -------------------------------------------------------------------------------------------------------- | ------- | ---- |
| 4.1 | `HistoryCompressor` 4 fases: dedup ficheros → compresión resultados → corrección huérfanos → límite duro | —       | 🔴   |
| 4.2 | Niveles `Absent → Low → Medium → High` configurables por modelo (128K en Phi-4-mini-es)                  | —       | 🔴   |
| 4.3 | Métricas `tokens_before/after/phase_applied` emitidas al EventBus                                        | —       | 🟡   |

### M4.2 AST con tree-sitter WASM

| #   | Tarea                                                                          | Detalle | Prio |
| --- | ------------------------------------------------------------------------------ | ------- | ---- |
| 4.4 | Integrar `web-tree-sitter` (WASM)                                              | —       | 🔴   |
| 4.5 | Grammars: TS, JS, Python, Rust, Java, C, C++, Go, Markdown, JSON, TOML         | —       | 🔴   |
| 4.6 | `AstIndex`: `definitions(path)`, `references(symbol)`, `outline(path)`         | —       | 🔴   |
| 4.7 | Tools `ast.definition`, `ast.references`, `ast.outline` (L2)                   | —       | 🟡   |
| 4.8 | Indexado incremental via `fs.watch_directory` (L1 wrapper M1.22) — sin polling | —       | 🟡   |

### M4.3 VecDB y búsqueda semántica

| #    | Tarea                                                                                    | Detalle          | Prio |
| ---- | ---------------------------------------------------------------------------------------- | ---------------- | ---- |
| 4.9  | `sqlite-vec` WASM sobre OPFS (web) / fichero `vecdb.sqlite` via L1 (nativo)              | —                | 🔴   |
| 4.10 | Embeddings local: `transformers.js` con `nomic-embed-text` o `all-MiniLM-L6-v2` (~25 MB) | Offline-first    | 🔴   |
| 4.11 | Cache de embeddings por hash de contenido                                                | —                | 🟡   |
| 4.12 | Tools `vec.search(query, k)` y `vec.index(path)` (L2)                                    | —                | 🟡   |
| 4.13 | RAG automático: inyectar top-k chunks relevantes antes de cada turno                     | —                | 🟡   |
| 4.14 | Filtros de privacidad (`*.env`, `*secret*`, `*NIF*`, `*IBAN*`, `node_modules/**`)        | Protección datos | 🟡   |

### M4.4 Document Intelligence (extracción empresarial)

> **Decisión de arquitectura — visión:**
> Phi-4-mini-es es texto + function calling **únicamente**. Para documentos con
> texto embebido (>80% del parque empresarial real) `pdfjs-dist` es suficiente.
> Para documentos escaneados/imágenes, `Tesseract.js` WASM (OCR clásico, ~22 MB,
> sin GPU) cubre el 90%+ de los casos. Phi-4-Multimodal añade razonamiento visual
> semántico sobre layouts complejos pero exige +12 GB de disco y +4–8 GB de VRAM
> adicionales sobre el stack ya existente. **No es requisito; se trata como
> feature-flag `VISION_PROVIDER=phi4-multimodal` activable por el operador.**
> 
> | Estrategia                 | Cobertura                                                 | Disco adicional | GPU                  | Cuándo elegirla               |
> | -------------------------- | --------------------------------------------------------- | --------------- | -------------------- | ----------------------------- |
> | `pdfjs-dist` (base)        | PDFs con texto embebido                                   | 1 MB WASM       | No                   | Siempre — capa 1              |
> | `Tesseract.js` WASM (base) | Docs escaneados, imágenes de texto                        | 22 MB WASM      | No                   | Facturas escaneadas, tickets  |
> | `Phi-4-Multimodal` (flag)  | Layouts complejos, imágenes con contexto visual semántico | +12 GB          | Sí (≥8 GB VRAM int4) | Solo si pdfjs+Tesseract falla |

| #     | Tarea                                                                                                                                                                                                                                                                                                       | Detalle                       | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---- |
| 4.15  | `DocumentUploader` (ruta `/documents`): drag-drop de `.txt`, `.md`, `.csv`, `.json`, `.pdf`; preview                                                                                                                                                                                                        | Punto de entrada documental   | 🔴   |
| 4.16  | **[Requisito]** Pipeline de ingesta capa 1: PDF → texto via `pdfjs-dist` WASM → chunking → `vec.index`                                                                                                                                                                                                      | Cubre PDFs con texto embebido | 🔴   |
| 4.16b | **[Requisito]** Pipeline capa 2: si `pdfjs-dist` devuelve < 50 chars por página → OCR con `Tesseract.js` WASM (`tesseract.js`, idioma `spa+eng`) via `process.start` L1. Resultado: texto plano                                                                                                             | Cubre docs escaneados sin GPU | 🔴   |
| 4.17  | Tool L2 `document.extract(filePath, schema)`: Phi-4-mini-es extrae campos JSON del texto (capa 1 o 2) via function calling con `guided_json`. Funciona sobre texto plano, no imagen directa                                                                                                                 | Extracción estructurada       | 🔴   |
| 4.18  | Resultado guardado en `BusinessStore` y embedding en `sqlite-vec`                                                                                                                                                                                                                                           | Persistencia                  | 🔴   |
| 4.19  | **[Feature-flag `VISION_PROVIDER=phi4-multimodal`]** Capa 3 opcional: si el flag está activo Y el fichero es imagen/PDF que falló capa 1+2, enviar a Phi-4-Multimodal via `VllmProvider` usando `<\|image_1\|>`. Coste: +12 GB disco, +4–8 GB VRAM sobre el stack base. Activar solo si hardware lo permite | Razonamiento visual complejo  | 🔵   |

#### Schemas de extracción empresarial

| #    | Tipo                     | Campos                                                                          | Prio |
| ---- | ------------------------ | ------------------------------------------------------------------------------- | ---- |
| 4.20 | **Facturas**             | `proveedor, nif, fecha, importe_base, iva_pct, total, lineas[], numero_factura` | 🔴   |
| 4.21 | **Contratos**            | `partes[], fecha_inicio, fecha_fin, clausulas_clave[], importe_anual, tipo`     | 🟡   |
| 4.22 | **Informes financieros** | `periodo, ingresos, gastos, beneficio_neto, variacion_yoy, kpis[]`              | 🟡   |
| 4.23 | **Schema personalizado** | Usuario define campos desde UI → agente extrae                                  | 🟢   |

**Aceptación M4**: subir factura PDF, agente extrae campos NIF/total/fecha en JSON vía texto, guarda en `BusinessStore.invoices`; `vec.search` devuelve top-5 chunks; compresión activa visible.

---

## M5 — Subagentes + Knowledge + Kanban empresarial

### M5.1 Subagentes (infraestructura + roles empresariales)

| #   | Tarea                                                                                              | Detalle | Prio |
| --- | -------------------------------------------------------------------------------------------------- | ------- | ---- |
| 5.1 | `Subagent` = `Runtime` en Web Worker, hereda bridge AKI. Se pausa en `power_state_changed` (sleep) | —       | 🔴   |
| 5.2 | Tool `subagent.spawn({mode, prompt, tools_allowed, parallel})`                                     | —       | 🔴   |
| 5.3 | Coordinador con `Promise.all` para subagentes paralelos                                            | —       | 🟡   |
| 5.4 | UI **AgentLog** anidada (árbol de hilos)                                                           | —       | 🟡   |

#### Roles de subagentes empresariales

| #   | Rol                 | Tools asignadas                                                      | Cuándo spawnear                       |
| --- | ------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| 5.5 | `DataAnalyst`       | `business.query`, `search.business`, `report.generate`, `vec.search` | Plan requiere análisis de datos       |
| 5.6 | `DocumentProcessor` | `document.extract`, `vec.index`, `business.write`                    | Documentos pendientes de procesar     |
| 5.7 | `Communicator`      | `email.draft`, `email.send` (L3), `calendar.list`                    | Comunicaciones pendientes de revisión |
| 5.8 | `TaskPlanner`       | `task.create`, `task.move`, `task.complete`, `business.query`        | Planes de acción multi-paso           |

### M5.2 Checkpoints

| #    | Tarea                                                                       | Detalle | Prio |
| ---- | --------------------------------------------------------------------------- | ------- | ---- |
| 5.9  | `CheckpointStore`: snapshot de `~/Documents/intelligence/workspace/` via L1 | —       | 🟡   |
| 5.10 | Diff entre checkpoint y estado actual (`jsdiff`)                            | —       | 🟡   |
| 5.11 | UI **Checkpoints** con preview y Restore (confirmación humana, no tool)     | —       | 🟡   |
| 5.12 | Checkpoint automático antes de tool destructiva                             | —       | 🟢   |

### M5.3 Knowledge Graph

| #    | Tarea                                                                                                                                                                          | Detalle                         | Prio |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ---- |
| 5.13 | `KnowledgeStore` persistido en `knowledge/*.json` via L1                                                                                                                       | —                               | 🟡   |
| 5.14 | **Corpus RAG empresarial:** indexar en `sqlite-vec` los documentos de `BusinessStore` (manuales, procedimientos, facturas históricas) con metadata `{tipo, fecha, relevancia}` | Base de conocimiento de negocio | 🔴   |
| 5.15 | Auto-indexación: cuando el agente genera un informe o completa tarea, lo indexa con metadata                                                                                   | Aprendizaje continuo            | 🟡   |
| 5.16 | Vista grafo `react-flow` con filtro por `tipo: "procedimiento" \| "factura" \| "contrato" \| "informe"`                                                                        | —                               | 🟡   |

### M5.4 Tasks Kanban empresarial

| #    | Tarea                                                                                                                               | Detalle                       | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---- |
| 5.17 | `TaskStore` con estados `planning → active → paused → completed → abandoned`                                                        | —                             | 🟡   |
| 5.18 | Tipos empresariales: `InvoiceReview`, `ContractRenewal`, `ReportGeneration`, `ClientFollowUp`, `EmailApproval`                      | Sub-tipos del `Task` genérico | 🔴   |
| 5.19 | UI **Tasks** Kanban (MUI + `@dnd-kit`) con filtro "por agente" vs "manual"                                                          | —                             | 🟡   |
| 5.20 | Integración M4 → M5: cuando `document.extract` detecta factura con vencimiento próximo → crea tarea `InvoiceReview` automáticamente | —                             | 🟡   |
| 5.21 | Tools `task.create/move/complete`                                                                                                   | —                             | 🟢   |

### M5.5 Worktrees y Trajectory memos

| #    | Tarea                                                                                          | Detalle | Prio |
| ---- | ---------------------------------------------------------------------------------------------- | ------- | ---- |
| 5.22 | `WorktreeManager` con `list/switch/create` sobre `~/Documents/intelligence/workspaces/` via L1 | —       | 🟡   |
| 5.23 | Cambio de workspace sin reiniciar: invalidar caches AST/VecDB, emitir `workspace_switched`     | —       | 🟡   |
| 5.24 | UI **WorkspaceSwitcher** en cabecera                                                           | —       | 🟡   |
| 5.25 | `TrajectoryMemoStore`: resúmenes y marcadores por trayectoria                                  | —       | 🟢   |

### M5.6 Lazo de gobierno — autoaprendizaje que ajusta comportamiento (§0.6)

| #    | Tarea                                                                                                                                                       | Detalle                  | Prio |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- |
| 5.26 | `GovernanceLoop`: tercer lazo del `LiveCore` que correlaciona `FeedbackStore` ↔ `TrajectoryStore` ↔ `AuditLog` y deriva ajustes                             | Cierre del bucle vivo    | 🔴   |
| 5.27 | Re-ranking contextual de tools y ejemplos few-shot según feedback 👍/👎 y ratio éxito/error; penalización de tools L3 inestables (extiende `ToolEvaluator`) | Autoaprendizaje activo   | 🔴   |
| 5.28 | `policies.json` (vía L1): reglas aprendidas auditables y reversibles; **nunca** modifica `wxapp.toml` ni auto-concede permisos                              | Límite duro de seguridad | 🔴   |
| 5.29 | Vista **Governance** (UI): muestra cada regla aprendida con aceptar/descartar (autogobierno supervisado, no caja negra)                                     | Transparencia            | 🟡   |
| 5.30 | `memory_gardener` ligero: síntesis periódica de patrones recurrentes del `KnowledgeStore` en "memos de procedimiento" reutilizables                         | Memoria a largo plazo    | 🟡   |

**Aceptación M5**: spawn de 2 subagentes paralelos desde un planner; "Audita las facturas de abril" → orquestador spawnea N `DocumentProcessor` en paralelo, `DataAnalyst` consolida anomalías, `TaskPlanner` crea tareas de revisión; tras varias interacciones con feedback, la vista **Governance** propone al menos una regla aprendida que el usuario puede aceptar o descartar.

---

## M6 — MCPs empresariales + Voz + VCS

> ✅ **PRODUCTO completado 14-jun-2026** (35 tests): transportes stdio/sse/http/ws + McpClient + McpConfigLoader; audio.transcribe/summarize (Whisper DI) + AudioUploader; git.status/diff/commit_message_generate; FollowupSuggester. Externos por inyección de dependencias.

### M6.1 MCP externos (L2) + generador dinámico (L3)

| #   | Tarea                                                                                           | Detalle                | Prio |
| --- | ----------------------------------------------------------------------------------------------- | ---------------------- | ---- |
| 6.1 | Transporte **stdio** via L1 `process.start`                                                     | —                      | 🔴   |
| 6.2 | Transporte **SSE** via `EventSource`                                                            | —                      | 🔴   |
| 6.3 | Transporte **HTTP** independiente                                                               | —                      | 🟡   |
| 6.4 | Transporte **WebSocket** (modo web)                                                             | —                      | 🟡   |
| 6.5 | Schema `mcp_unified_schema.yaml` validado con Zod al cargar                                     | —                      | 🟡   |
| 6.6 | **McpGenerator dinámico** (L3) convive como generador local                                     | Diferencial preservado | 🔴   |
| 6.7 | Soporte MCP Prompts, Resources y Sampling                                                       | —                      | 🟡   |
| 6.8 | `agent.followup_suggestions(threadId)`: 2-3 prompts sugeridos en español bajo el último mensaje | —                      | 🟡   |

#### MCPs empresariales (L2)

| #    | MCP Server                                      | Capacidades                                           | Transporte | Prio |
| ---- | ----------------------------------------------- | ----------------------------------------------------- | ---------- | ---- |
| 6.9  | `mcp-email` (Nodemailer / IMAP)                 | `email.list_inbox`, `email.draft`, `email.send` (L3)  | stdio      | 🔴   |
| 6.10 | `mcp-calendar` (CalDAV / Google Calendar BYOK)  | `calendar.list`, `calendar.create`, `calendar.update` | SSE/HTTP   | 🟡   |
| 6.11 | `mcp-web-search` (SearXNG local o Brave API)    | `web.search(query)`                                   | HTTP       | 🟡   |
| 6.12 | `mcp-erp` (conector genérico REST)              | `erp.get`, `erp.post` (L3)                            | HTTP       | 🟢   |
| 6.13 | `mcp-filesystem` (olive-recipes / official MCP) | `fs.*` extendido                                      | stdio      | 🟡   |

> Todos declarados en `~/.config/intelligence/mcp.d/business-*.yaml` validados contra `mcp_unified_schema.yaml`.

### M6.2 Voz

> **Decisión de arquitectura — ASR:**
> Phi-4-mini-es es texto-only. Para ASR, **Whisper es el requisito base**:
> cubre español con calidad muy alta, no requiere GPU extra, y comparte el
> proceso de descarga via L1 `process.start`. Phi-4-Multimodal añade integración
> nativa y soporte de hasta 2.8h de audio sin segmentación, pero consume
> +12 GB disco y +4–8 GB VRAM sobre el stack ya existente.
> **No es requisito; se trata como feature-flag `AUDIO_PROVIDER=phi4-multimodal`.**
> 
> | Estrategia ASR                            | Calidad ES     | Disco adicional       | GPU                   | Cuándo elegirla                                |
> | ----------------------------------------- | -------------- | --------------------- | --------------------- | ---------------------------------------------- |
> | `@winx/speech` STT (L1)                   | Depende del SO | 0 (integrado WinX OS) | No                    | Dictado en tiempo real                         |
> | `whisper-medium` via `process.start` L1   | Muy buena      | 1.5 GB                | No (lento) / Opcional | Reuniones < 30 min, portátil                   |
> | `whisper-large-v3` via `process.start` L1 | Excelente      | 3 GB                  | Recomendado           | **Requisito de calidad** para reuniones largas |
> | `Phi-4-Multimodal` (flag)                 | Excelente      | +12 GB                | Sí (≥8 GB VRAM int4)  | Solo si ya se tiene el modelo activo por M4    |

| #    | Tarea                                                                                                                                                                                                                                                                                                                                                                                   | Detalle                                          | Prio |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---- |
| 6.14 | TTS de respuestas usando `@winx/speech` L1 (si declarado en `wxapp.toml`)                                                                                                                                                                                                                                                                                                               | —                                                | 🟡   |
| 6.15 | STT con dictado al input del chat via `@winx/speech` L1 (en tiempo real)                                                                                                                                                                                                                                                                                                                | —                                                | 🟡   |
| 6.16 | **[Requisito]** Tool L2 `audio.transcribe(filePath, lang?)`: invoca `whisper-large-v3` via L1 `process.start` (o `whisper-medium` en hardware limitado). Segmentación automática para ficheros > 30 min. Config en `providers.d/whisper.yaml`                                                                                                                                           | Transcripción de reuniones — sin GPU obligatorio | 🟡   |
| 6.17 | Tool L2 `audio.summarize(filePath)`: `audio.transcribe` → texto → Phi-4-mini-es resume en español extrayendo action items con `guided_json`                                                                                                                                                                                                                                             | Reunión → action items                           | 🟡   |
| 6.18 | Post-procesamiento: action items → `task.create` en `TaskStore`                                                                                                                                                                                                                                                                                                                         | —                                                | 🟡   |
| 6.19 | `AudioUploader` (ruta `/audio`): drag-drop MP3/WAV/M4A, grabación desde micrófono, barra de progreso de transcripción                                                                                                                                                                                                                                                                   | —                                                | 🟡   |
| 6.20 | **[Feature-flag `AUDIO_PROVIDER=phi4-multimodal`]** Si el flag está activo Y el modelo Phi-4-Multimodal ya está descargado (por M4 capa 3), usarlo en lugar de Whisper: inferencia end-to-end hasta 2.8h sin segmentación. No descarga el modelo de forma independiente — reutiliza la instalación de M4.19. Coste incremental: 0 disco si M4.19 activo; +12 GB si se activa solo M6.20 | Solo tiene sentido si M4.19 ya está activo       | 🔵   |

### M6.3 VCS

| #    | Tarea                                                                    | Detalle | Prio |
| ---- | ------------------------------------------------------------------------ | ------- | ---- |
| 6.21 | Cliente Git mínimo (`isomorphic-git` o L1 `git.*`)                       | —       | 🟡   |
| 6.22 | Tools `git.status / git.diff / git.commit_message_generate` (en español) | —       | 🟡   |
| 6.23 | UI panel "Code Review" con diff y aprobación                             | —       | 🟢   |

**Aceptación M6**: conectar `mcp-email` y ver tools en `ToolPanel` con badge "L2"; subir audio de reunión → resumen en español → tareas creadas en Kanban.

---

## M7 — Observabilidad + Métricas de negocio + Distribución

> ✅ **PRODUCTO completado 14-jun-2026** (26 tests): Telemetry withSpan; MetricsRegistry 7.10–7.16 (p50/p95, Prometheus); i18n ES default (R0) + EN/FR; CSP hardening; SBOM SPDX 2.3 + manifiesto .wxpkg reproducible (ADR-0007).

### M7.1 Observabilidad técnica

| #   | Tarea                                                                 | Detalle | Prio |
| --- | --------------------------------------------------------------------- | ------- | ---- |
| 7.1 | Instrumentación `console.timing` + `withSpan(name, fn)`               | —       | 🟡   |
| 7.2 | Export OpenTelemetry-web opcional (OTLP HTTP)                         | —       | 🟢   |
| 7.3 | Endpoint `/__metrics` en dev mode                                     | —       | 🟢   |
| 7.4 | i18n con `react-i18next`: **ES por defecto** (forzado por R0), EN, FR | —       | 🟡   |
| 7.5 | Auditoría a11y con `axe-core` en CI                                   | —       | 🔴   |
| 7.6 | Endurecimiento CSP                                                    | —       | 🔴   |
| 7.7 | Empaquetado `.wxpkg` reproducible con SBOM SPDX                       | —       | 🔴   |
| 7.8 | Storybook para componentes públicos                                   | —       | 🟢   |
| 7.9 | Modo CLI `intelligence-cli` (Bun) sin UI                              | —       | 🟢   |

### M7.2 Métricas de negocio (nuevo)

Emitidas al endpoint `/__metrics` y visualizadas en `DashboardView` (M2.16):

| #    | Métrica                                                                         | Fuente                  |
| ---- | ------------------------------------------------------------------------------- | ----------------------- |
| 7.10 | `documents_processed_total` — documentos extraídos con éxito                    | `document.extract`      |
| 7.11 | `tasks_created_by_agent` vs `tasks_created_by_human` — ratio de automatización  | `TaskStore`             |
| 7.12 | `emails_drafted` vs `emails_sent_l3_approved` — tasa de aprobación              | `AuditLog` L3           |
| 7.13 | `avg_extraction_confidence` — promedio de confianza en extracción (logprobs)    | `document.extract`      |
| 7.14 | `meetings_transcribed_minutes` — minutos de audio procesados                    | `audio.transcribe`      |
| 7.15 | `business_goal_completion_rate` — tareas `task_agent` completadas vs. abortadas | `TaskStore` + `Runtime` |
| 7.16 | `phi4_es_response_latency_p50/p95` — latencia del modelo en español             | `Phi4EsProvider`        |

**Aceptación M7**: `.wxpkg` firmado y verificado; UI en ES por defecto; `DashboardView` muestra ≥ 5 métricas de negocio; a11y sin violaciones WCAG 2.1 AA.

---

## M8 — Buddy mode empresarial (opt-in)

> ✅ **PRODUCTO completado 14-jun-2026** (23 tests): Scheduler determinista + BuddyEventBus + ConversationLedger (AuditLog BLAKE2s) + Drafts + classify; 5 workflows + 5 observers; orquestador feature-flag OFF (0 overhead) + BuddyPanel.

> **Feature-flag OFF por defecto.** Subsistema de agente autónomo persistente
> con workflows + observers en background. Combina el Buddy de REFACT con
> los workflows empresariales del `phi4/ROADMAP`.

### M8.1 Infraestructura Buddy

| #   | Tarea                                                                                           | Detalle | Prio |
| --- | ----------------------------------------------------------------------------------------------- | ------- | ---- |
| 8.1 | `src/agent/buddy/` con `Actor` + `Scheduler` + `EventBus` dedicado (separado del bus principal) | —       | 🟡   |
| 8.2 | `conversation_ledger` reutilizando `AuditLog` (M3.3, BLAKE2s) como backend                      | —       | 🟡   |
| 8.3 | `drafts` store (extiende M5): buffer de sugerencias antes de enviarse al usuario                | —       | 🟢   |
| 8.4 | Clasificación semántica `Fact / Opportunity / Issue / Pulse` sobre eventos del Buddy bus        | —       | 🟡   |
| 8.5 | UI `BuddyPanel` lateral colapsable: actividades, salud, sugerencias                             | —       | 🟡   |

### M8.2 Workflows del Buddy

| #    | Workflow             | Disparador                             | Acción autónoma                                                                                  | Prio |
| ---- | -------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------ | ---- |
| 8.6  | `invoice_monitor`    | Cron diario 08:00                      | Escanea `BusinessStore.invoices`, detecta vencimientos ≤ 7 días, crea tareas `InvoiceReview`     | 🟡   |
| 8.7  | `monthly_close`      | Cron día 1 de mes                      | Spawnea `DataAnalyst` → recopila datos del mes → genera informe → `email.draft` para responsable | 🟡   |
| 8.8  | `email_backlog`      | Cron cada hora (si `mcp-email` activo) | Lee inbox sin responder, categoriza por urgencia, genera borradores para los urgentes en español | 🟢   |
| 8.9  | `security_whisperer` | On-demand / semanal                    | Revisión proactiva de configs y permisos                                                         | 🟡   |
| 8.10 | `memory_gardener`    | Semanal                                | Refresh y archivo de memos M5.25                                                                 | 🟡   |

### M8.3 Observers empresariales

| #    | Observer             | Evento                               | Alerta                                                          | Prio |
| ---- | -------------------- | ------------------------------------ | --------------------------------------------------------------- | ---- |
| 8.11 | `budget_anomaly`     | Cambio en `BusinessStore.invoices`   | Importe mensual supera umbral → `Opportunity` en `BuddyPanel`   | 🟡   |
| 8.12 | `contract_expiry`    | Cron semanal                         | Contratos vencen en 30 días → tarea `ContractRenewal`           | 🟡   |
| 8.13 | `agent_health`       | Métricas M7                          | `business_goal_completion_rate < 80%` → `Issue` en `BuddyPanel` | 🟢   |
| 8.14 | `provider_health`    | Latencia/errores de `Phi4EsProvider` | Latencia p95 > 5s → sugerencia de cambio de modo (ONNX ↔ vLLM)  | 🟡   |
| 8.15 | `trajectory_clutter` | Periódico                            | Hilos abandonados → sugerencia de archivo                       | 🟢   |

**Aceptación M8:**

- [ ] Buddy desactivado: app idéntica a M7, 0 overhead.
- [ ] Buddy activado: `BuddyPanel` muestra ≥ 3 workflows; al menos un observer emite evento clasificado en 24h de uso simulado.
- [ ] `invoice_monitor` crea tarea `InvoiceReview` al detectar vencimiento en 7 días.
- [ ] `conversation_ledger` escribe en formato BLAKE2s NDJSON compatible con `AuditLog`.

---

## Estructura objetivo de `src/agent/`

```
src/agent/
├── types.ts                        # Message, ToolCall, AgentEvent, BusinessRecord…
├── runtime/
│   ├── Runtime.ts                  # parametrizado por mode + provider
│   ├── LiveCore.ts                 # ★ proceso vivo: percepción + razón + gobierno (§0.3)
│   ├── GovernanceLoop.ts           # ★ autoaprendizaje que ajusta comportamiento (§0.6)
│   ├── AutonomyBudget.ts           # límites de autonomía + kill-switch (§0.3.2)
│   ├── EventBus.ts                 # seq, snapshot, reconnect
│   ├── HistoryCompressor.ts        # 4 fases
│   └── Tokenizer.ts                # tiktoken wasm
├── service.ts                      # ★ entry headless del LiveCore (§0.5.1 / gap-A)
├── modes/                          # no_tools | explore | agent | task_planner | task_agent
├── providers/
│   ├── Provider.ts                 # interface + caps { spanish, vision, audio }
│   ├── Phi4EsProvider.ts           # ★ preferente — ONNX + vLLM, español nativo
│   ├── OpenAIProvider.ts
│   ├── AnthropicProvider.ts
│   ├── OllamaProvider.ts
│   ├── VllmProvider.ts
│   ├── LmStudioProvider.ts
│   ├── JarWinXProvider.ts
│   └── ProviderRegistry.ts
├── tools/
│   ├── Tool.ts                     # { id, trust, requires_confirmation, modes, run }
│   ├── ToolRegistry.ts             # unifica L1+L2+L3
│   ├── aki/                        # ★ NÚCLEO L1
│   │   ├── AkiToolRegistry.ts
│   │   └── wrappers/
│   │       ├── fs.ts
│   │       ├── notifications.ts
│   │       └── clipboard.ts
│   ├── business/                   # L1/L2/L3 empresariales (M3.4)
│   │   ├── business.ts             # query/write
│   │   ├── email.ts                # draft/send
│   │   ├── calendar.ts
│   │   ├── crm.ts
│   │   ├── document.ts             # extract
│   │   ├── report.ts
│   │   ├── audio.ts                # transcribe/summarize
│   │   └── api.ts                  # post_external
│   └── builtin/                    # L2 genéricas
│       ├── ast.ts
│       ├── vec.ts
│       ├── subagent.ts
│       ├── task.ts
│       ├── git.ts
│       └── knowledge.ts
├── stores/
│   ├── Store.ts                    # Store<T> con MemoryBackend/FsBackend
│   ├── TrajectoryStore.ts
│   ├── BusinessStore.ts            # invoices, contracts, clients, reports, drafts
│   ├── TaskStore.ts                # con tipos empresariales
│   ├── KnowledgeStore.ts
│   ├── CheckpointStore.ts
│   └── AuditLog.ts                 # BLAKE2s hash-chain
├── mcp/
│   ├── McpRegistry.ts
│   ├── McpGenerator.ts             # ★ generador dinámico L3
│   ├── transports/
│   │   ├── stdio.ts
│   │   ├── sse.ts
│   │   ├── ws.ts
│   │   └── http.ts
│   └── business/                   # configs MCPs empresariales
│       ├── mcp-email.yaml
│       ├── mcp-calendar.yaml
│       └── mcp-web-search.yaml
├── context/
│   ├── AstIndex.ts
│   ├── VecDB.ts                    # sqlite-vec WASM
│   ├── EmbeddingProvider.ts
│   └── HistoryCompressor.ts
├── bridge/
│   ├── DynamicAkiBridge.ts
│   └── WorkerSandbox.ts
├── buddy/                          # M8 — feature-flag OFF
│   ├── Actor.ts
│   ├── Scheduler.ts
│   ├── EventBus.ts
│   ├── ConversationLedger.ts       # reutiliza AuditLog BLAKE2s
│   ├── Drafts.ts
│   └── workflows/
│       ├── invoice_monitor.ts
│       ├── monthly_close.ts
│       ├── email_backlog.ts
│       ├── security_whisperer.ts
│       └── memory_gardener.ts
└── prompts/                        # system prompts en español
    ├── phi4-es-system.md
    ├── no_tools-es.md
    ├── explore-es.md
    ├── agent-es.md
    ├── task_planner-es.md
    └── task_agent-es.md
```

---

## Secuencia de implementación recomendada

```
REQUISITO-0              Entrenar phi4-mini-es (phi4/training/ — proyecto EXTERNO)
M0  ✅                   Estabilización completada
M0.5 ✅                  Prototipo funcional: ReAct + LLM + MCP dinámico + presencia + avatar
M1  + R0-gate            AKI núcleo + Phi4EsProvider (parser <|tool_call|>)
M2  + BusinessStore      Multi-proveedor + EventBus + DashboardView vacío
M3  + tools empresa      Modos + confirmación L2/L3 + tools empresariales
M4  + DocumentIntelligence  AST + VecDB + extracción documental texto
M5  + KanbanEmpresarial  Subagentes roles + Knowledge RAG empresa + Kanban
M6  + MCPsEmpresa        MCPs email/calendar/CRM + transcripción audio
M7  + Métricas negocio   Observabilidad + métricas empresa + i18n ES + dist
M8  + BuddyEmpresa       Workflows + observers empresa (opt-in)
```

> **Estado a 29-may-2026**: M0 y M0.5 completados; M1 es el siguiente hito
> activo. REQUISITO-0 permanece como gate externo del modelo `phi4-mini-es`,
> pero M1 puede arrancarse contra `JarWinXLlmClient` (genérico) sin esperarlo.

---

## Referencias

| Fuente                                             | Secciones relevantes                                             |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| `phi4/REQUISITO-0.md`                              | Gate de entrenamiento, criterios R0.1–R0.7                       |
| `phi4/training/`                                   | Scripts, configs Olive, dataset, evaluación                      |
| `phi4/ROADMAP.md` v2.0                             | Extensiones empresariales E1–E8                                  |
| `archive/ROADMAP.md` (histórico)                   | Arquitectura base M0–M8, mapeo REFACT → intelligence             |
| `intelligence/AGENTS.md`                           | AKI Bridge, McpRegistry, modelo confianza L1/L2/L3               |
| `intelligence/apps/wxapps/intelligence/src/agent/` | `ReActLoop`, `LlmClient`, `McpRegistry`, `ToolRegistry`, `Store` |
| HuggingFace — Phi-4-mini-instruct                  | Formato `<\|tool\|>`, 128K contexto, 24 idiomas                  |
| GitHub — microsoft/olive                           | CLI fine-tuning + export ONNX                                    |
| GitHub — microsoft/olive-recipes                   | Receta oficial `microsoft-Phi-4-mini-instruct`                   |
| Model Context Protocol spec                        | https://spec.modelcontextprotocol.io                             |
| Yao et al. 2023 — ReAct (arXiv:2210.03629)         | Thought → Action → Observation                                   |
