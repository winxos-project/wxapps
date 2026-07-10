# PROGRESS — Estado de hitos y fases de `intelligence`

> Vista rápida del avance del proyecto. **Fuente de verdad del plan**:
> [`ROADMAP-INTELLIGENCE.md`](ROADMAP-INTELLIGENCE.md) v3.2. **Fuente de verdad
> del estado real del código**: la sección
> [Estado actual del código — snapshot](ROADMAP-INTELLIGENCE.md#estado-actual-del-código--snapshot-29-may-2026) §A–§D.
> 
> Si este fichero y el código divergen, **el código manda**. Actualiza esta
> tabla al cerrar o abrir trabajo.
> 
> Última actualización: **14-jun-2026** — M1–M8 completados (gaps M2–M4 cerrados + capa AIML local)

---

## Leyenda

| Símbolo | Significado               |
| ------- | ------------------------- |
| ✅       | Completado y probado      |
| 🟡      | En curso / parcial        |
| 🔴      | Pendiente (no iniciado)   |
| 🔵      | Opcional (feature-flag)   |
| ⛔       | Bloqueado por dependencia |

---

## Resumen de hitos

| Hito            | Título                                              | Estado | Nota                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | --------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **REQUISITO-0** | Gate de entrenamiento `phi4-mini-es`                | ⛔ 🔴   | Proyecto **externo** (`phi4/`), no en este repo. No bloquea M1 si se usa `JarWinXLlmClient`.                                                                                                                                                                                                                                                                                                                                     |
| **M0**          | Estabilización                                      | ✅      | Completado 27-may-2026.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **M0.5**        | Prototipo funcional (Fases 1–4)                     | ✅      | Completado 29-may-2026. ReAct + LLM + MCP dinámico + presencia + avatar.                                                                                                                                                                                                                                                                                                                                                         |
| **M1**          | Núcleo AKI + Provider Phi-4-mini-es                 | ✅      | Completado. Núcleo AKI + Phi4EsProvider + AuditLog + capa AIML local (capa 1). Modelo se sirve por endpoint local (ver PHI4-SETUP.md). |
| **M2**          | Multi-proveedor + EventBus + Stores empresariales   | ✅      | Completado. ProviderRegistry, TrajectoryStore, BusinessStore, LiveCoreLoop, EventBus y **DashboardView + useDashboard** (14-jun).                                                                                                                                                                                                                                                                                                                      |
| **M3**          | Modos de agente + Tools empresariales L1/L2/L3      | ✅      | Completado. Runtime gobernado + AuditLog + pathValidator + tools L1/L2/L3 + **agent/modes/ + prompts {mode}-es.md** (14-jun).                                                                                                                                                                                                                                                                                           |
| **M4**          | Contexto inteligente + Document Intelligence        | ✅      | Completado. HistoryCompressor + VecDB + document.extract + **Tokenizer + EmbeddingProvider + AstIndex + tools vec/ast** (14-jun).                                                                                                                                                                                                                                                                                                                                              |
| **M5**          | Subagentes + Knowledge + Kanban empresarial         | ✅      | Completado. SubagentRunner + TaskStore Kanban + CheckpointStore + GovernanceLoop (M5 PRODUCTO, 12-jun).                                                                                                                                                                                                                                                                                                                                                              |
| **M6**          | MCPs empresariales + Voz + VCS                      | ✅      | **PRODUCTO 14-jun**: transportes stdio/sse/http/ws + McpClient + McpConfigLoader; audio.transcribe/summarize (Whisper DI); git.status/diff/commit_message_generate; FollowupSuggester. 35 tests.                                                                                                                                                                                                                                 |
| **M7**          | Observabilidad + Métricas de negocio + Distribución | ✅      | **PRODUCTO 14-jun**: Telemetry withSpan; MetricsRegistry (7.10–7.16); i18n ES/EN/FR (ES default R0); CSP hardening; SBOM SPDX 2.3 + manifiesto .wxpkg reproducible. 26 tests.                                                                                                                                                                                                                                                    |
| **M8**          | Buddy mode empresarial (opt-in)                     | ✅ 🔵   | **PRODUCTO 14-jun**: Scheduler determinista + BuddyEventBus + ConversationLedger (AuditLog BLAKE2s) + Drafts + classify; 5 workflows + 5 observers; orquestador feature-flag OFF (0 overhead). BuddyPanel. 23 tests.                                                                                                                                                                                                             |

---

## Detalle de lo completado (✅)

### M0 — Estabilización

- `Store<T>` con `MemoryBackend`/`FsBackend`.
- Tipos base en `agent/types.ts`; `tsc --noEmit --strict` limpio.
- Reorganización `src/agent/` en submódulos.
- Migración nomenclatura `WinX OS JR` / `@winx/*`.
- `wxapp.toml` auditado contra schema + catálogo AKI v1.0.
- **M0.9**: contrato de presencia/voz (`AgentPresenceEvent`, `VoicePrompt`,
  `CLevel`, `PRESENCE_CHANNEL`) y tipos del Núcleo Vivo (`LiveCoreState`,
  `AutonomyBudget`, `ControlElevation`, `LiveCoreStatus`).

### M0.5 — Prototipo funcional (Fases 1–4)

| Capacidad                                                         | Artefacto                                                                         | Probado en                             |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------- |
| Ciclo ReAct (streaming, parser, gate de tools dinámicas)          | `agent/runtime/ReActLoop.ts`                                                      | `react-loop.test.ts`                   |
| Clientes LLM (interfaz + mock + HTTP OpenAI-compatible + factory) | `agent/providers/{LlmClient,MockLlmClient,JarWinXLlmClient,LlmClientFactory}.ts`  | `react-loop.test.ts`, `aki.test.ts`    |
| MCP dinámico L3 (gen + ciclo de vida + sandbox + evaluador)       | `agent/mcp/{McpGenerator,McpRegistry,WorkerSandbox}.ts`, `tools/ToolEvaluator.ts` | `mcp-phase2.test.ts`, `phase4.test.ts` |
| Bridge AKI con tools dinámicas                                    | `agent/bridge/DynamicAkiBridge.ts`                                                | `aki.test.ts`                          |
| Stores de aprendizaje (conversación, feedback, knowledge TF-IDF)  | `agent/stores/{Store,ConversationStore,FeedbackStore,KnowledgeStore}.ts`          | `phase4.test.ts`                       |
| Productor de presencia → InterWinX                                | `agent/runtime/PresencePublisher.ts`                                              | `presence.test.ts`                     |
| Avatar consumidor + TTS de `VoicePrompt`                          | `apps/jarwinx/avatar/src/**`                                                      | `avatar.test.ts`                       |
| UI base + `useAgent`                                              | `components/**`, `hooks/useAgent.ts`                                              | —                                      |

**Tests**: 106 pass / 0 fail (6 ficheros en Intelligence + 1 en avatar).

### M1 — Núcleo de herramientas + runtime gobernado (orden de ataque §D)

| Capacidad                                                                              | Artefacto                            | Probado en         |
| -------------------------------------------------------------------------------------- | ------------------------------------ | ------------------ |
| Contrato unificado de herramienta (trust L1/L2/L3, control C0–C3, modos, confirmación) | `agent/tools/Tool.ts`                | `m1-tools.test.ts` |
| Registro unificado + `forMode(mode)` + `byTrust`/`clearTrust`                          | `agent/tools/ToolRegistry.ts`        | `m1-tools.test.ts` |
| Adaptador AKI → `ToolDefinition` (mapeo de seguridad C0–C3)                            | `agent/tools/aki/AkiToolRegistry.ts` | `m1-tools.test.ts` |
| Bus de eventos con `seq` monótono + `snapshot` + buffer circular                       | `agent/runtime/EventBus.ts`          | `m1-tools.test.ts` |
| Gobernador de ejecución (modo, gate de confirmación, kill-switch, observabilidad)      | `agent/runtime/Runtime.ts`           | `m1-tools.test.ts` |
| Entry headless del LiveCore (arranque en `idle`, presencia, kill-switch)               | `agent/service.ts`                   | `service.test.ts`  |

**Tests**: 141 pass / 0 fail (8 ficheros en Intelligence + 1 en avatar).

---

## Próximo trabajo (orden sin ambigüedad)

La **orden de ataque §D (6 ficheros base)** está **completada** ✅. Siguientes
pasos para cerrar M1 → M2 → M3:

1. ✅ `agent/tools/Tool.ts` — tipo `{ id, trust, cLevel, requiresConfirmation, modes, run }`.
2. ✅ `agent/tools/ToolRegistry.ts` — unifica L1/L2/L3 + `forMode(mode)`.
3. ✅ `agent/tools/aki/AkiToolRegistry.ts` — poblado vía `aki.listTools()` (M1.1).
4. ✅ `agent/runtime/EventBus.ts` — `AgentEventBus` con `seq` + `snapshot` (M2.8).
5. ✅ `agent/runtime/Runtime.ts` — gobernador por modo + confirmación + kill-switch (M3.2).
6. ✅ `agent/service.ts` — entry headless mínimo del LiveCore en `idle` (M2.21).

**Pendiente inmediato:**

- 🔴 Integrar `ReActLoop` con `Runtime`/`ToolRegistry` (delegación de tools).
- 🔴 `AuditLog` de acciones (flag `initiated_by`) y elevación temporal C2/C3.
- 🔴 Especialización Phi-4 sobre `JarWinXLlmClient` (tras REQUISITO-0).

---

## Métricas de salud

| Métrica                             | Valor                                                            | Fecha       |
| ----------------------------------- | ---------------------------------------------------------------- | ----------- |
| Tests (Intelligence + avatar)       | 141 pass / 0 fail                                                | 29-may-2026 |
| Errores TypeScript (`tsc --noEmit`) | 0 (salvo `@types/node`/`vite/client` por `node_modules` ausente) | 29-may-2026 |
| Hitos completados                   | M0, M0.5 (2 de 9); M1 base §D ✅                                  | 29-may-2026 |

---

## M6–M8 PRODUCTO — detalle (14-jun-2026)

> Implementados con **inyección de dependencias + mocks** (mismo patrón que
> M1–M5): los externos reales (procesos Whisper, git, MCP por red, cron) se
> inyectan; la lógica es 100% testeable sin binarios ni red. `bun test` en verde,
> `tsc --noEmit` limpio en todos los ficheros nuevos.

### M6 — MCPs empresariales + Voz + VCS (35 tests)

| Área        | Ficheros nuevos                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| Transportes | `agent/mcp/transports/{Transport,http,stdio,sse,ws,index}.ts` — JSON-RPC 2.0, guard localhost ADR-0003        |
| Cliente MCP | `agent/mcp/McpClient.ts` — initialize/tools/prompts/resources, tools→ToolDefinition L2                        |
| Config MCP  | `agent/mcp/McpConfigLoader.ts` — validador + parser YAML mínimo; `mcp/business/*.yaml`                        |
| Voz         | `agent/tools/business/audio.ts` — transcribe/summarize, WhisperCliProvider DI; `components/AudioUploader.tsx` |
| VCS         | `agent/tools/builtin/git.ts` — status/diff/commit_message_generate (LLM + heurístico), GitRunner DI           |
| Followup    | `agent/runtime/FollowupSuggester.ts` — 2-3 prompts ES (LLM + heurístico)                                      |

### M7 — Observabilidad + Métricas + Distribución (26 tests)

| Área           | Ficheros nuevos                                                                             |
| -------------- | ------------------------------------------------------------------------------------------- |
| Observabilidad | `agent/observability/Telemetry.ts` — withSpan, buffer circular, exporter OTLP opt-in        |
| Métricas       | `agent/observability/MetricsRegistry.ts` — 7.10–7.16, percentiles p50/p95, Prometheus       |
| i18n           | `i18n/index.ts` — ES default (R0) + EN + FR, fallback ES                                    |
| Seguridad      | `security/csp.ts` — CSP estricta (deny-all + allowlist) + security headers                  |
| Empaquetado    | `packaging/Sbom.ts` — SPDX 2.3 JSON/tag-value + manifiesto `.wxpkg` reproducible (ADR-0007) |

### M8 — Buddy mode empresarial (opt-in, 23 tests)

| Área            | Ficheros nuevos                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Infraestructura | `agent/buddy/{types,BuddyEventBus,Scheduler,ConversationLedger,Drafts,classify,deps,Buddy}.ts`                  |
| Workflows       | `agent/buddy/workflows.ts` — invoice_monitor, monthly_close, email_backlog, security_whisperer, memory_gardener |
| Observers       | `agent/buddy/observers.ts` — budget_anomaly, contract_expiry, agent_health, provider_health, trajectory_clutter |
| UI              | `components/BuddyPanel.tsx` — colapsable; null si flag OFF                                                      |

**Feature-flag OFF por defecto**: `Buddy.start()` es no-op sin flag → 0 workflows,
0 observers, `tick()` no-op (aceptación M8: idéntico a M7). El ledger reutiliza
`AuditLog` BLAKE2s; cadena verificada en test.

### Bug corregido (no-PRODUCTO)

- **AuditLog hash-chain (M1.8)**: los appends fire-and-forget de `Runtime`
  capturaban el mismo `prevHash` entre `await`s → cadena rota. Fix: serialización
  por cadena de promesas (`appendLock`) + `flush()`; `Runtime` ahora `await`ea el
  append L1. 3 tests m1-completion que fallaban → en verde.
- **Artefacto stale**: `e2e-shell-bridge.test.js` (duplicado compilado) importaba un
  módulo inexistente → neutralizado a no-op (NTFS no permite unlink).

---

## Métricas de salud (14-jun-2026)

| Métrica                               | Valor                                                                                     | Fecha       |
| ------------------------------------- | ----------------------------------------------------------------------------------------- | ----------- |
| Tests (Intelligence + avatar)         | **403 pass / 0 fail** (21 ficheros)                                                       | 14-jun-2026 |
| Tests añadidos M6–M8 PRODUCTO         | 84 (M6: 35, M7: 26, M8: 23)                                                               | 14-jun-2026 |
| Errores TypeScript en ficheros nuevos | 0                                                                                         | 14-jun-2026 |
| Errores TS pre-existentes             | 9 (deps opcionales `acorn`/`@noble/hashes` + strict en McpGenerator/McpRegistry/useAgent) | 14-jun-2026 |
| Hitos PRODUCTO completados            | M1–M8 (8 de 8)                               
---

## Cierre de gaps M1–M5 + capa AIML local (14-jun-2026)

> Cierre de los pendientes §B del snapshot del ROADMAP que aún no existían en
> código, más una **primera capa conversacional AIML local**. `bun test`
> 442/442; `tsc --noEmit` limpio en todos los ficheros nuevos.

### Capa conversacional AIML (M1/AIML) — 14 tests

| Fichero                              | Descripción                                                              |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `agent/aiml/AimlEngine.ts`           | Matcher AIML puro: comodín `*`, `<srai>`, `<star/>`, plantillas `{fn:}`   |
| `agent/aiml/match.ts`                | Algoritmo de matching + scoring (exacto 1.0; ancla+comodín alto; catch-all bajo) |
| `agent/aiml/default-es.ts`           | Base de conocimiento ES por defecto (28 categorías: saludos, ayuda, fecha…) |
| `agent/aiml/index.ts`                | `createDefaultAimlEngine()`                                              |
| `agent/runtime/ReActLoop.ts`         | **Wire**: capa 1 AIML local → capa 2 AIML shell → capa 3 LLM (`tryAiml`) |

Orden de capas: AIML local (instantáneo, sin red) → AIML del shell → LLM. Las
consultas triviales se resuelven sin gastar el modelo; las de negocio caen al LLM.

### M3 — modos + prompts ES

| Fichero                                | Descripción                                                               |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `agent/modes/index.ts`                 | Política por modo (techo C0–C3, L2/L3, autonomía); `isToolAllowedInMode`  |
| `agent/prompts/index.ts` + `{mode}-es.md` | Prompt de sistema ES por modo (fuente en TS, espejo en `.md`)          |

### M4 — contexto inteligente

| Fichero                                  | Descripción                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `agent/runtime/Tokenizer.ts`             | Estimación de tokens + niveles Absent/Low/Medium/High; exact DI         |
| `agent/runtime/HistoryCompressor.ts`     | **Wire**: emite `tokensBefore/after` + `level` (M4.3)                    |
| `agent/context/EmbeddingProvider.ts`     | Transformers.js + Ollama (DI) + caché por hash (M4.11) + privacidad (M4.14) |
| `agent/context/AstIndex.ts`              | `RegexAstParser` (TS/JS/Py/Rust) + DI tree-sitter; definitions/references/outline |
| `agent/tools/builtin/vec.ts`             | `vec.search` (L1) / `vec.index` (L2) + `chunkText`                       |
| `agent/tools/builtin/ast.ts`             | `ast.outline/definition/references` (L1/C0)                             |

### M2 — dashboard de KPIs

| Fichero                          | Descripción                                                       |
| -------------------------------- | ----------------------------------------------------------------- |
| `hooks/useDashboard.ts`          | `computeDashboard` (puro) une KPIs de BusinessStore + métricas    |
| `components/DashboardView.tsx`   | Tarjetas MUI de KPIs (≥5 métricas, aceptación M7)                 |

### Phi-4-mini-es — inclusión del modelo

`Phi4EsProvider`/`ProviderRegistry`/`LlmClientFactory` ya estaban cableados. Se
añade `providers.d/phi4.yaml` y **`PHI4-SETUP.md`** con la guía exacta: dónde
colocar los pesos (GGUF/ONNX), cómo servirlos (Ollama/llama.cpp/vLLM con el nombre
`phi4-mini-es`) y las variables `WINX_LLM_PROVIDER=phi4` + `WINX_PHI4_URL`. No
requiere tocar código.

### Métricas de salud (14-jun-2026, cierre M1–M5)

| Métrica                                | Valor                                   |
| -------------------------------------- | --------------------------------------- |
| Tests (Intelligence + avatar)          | **442 pass / 0 fail** (23 ficheros)     |
| Tests añadidos en este cierre          | 39 (AIML 14, gaps M2–M4 25)             |
| Errores TypeScript en ficheros nuevos  | 0                                       |
| Hitos M1–M8                            | completados (PRODUCTO + gaps §B)        |

---

## Corrección de TODOS los errores TypeScript (14-jun-2026)

Se corrigieron los 8 errores preexistentes (ninguno en código nuevo) y la
configuración de tsconfig que rompía `npm run type-check`:

| Fichero / config                     | Error                                          | Fix                                                                 |
| ------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------- |
| `agent/mcp/McpGenerator.ts`          | TS2532 (grupo regex posible `undefined`)       | `const tsCode = ts?.[1]; if (tsCode !== undefined) …`               |
| `agent/mcp/McpRegistry.ts`           | TS18048 (`sandboxed` posible `undefined`)      | guard `if (!sandboxed) throw` tras `result.tools[0]`                |
| `agent/stores/AuditLog.ts`           | TS2307 (`@noble/hashes` no resoluble)          | `import()` con specifier **variable** (dep opcional, fallback SHA-256) |
| `hooks/useAgent.ts`                  | TS2322 (spread de `ReActStep \| undefined`)    | `const lastStep = steps[lastIdx]; if (lastStep) { …lastStep }`      |
| `sdk/@winx/desktop/tsconfig.json`    | TS2584 (`document` sin lib DOM)                | añadir `"DOM", "DOM.Iterable"` al `lib`                              |
| `tsconfig.json` (raíz)               | 114× TS6305/TS6310 en `npm run type-check`     | raíz pasa a **check plano no-emit** (sin `composite`/`references`)  |

Estado tras la corrección:
- `npm run type-check` (raíz, todo el monorepo): **0 errores**
- `tsc --noEmit -p` app + SDK (aki/desktop): **0 errores**
- `tsc -b` SDK composite (aki→desktop→web-bridge): **0 errores**
- `bun test`: **442 pass / 0 fail**

> Los paquetes SDK siguen siendo `composite` (emiten a `dist/` para publicarse): su
> verificación correcta es `tsc -b` (build mode), no `tsc --noEmit -p` aislado, que
> exige las dependencias pre-construidas. El `type-check` del repo usa la raíz plana.
