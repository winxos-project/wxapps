# Baseline de cobertura de tests — M0.1

> Snapshot estático del estado de tests antes del refactor M1 (post-M0).
> Generado el 27-may-2026 tras cierre de M0 (reorg `src/agent/` + endurecimiento types).

## Suites existentes (5)

| Suite                | Líneas                              | Cubre módulos                                                                         |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------------------------- |
| `a11y.test.ts`       | UI smoke + axe                      | `App.tsx`, `components/*`, hook `useWinXTheme`                                        |
| `aki.test.ts`        | AKI bridge contract                 | `sdk/@winxos/aki` (cliente + mock)                                                    |
| `react-loop.test.ts` | Loop ReAct con `MockLlmClient`      | `agent/runtime/ReActLoop`, `agent/providers/MockLlmClient`                            |
| `mcp-phase2.test.ts` | Generación + ejecución MCP dinámica | `agent/mcp/{McpGenerator,McpRegistry,WorkerSandbox}`, `agent/bridge/DynamicAkiBridge` |
| `phase4.test.ts`     | Stores + evaluador heurístico       | `agent/stores/{Conversation,Knowledge,Feedback}Store`, `agent/tools/ToolEvaluator`    |

## Cobertura por módulo (cualitativa)

| Módulo                                                   | Cobertura             | Suite responsable          | Hueco a cubrir en M1                         |
| -------------------------------------------------------- | --------------------- | -------------------------- | -------------------------------------------- |
| `agent/runtime/ReActLoop.ts`                             | 🟢 alta               | `react-loop`               | Streaming SSE `seq` (M1.4), modos (M1.1)     |
| `agent/providers/LlmClient.ts`                           | 🟢 contrato           | `react-loop`               | —                                            |
| `agent/providers/MockLlmClient.ts`                       | 🟢 alta               | `react-loop`, `mcp-phase2` | —                                            |
| `agent/providers/JarWinXLlmClient.ts`                    | 🔴 sin tests          | —                          | Tests con `fetch` mockeado (M1.3)            |
| `agent/providers/LlmClientFactory.ts`                    | 🔴 sin tests          | —                          | Selección de provider por env (M1.3)         |
| `agent/mcp/McpGenerator.ts`                              | 🟢 alta               | `mcp-phase2`               | —                                            |
| `agent/mcp/McpRegistry.ts`                               | 🟢 alta               | `mcp-phase2`               | Persistencia (M1.10)                         |
| `agent/mcp/WorkerSandbox.ts`                             | 🟡 media              | `mcp-phase2`               | Timeouts, errores, CSP estricta (M3.2)       |
| `agent/bridge/DynamicAkiBridge.ts`                       | 🟡 media              | `mcp-phase2`               | Modo nativo real (M1.9)                      |
| `agent/stores/ConversationStore.ts`                      | 🟢 alta               | `phase4`                   | Migración a `Store<T>` (M1.10)               |
| `agent/stores/FeedbackStore.ts`                          | 🟢 alta               | `phase4`                   | Migración a `Store<T>` (M1.10)               |
| `agent/stores/KnowledgeStore.ts`                         | 🟢 alta               | `phase4`                   | Embeddings reales (M2)                       |
| `agent/stores/Store.ts`                                  | 🔴 sin tests          | —                          | Tests `MemoryStore` + `FsStore` mock (M1.10) |
| `agent/tools/ToolEvaluator.ts`                           | 🟢 alta               | `phase4`                   | Tools L2/L3 (M2.2)                           |
| `agent/types.ts`                                         | n/a (solo re-exports) | —                          | —                                            |
| `components/{ChatView,ToolPanel,AgentLog,LoginView}.tsx` | 🟡 a11y smoke         | `a11y`                     | Snapshot visual + interacciones (M5.3)       |
| `hooks/useAgent.ts`                                      | 🔴 sin tests directos | —                          | Tests de hook con `MockLlmClient` (M1)       |

## Métrica agregada

- Suites: **5**
- Módulos sin cobertura directa: **5** (`JarWinXLlmClient`, `LlmClientFactory`, `Store`, `useAgent`, snapshots de UI)
- Módulos con cobertura ≥ "alta": **8**
- Cobertura cualitativa total estimada: **~70% del runtime crítico**

## Cómo regenerar (cuando bun esté disponible)

```bash
cd apps/wxapps/intelligence
bun test --coverage > docs/test-coverage-baseline-m0.txt
```

## Notas

- La cobertura cuantitativa real (líneas/branches) se generará en CI cuando se
  habilite `bun test --coverage` (`bun ≥ 1.1` soporta `--coverage` con lcov).
- Cualquier módulo añadido en M1+ debe ir acompañado de su suite o ampliar
  una existente; el CI deberá fallar si la cobertura cualitativa retrocede.
- Este documento es el **baseline contra el que medir progreso**; no es la
  cobertura objetivo. La meta para M1 es subir a ≥80% cuantitativo en módulos
  del runtime del agente.
