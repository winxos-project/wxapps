# ADR-0057: Servicio JarWinX unificado — cerebro headless `jarwinx-core` (`jarwinxd`) + caras cliente `jarwinx-shell` (terminal/voz) y `jarwinx-intelligence` (UI/negocio/gobernanza)

- Estado: aceptado
- Tier afectado: 3 (Servicios IA — JarWinX); transversal a Tier 0–4 por el RAG del sistema y la autonomía de build
- Autores: @core-team, @arquitectura-winxos
- Fecha: 2026-06-28 (reescribe la v1 de 2026-06-05)
- Supersede / Consolida: **consolida y anula [ADR-0092]** (memoria/RAG/aprendizaje autónomo — su contenido se integra aquí; el fichero 0092 queda como lápida). Enmienda la v1 de este mismo ADR.
- Gate §8.3: **Parcial** — la decisión de arquitectura/IPC NO toca áreas congeladas. La **autonomía de build** que toque ABI/NT syscalls, catálogo AKI v1.2, claves, kernel, loader PE u OpenAPI se BLOQUEA y exige aprobación humana explícita (heredado de la antigua F4 de 0092; aprobación *blanket* §8.3 de 2026-06-27 limitada a Tier 3 + addons `.wxpkg`, sandbox, auditoría y rollback A/B).
- Documentos relacionados: [ADR-0003](ADR-0003-privacidad-deny-all.md) (privacidad/deny-all), [ADR-0005](ADR-0005-aki-broker.md)/[ADR-0050](ADR-0050-sbom-slsa-attestation.md) (AKI broker + auditoría/SBOM), [ADR-0008](ADR-0008-abi-freeze-v1.md) (ABI Freeze v1.0), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)/[ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (AKI MCP broker + `winx-akid` userspace), [ADR-0037](ADR-0037-jarwinx-server-remote-browser-access.md) (JarWinX Server), [ADR-0042](ADR-0042-alia-llm-provider-v2.md) (AIML pre-LLM), [ADR-0045](ADR-0045-builds-reproducibles.md) (builds reproducibles), [ADR-0089](ADR-0089-aki-mcp-federation.md) (AKI MCP Federation), [ADR-0015](ADR-0015-npu-gpu-inference-backends.md) (backends de inferencia)

---

## 1. Contexto y problema

La v1 de este ADR (2026-06-05) declaró a `jarwinx-shell` "backend orquestador" y a
`intelligence.wxapp` "cliente de interfaz", pero le asignó **a la vez** a intelligence
el `ReActLoop`, el RAG y un "modo autónomo" que habla directo al LLM. En paralelo,
[ADR-0092] (2026-06-27) metió **memoria, RAG del sistema (incl. WINXOS SDK), aprendizaje
bidireccional y autonomía de build dentro de `jarwinx-shell`**, convirtiéndolo en el
"cerebro" del sistema.

Resultado: **dos agentes completos solapados** ejecutándose en procesos distintos. Una
auditoría del repo (2026-06-28) confirmó duplicación capa por capa:

| Capacidad | En `jarwinx-shell` | En `intelligence.wxapp` |
| --- | --- | --- |
| Bucle de agente / ReAct | `conversation.ts` + `orchestrator.ts` | `runtime/ReActLoop.ts` + `LiveCore.ts` |
| Ejecución de tools AKI | `tool_executor.ts` + `aki_client.ts` | `tools/aki/AkiToolRegistry.ts` + `bridge/` |
| LLM a Ollama (`:11434`) | `ollama_client.ts` | `providers/JarWinXLlmClient.ts` (directo) |
| Memoria conversacional | `memory.ts` (`ConversationMemory`) | `stores/ConversationStore.ts` |
| AIML pre-LLM | `aiml_layer.ts` | `agent/aiml/*` |
| Aprendizaje autónomo | `idle_learner.ts` | `runtime/GovernanceLoop.ts` |
| Auto-build de herramientas | `orchestrator.ts` | `mcp/` (McpGenerator/Registry) |
| RAG / conocimiento | `knowledge.ts` + `indexer.ts` + `embedder.ts` | `context/VecDB` + `AstIndex` |

La causa raíz es **arquitectónica, no de implementación**: ADR-0057 v1 y ADR-0092 daban
dos respuestas distintas a "quién es dueño de la memoria, el RAG, el AIML, las tools, el
auto-build y el LLM". Mantener dos cerebros vivos implica además estados de memoria y
aprendizaje **divergentes** (riesgo de incoherencia de datos), doble consumo de RAM/CPU
y doble superficie de auditoría.

## 2. Decisión

Adoptamos la **opción C**: **un único servicio JarWinX** con un **cerebro headless** y
**caras cliente** finas. Esto consolida ADR-0057 v1 + ADR-0092 en **esta** fuente de
verdad.

### 2.1 Topología — un cerebro, varias caras

```
                 ┌───────────────────────────────────────────────┐
                 │  jarwinx-core  (jarwinxd)  — CEREBRO headless   │
                 │  Tier 3 · PID largo · sin GUI · ÚNICO estado    │
                 │  LLM · memoria · RAG · AIML · tools · sesiones  │
                 │  aprendizaje (idle) · auto-build (§8.3)         │
                 └───────────────────────────────────────────────┘
                    ▲  IPC JSON-RPC 2.0  /run/winx/jarwinx.sock
        ┌───────────┼───────────────────────────────┐
        │           │                               │
 ┌──────┴──────┐  ┌─┴────────────────┐   (remoto) ┌─┴───────────────┐
 │ jarwinx-    │  │ jarwinx-          │            │ JarWinX Server  │
 │ shell       │  │ intelligence      │            │ (ADR-0037)      │
 │ CARA voz/   │  │ CARA UI/negocio/  │            │ Web Shell →     │
 │ terminal    │  │ gobernanza        │            │ WSS → core      │
 └─────────────┘  └───────────────────┘            └─────────────────┘
   STT/TTS/         React UI + BusinessStore
   wake-word        + presencia/avatar + gates humanos
```

Las caras **no** contienen motor de agente: traducen entrada/salida y presentan estado.
Todo el razonamiento, la memoria, el RAG, el AIML, la selección/ejecución de tools, el
aprendizaje y el auto-build viven **solo** en `jarwinx-core`.

### 2.2 `jarwinx-core` (`jarwinxd`) — el cerebro headless

- Servicio Tier 3 de **PID largo**, sin GUI, arrancado con el sistema (unidad systemd).
  Es el **único** poseedor del estado de agente.
- Absorbe lo que hoy es el núcleo de `jarwinx-shell` (conversation, tool_executor,
  ollama_client, memory, aiml_layer, idle_learner, knowledge/indexer/embedder,
  orchestrator) **y** las piezas de motor de `intelligence` que valga la pena conservar
  (LiveCore como bucle perceptivo/razonador/gobierno, SubagentRunner).
- Expone la superficie IPC en `/run/winx/jarwinx.sock` (JSON-RPC 2.0) — ver §2.6.
- Publica eventos de presencia/estado para las caras (`AgentPresenceEvent` en el canal
  `org.winx.intelligence:state.changed`, contrato `PRESENCE_CHANNEL` de `@winxos/web-bridge`).
  Este canal es un **topic estable** (no se renombra con el app_id de las caras).

### 2.3 `jarwinx-shell` — cara de terminal / voz

- Deja de ser "el backend". Pasa a ser la **cara conversacional terminal+voz**: gestiona
  STT (whisper) → wake-word "JarWinX" → TTS (piper) y la UX de agente en terminal (la
  herencia del fork de opencode), **delegando todo el razonamiento en `jarwinx-core`**
  vía IPC (`session.create`, `llm.stream`, `stt.transcribe`, `tts.speak`).
- No mantiene memoria ni RAG ni tools propios: los consume del core.

### 2.4 `jarwinx-intelligence` — cara de UI / negocio / gobernanza

- **Rename** de `intelligence.wxapp` → `jarwinx-intelligence` (dir/paquete
  `jarwinx-intelligence`, app_id `org.winx.jarwinx.intelligence`, nombre expuesto
  "Intelligence" por la regla §9.42 de NOTAS-INGENIERIA.md — el prefijo de producto no se muestra).
- Conserva su **valor diferencial**: UI React (chat, ToolPanel, GovernanceView, Kanban,
  Dashboard), `BusinessStore` (CRM/facturas/contratos/KPIs), presencia/avatar y la
  **UI de gobernanza con gate humano** (aprobar/revertir reglas y acciones autónomas).
- Se conecta al core por `ipc.connect` (AKI, allowlist socket `jarwinx`) en modo nativo
  y por `WSS /api/events` + `WSS /api/aki` en modo web (JarWinX Server, ADR-0037).
- **Modo offline/mock**: si el core no está activo, sigue siendo navegable con datos mock
  (sin motor real). El "modo autónomo" con LLM directo a Ollama (`JarWinXLlmClient`)
  queda **degradado a fallback de desarrollo/offline**, NO a motor de producción paralelo.

### 2.5 Tabla de propiedad canónica (fin de la ambigüedad)

| Capacidad | Dueño único | Caras (solo consumen) |
| --- | --- | --- |
| LLM (Ollama/models-daemon) | **jarwinx-core** | shell, intelligence |
| Memoria conversacional + perfil | **jarwinx-core** | shell, intelligence |
| RAG del sistema (incl. WINXOS SDK) | **jarwinx-core** | shell, intelligence |
| AIML determinista (pre-LLM) | **jarwinx-core** (consume `jarwinx-aiml`) | — |
| Registro/ejecución de tools AKI | **jarwinx-core** | shell, intelligence |
| Tools dinámicas Tier 3 (`tools.list/call`) | **jarwinx-core** | shell, intelligence |
| Bucle de agente (ReAct/LiveCore) + subagentes | **jarwinx-core** | — |
| Aprendizaje (targeting + idle) | **jarwinx-core** | intelligence (revisa/aprueba) |
| Auto-build (§8.3) | **jarwinx-core** | intelligence (gate humano UI) |
| STT/TTS/wake-word | **jarwinx-shell** | — |
| UI conversacional / negocio / Kanban / dashboard | **jarwinx-intelligence** | — |
| Presencia/avatar/tray, notificaciones proactivas | **jarwinx-intelligence** (+avatar app) | — |
| Servir caras a navegador (LAN) | **JarWinX Server** (ADR-0037) | — |

`jarwinx-aiml` sigue siendo una **librería** de corpus determinista consumida por el
core (no un proceso). `jarwinx-flow`, `jarwinx-server`, `jarwinx-meet` y `jarwinx-mesh`
quedan fuera de este ADR (valor distinto; pueden consumir el core vía IPC).

### 2.6 Contrato IPC del core (JSON-RPC 2.0 sobre `/run/winx/jarwinx.sock`)

Superficie mínima (versionada; ampliable de forma aditiva):

- Sesión/LLM: `session.create`, `session.close`, `llm.stream` (+ `llm.delta` por el
  socket del core para streaming incremental).
- Voz: `stt.transcribe`, `tts.speak`.
- Memoria: `memory.append/recall/recent/remember/profile/forget`.
- AIML: `aiml.match/learn/drafts/targeting`.
- Tools dinámicas Tier 3 (forma MCP): `tools.list`, `tools.call`.
- Auto-build (§8.3): `component.*`, `build.*`.

El **catálogo AKI v1.2 está congelado (§8.3)**: estas tools/métodos de Tier 3 **NO** se
añaden a `syscalls.def`/OpenAPI; se **descubren** por esta superficie IPC (heredado de
ADR-0092 §2.3). Cualquier alta efectiva en el catálogo congelado sigue siendo §8.3.

### 2.7 Memoria conversacional local + RAG del sistema (de ADR-0092 §2.4–2.5)

- **Memoria local** persistente (JSONL append-only en el estado del usuario; nada sale
  del equipo, ADR-0003). Opt-out por configuración; borrable. Recuerdo (RAG) léxico por
  defecto (offline) y **semántico** opcional por embeddings **locales** (endpoint Ollama).
  Perfil por persona (texto o voz). Accesible por las herramientas del sistema vía IPC.
- **RAG del sistema** incorpora el **WINXOS SDK** (`apps/SDK`, scope canónico
  **`@winxos/*`**: tipos, componentes, AKI, sidecar, web-bridge, iconografía…), su `docs/`,
  `examples/` y la documentación canónica del repo. Durante la migración `@winxos/*` →
  `@winxos/*`, el RAG indexa los `@winxos/*` legados pero los **mapea a su equivalente
  `@winxos/*`** y prioriza el scope canónico. Índice **local**, incremental.

### 2.8 Aprendizaje bidireccional + expansión en reposo (de ADR-0092 §2.6–2.7)

- **Desde el usuario** (*targeting*): frases no resueltas por AIML se registran localmente
  (forma normalizada + frecuencia) como candidatas a categoría; aprendizaje **en caliente**
  (`aiml.learn`) persistido en `user-categories.aiml` (carga al final → prevalece).
- **Desde el sistema** (*ingesta*): SDK/docs/código se indexan en el RAG; cambios
  incrementales.
- **Idle-time learning**: trabajador de fondo que re-indexa fuentes y procesa targeting en
  inactividad, con **límites de recursos**, cede ante actividad, opt-in, nunca bloquea el
  arranque (Tier 3).

### 2.9 Autonomía y guardrails — NO negociables (de ADR-0092 §2.8)

- **Privacidad (ADR-0003)**: todo local; cero telemetría; ninguna fuente externa sin
  acción explícita del usuario. Memoria y RAG no salen del equipo.
- **Permisos + auditoría (AKI, ADR-0005/0050)**: toda acción del sistema pasa por el AKI
  (permisos por modo + auditoría hash-chain).
- **Gate §8.3**: cualquier acción autónoma que toque ABI/NT syscalls, catálogo AKI v1.2,
  claves, kernel, loader PE u OpenAPI **se detiene y pide aprobación humana**. La
  autonomía NO salta gates.
- **Builds reproducibles (ADR-0045)**: la recompilación autónoma usa el pipeline
  reproducible (mkosi + firma); artefactos verificables.
- **Reversibilidad**: cambios atómicos y reversibles (A/B btrfs, checkpoints).
- **Aislamiento y límites**: el trabajo autónomo corre con recursos acotados y, al
  ejecutar/compilar, en sandbox; cede ante el usuario.
- **Trazabilidad del conocimiento**: categorías y entradas de RAG aprendidas se marcan con
  su origen (usuario / SDK / inferencia); auditables y borrables.
- **Techo de autonomía**: el bucle vivo del core opera por defecto en **C0–C1**;
  `requestElevation(level, ttl)` exige confirmación humana para C2/C3 temporal. La UI de
  gobernanza de `jarwinx-intelligence` es el punto de aprobación/reversión humana.

### 2.10 Identidad y voz neutra (de ADR-0092 §2.1)

JarWinX tiene **voz neutra, sin género**, identidad propia de WinXOS (no ALEXIA ni
ChatGPT) y **100% local**. El corpus conversacional reutilizado se reescribe a esta voz
de forma centralizada; **no interroga** al usuario por iniciativa propia (recuerda datos
solo si se ofrecen).

### 2.11 La capa AIML es determinista y SIEMPRE delega (de ADR-0092 §2.2)

El AIML (ADR-0042) es la capa previa al LLM en el core. **Nunca** un *catch-all*
universal: si un patrón no casa con confianza, devuelve `matched=false` y el turno pasa
al LLM. Soporta `<that>`/`<topic>` e intercambios `<gender>`/`<person2>`/`<input>`;
patrones y entrada se normalizan con la **misma** función (acentos fuera, `ñ→N`).

## 3. Plan de migración (resumen; el detalle de código va en sesión aparte)

1. **Crear `jarwinx-core` (`jarwinxd`)** absorbiendo el núcleo de `jarwinx-shell`
   (conversation, tool_executor, ollama, memory, aiml_layer, idle_learner,
   knowledge/indexer/embedder, orchestrator) + LiveCore/SubagentRunner de intelligence.
2. **Reforzar el core** como único dueño del estado y de la superficie IPC §2.6.
3. **Degradar `jarwinx-shell`** a cara terminal/voz: conserva STT/TTS/wake-word; el resto
   pasa a llamadas IPC al core.
4. **Degradar `intelligence` → `jarwinx-intelligence`**: retirar su motor duplicado
   (ReAct directo, memoria, AIML, RAG/VecDB, McpGenerator); conservar UI + BusinessStore +
   presencia/avatar + gobernanza; enrutar LLM/memoria/AIML/RAG/tools por la IPC del core.
   `JarWinXLlmClient`-directo queda como fallback offline/mock.
5. **Rename** (hecho 2026-06-28): directorio `apps/intelligence` → `apps/jarwinx-intelligence`;
   paquete/app_id/manifest/título; nombre expuesto "Intelligence". Canal de presencia
   `org.winx.intelligence:*` preservado (contrato del orbe/avatar).
6. Verificar paridad funcional con la suite de tests existente (intelligence 442/442;
   jarwinx-shell IPC) reapuntada contra el core.

## 4. Alternativas consideradas

- **A — Dos agentes separados (status quo)**: máxima independencia, pero duplica motor,
  memoria/aprendizaje divergentes, doble RAM/CPU y doble auditoría. Descartada: es el
  problema que este ADR resuelve.
- **B — Procesos separados con SDK compartido**: extraer memoria/AIML/RAG/tools a paquetes
  `@winxos/*` importados por ambos. Elimina duplicación de **código** pero deja **dos
  estados vivos** (riesgo de incoherencia). Menos disruptiva; descartada como objetivo,
  válida como paso intermedio.
- **C — Servicio unificado (core + caras)** — **elegida**: una sola fuente de estado,
  caras finas, contrato IPC claro; alinea ADR-0057 y la antigua 0092 en un solo modelo.
- **D — Memoria/aprendizaje en la nube**: viola ADR-0003. Descartada.

## 5. Consecuencias

### Positivas
- **Un solo cerebro** ⇒ un solo estado de memoria/aprendizaje, sin divergencia; una sola
  superficie de auditoría; menor consumo.
- Fin de la ambigüedad de propiedad (tabla §2.5) ⇒ se elimina el código duplicado.
- Las caras evolucionan independientes (voz/terminal vs UI/negocio) sin reescribir el motor.
- Se preserva el valor único de cada pieza (voz en shell; UX/negocio/gobernanza en
  intelligence; presencia/avatar).

### Negativas / riesgos
- **Esfuerzo de migración** (extraer el core, recablear dos caras, rename). Mitigado con
  fases (§3) y la suite de tests existente.
- **Punto único**: si el core cae, ambas caras pierden motor. Mitigado: las caras degradan
  a offline/mock; el core es servicio supervisado con reinicio.
- **Acoplamiento por IPC**: el contrato §2.6 debe versionarse con cuidado (aditivo).
- Riesgos heredados de autonomía/memoria (privacidad, deriva, coste idle, auto-build):
  mitigados por §2.9 (local, opt-out, trazabilidad, §8.3, reproducibilidad, A/B, sandbox).

## 6. Verificación

- Paridad funcional: la suite de `intelligence` (442/442) y los tests IPC de `jarwinx-shell`
  se reapuntan contra `jarwinx-core` y deben pasar.
- Privacidad: memoria/RAG/idle **no abren red externa** (deny-all ADR-0003); todo en estado
  local del usuario.
- Autonomía: acciones autónomas verificadas contra el registro de auditoría del AKI y el
  cumplimiento de §8.3 (sin cambios en áreas congeladas sin aprobación).
- Idle: cede ante actividad y respeta límites de recursos.
- No-duplicación: tras la migración, una sola implementación de LLM/memoria/AIML/RAG/tools
  (grep de ausencia de los módulos retirados en `jarwinx-intelligence`).

## 7. Referencias

- Documentos: [README](../../README.md), [docs/10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md), [apps/SDK/README.md](../../apps/SDK/README.md), [apps/jarwinx-shell/README.md](../../apps/jarwinx-shell/README.md), [apps/jarwinx-intelligence/ROADMAP-INTELLIGENCE.md](../../apps/jarwinx-intelligence/ROADMAP-INTELLIGENCE.md)
- Código de partida: `apps/jarwinx-shell/src/{conversation,tool_executor,ollama_client,memory,aiml_layer,idle_learner,knowledge,indexer,embedder,orchestrator,ipc_server}.ts`; `apps/jarwinx-intelligence/apps/wxapps/intelligence/src/agent/**`; `apps/jarwinx-aiml/`
- ADRs: ADR-0003, ADR-0005, ADR-0008, ADR-0010/0071, ADR-0015, ADR-0037, ADR-0042, ADR-0045, ADR-0050, ADR-0089. **Anula y consolida [ADR-0092] (lápida).**

[ADR-0092]: ADR-0092-jarwinx-memoria-rag-aprendizaje-autonomo.md
