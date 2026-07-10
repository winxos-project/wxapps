# Spec — Tier 3: intelligence.wxapp + capa AIML

> **Estado**: aceptado (implementado) · **revisión 2026-06-24 (rc12)**
> **Tier**: 3
> **Owner**: maintainers intelligence
> **Cobertura**: `intelligence.wxapp` (cliente UI agéntico local) y `jarwinx-aiml` (capa AIML pre-LLM).
> **ADR**: [ADR-0057](../decisions/ADR-0057-intelligence-jarwinx-shell-relation.md) (relación con `jarwinx-shell`), [ADR-0003](../decisions/ADR-0003-privacy-by-design.md) (privacidad), [ADR-0010](../decisions/ADR-0010-aki-mcp-broker-tier0.md)/[ADR-0071](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (AKI).

---

> **Nota de cobertura (2026-06-18):** spec creada para cerrar el hueco detectado en la
> auditoría — `intelligence.wxapp` es el mayor cuerpo de código del repo (**442/442 tests**,
> hitos M1–M8 PRODUCTO) y no tenía spec. Refleja el estado en `apps/jarwinx-intelligence/`.

## 1. Identidad

- **Nombre canónico**: `intelligence.wxapp` (paquete `.wxapp`); capa asociada `jarwinx-aiml`.
- **Lenguaje**: TypeScript strict + React 18 + MUI v6. Toolchain `bun` + `biome` + `tsc`.
- **Posición**: Tier 3 (servicio opcional). Es el **cliente UI agéntico**; el backend de
  inferencia es `jarwinx-shell` (ADR-0057). No bloquea el boot.
- **Relación arquitectónica**: `intelligence.wxapp` → AKI `ipc.connect` → `/run/winx/jarwinx.sock`
  (`jarwinx-shell`, JSON-RPC 2.0). Toda inferencia es **100% local** (ADR-0003).

## 2. Responsabilidades

Hace: orquestación agéntica ReAct sobre LLM local, gestión de conversación/trayectorias,
herramientas tipadas (fs/aki/business/document/audio/git), gobierno de permisos por nivel de
riesgo, panel de tareas Kanban, dashboard de KPIs, y una primera capa conversacional AIML
determinista pre-LLM.

No hace: servir el modelo (lo hace `winx-models`, runtime local llama.cpp con API Ollama
en `http://127.0.0.1:11434`, vía `jarwinx-shell`); no abre red saliente; no ejecuta acciones
L2/L3 sin gate de aprobación humana; **nada de autoaprendizaje se auto-aplica** (ADR-0092 §8.3).

### 2.1 Arquitectura de capas conversacionales (3 niveles)

1. **AIML local** (`agent/aiml/`, `jarwinx-aiml`): motor AIML puro (comodín `*`, `srai`,
   `star`, funciones), base ES de 28 categorías. 1ª capa, determinista, sin LLM.
2. **AIML shell** (`jarwinx-shell` `aimlMatch()`): 2ª capa, AIML del backend.
3. **LLM real** (ReActLoop): el chat de Intelligence usa **LLM local real** (`winx-models`),
   no sólo AIML. Las capas AIML actúan como fast-path determinista pre-LLM; cuando no
   resuelven (o la consulta requiere razonamiento/tools), se enruta al LLM. Cableado en
   `agent/runtime/ReActLoop.ts` (`tryAiml`).

### 2.2 Autoaprendizaje supervisado (opt-in, nada auto-aplicado)

`jarwinx-shell` puede **redactar borradores de categorías AIML en reposo** combinando el
LLM local (`winx-models`) con RAG sobre el historial de conversación. El proceso está detrás
del gate `/var/lib/winx/jarwinx.json` (`{selfLearning}`, **default OFF**). Todo borrador pasa
por **aprobación humana** en la UI `LearningReview` (Intelligence) — con aviso `LearningAlert`
en la topbar — y **nada se auto-aplica** sin confirmación explícita del usuario (ADR-0092 §8.3).

## 3. Interfaces públicas

- **Providers** (`agent/providers/`): `Phi4EsProvider` (parser `<|tool_call|>`, ReAct),
  `JarWinXLlmClient`, `LlmClientFactory` (`WINX_LLM_PROVIDER=phi4`, `WINX_PHI4_URL`),
  `ProviderRegistry` (selección por rol/override/prioridad). El endpoint de inferencia lo
  sirve **`winx-models`** (runtime estático llama.cpp + shim con API compatible Ollama en
  `http://127.0.0.1:11434`).
- **Tools** (`agent/tools/`): builtin `fs.*`/`aki.*`/`vec.*`/`ast.*`; `business/*` (query,
  crm, report, write, email-draft/send, delete — niveles L1/L2/L3); `document.extract`,
  `audio.transcribe/summarize`, `git.*`, `subagent.spawn`. Esquema `ToolSchema` plano.
- **Stores** (`agent/stores/`): `ConversationStore`, `TrajectoryStore`, `BusinessStore`,
  `TaskStore` (Kanban), `CheckpointStore`, `PrivacyFilter` (.env/JWT/IBAN/NIF/PEM),
  `AuditLog` (hash-chain BLAKE2s, serializado por `appendLock`).
- **Runtime** (`agent/runtime/`): `Runtime`, `ReActLoop`, `LiveCoreLoop` (kill-switch
  persistido), `HistoryCompressor`, `GovernanceLoop`, `SubagentRunner`, `Tokenizer`.
- **Observabilidad** (`agent/observability/`): `Telemetry` (OTLP opt-in, OFF por defecto),
  `MetricsRegistry` (métricas de negocio, p50/p95, `toPrometheus`).
- **MCP** (`agent/mcp/`): transportes JSON-RPC 2.0 (http/stdio/sse/ws) con guard localhost
  (ADR-0003); `McpClient`, `McpConfigLoader` (YAML).
- **ABI commitment**: interno/inestable (API TS del paquete), salvo el contrato AKI/MCP
  (estable, ADR-0008/0071).

## 4. Dependencias

- **Runtime**: `jarwinx-shell` (backend inferencia, ADR-0057); AKI broker (socket MCP);
  modelo local servido por **`winx-models`** en localhost (servidor estático llama.cpp
  `winx-llama-server` en loopback `:11435` + shim Python que expone **API compatible Ollama
  en `http://127.0.0.1:11434`**). Selección de modelo **RAM-consciente** vía `winx-models default`.
  Catálogo baked-in en la ISO (Apache-2.0, sin descarga): **Qwen2.5 0.5B** (~469 MB) y
  **Qwen2.5 1.5B** (~1066 MB, default drafting). CLI: `winx-models pull/list/default`.
- **Build**: `bun`, `@winxos/ui` v1.1, `@winxos/aki`, `acorn`. `@noble/hashes` opcional
  (fallback SHA-256).
- **Conflictos**: ninguno; addon opcional fuera del set crítico de boot.

## 5. Configuración

- Env: `WINX_LLM_PROVIDER` (`phi4`|…), `WINX_PHI4_URL` (apunta a la API Ollama de `winx-models`,
  `http://127.0.0.1:11434`). Feature-flags (p.ej. Buddy mode OFF por defecto, huella 0 si
  desactivado).
- **Gate de autoaprendizaje**: `/var/lib/winx/jarwinx.json` `{selfLearning}` (default **OFF**,
  opt-in). Con OFF no se generan borradores AIML; con ON, los borradores esperan aprobación
  humana en `LearningReview` (ver §2.2) — nunca se aplican automáticamente (ADR-0092 §8.3).
- Modos (`agent/modes/`): política por modo (techo de riesgo C0–C3, L2/L3, autonomía);
  `isToolAllowedInMode` (lectura C0/L1 permitida en todos los modos).

## 6. Privacidad y seguridad

- **Telemetría: cero** (ADR-0003). `Telemetry` OTLP es opt-in y OFF por defecto.
- **Red saliente: ninguna** fuera de localhost; transportes MCP con guard localhost.
- `PrivacyFilter` redacta secretos (.env/JWT/IBAN/NIF/PEM). `AuditLog` hash-chain inmutable.
- Acciones **L2/L3** requieren `ToolConfirmationDialog` (gate de aprobación humana; caja roja
  C3 irreversible). `pathValidator` bloquea traversal `..`, null bytes y rutas peligrosas.

## 7. Empaquetado y build

- Formato: `.wxapp` (consumido por `winx-jr`/`bun`). Multi-arch x86_64 + aarch64.
- Hash reproducible (ADR-0045/0050) vía SBOM SPDX 2.3 + manifiesto `.wxpkg`.

## 8. Tests

- Suite global **442/442 PASS** (`src/__tests__/m1..m8-completion.test.ts` + AIML + gaps
  M2–M4). `tsc` strict 0 errores en ficheros propios.

## 9. Métricas de éxito

- Cobertura de tests verde; `tsc --strict` limpio; latencia AIML pre-LLM (bypass LLM en
  consultas resueltas por las capas 1–2); auditoría de cadena íntegra.

## 10. Gaps / roadmap

- STT loop real y backend NPU (dependen de `winx-speech`/ADR-0015).
- Voz **out-of-box**: `espeak-ng` da TTS desde el primer arranque **sin modelo**; Piper/neural
  es descarga opcional en `/var/lib/jarwinx/models/`.
- Externos M6–M8 (calendar/email/websearch) por DI/mock hasta materializar conectores.
- `jarwinx-mesh` PQC para colaboración (ADR-0041/0069).

## 11. Referencias

- [ADR-0057](../decisions/ADR-0057-intelligence-jarwinx-shell-relation.md),
  [ADR-0042](../decisions/ADR-0042-alia-llm-provider-v2.md),
  [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md), `PHI4-SETUP.md`, NOTAS-INGENIERIA.md §10.
