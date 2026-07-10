# jarwinx-shell — JarWinX AI Shell (Tier 3)

> **Daemon IPC original** de WinX OS (backend orquestador Tier 3), NO un checkout
> de opencode: su `src/` es código propio (SPDX MIT, "WinX OS Project
> Contributors") sin ninguna dependencia ni import de opencode. Toma prestado el
> *concepto* de agente-en-terminal de [opencode](https://github.com/sst/opencode)
> — esa es la única herencia prevista (ADR-0057) — pero el motor (AIML local,
> ReAct, memoria, RAG, tools AKI) es reimplementación propia. Ejecuta sobre
> `winx-jr` (Bun fork) y expone JSON-RPC 2.0 en `/run/winx/jarwinx.sock`; se
> comunica con el kernel vía AKI (`/run/winx/aki.sock`) y opcionalmente usa
> `winx-speech` para voz con wake-word "JarWinX".

## Arquitectura

```
Usuario (voz/texto)
       │
       ▼
 voice_bridge.ts ─── winx-speech (/run/winx/speech.sock)
       │
       ▼
 conversation.ts ─── ollama_client.ts ─── Ollama (:11434)
       │
       ▼
 tool_executor.ts ── aki_client.ts ────── AKI (/run/winx/aki.sock)
```

## Relación con opencode (histórica)

`jarwinx-shell` **no vendoriza código de opencode** hoy: no hay submódulo
inicializado ni ficheros `.patch` aplicados; `upstream/` y `patches/` sólo
contienen READMEs de un plan de fork que quedó **superado por ADR-0057**. El clon
de referencia de opencode vive en `repos/opencode/` (desconectado, sólo consulta).
Si en el futuro se quisiera reutilizar la UX de terminal (TUI) de opencode, ese
plan de submódulo + parches está documentado en `upstream/README.md` y
`patches/README.md`, pero **no es un requisito** del backend: WinX usa únicamente
esta superficie IPC.

## Build

```bash
# Requiere winx-jr (Bun fork) instalado en PATH
bun install
bun run build
```

## Variables de entorno

| Variable          | Default                       | Descripción                       |
| ----------------- | ----------------------------- | --------------------------------- |
| `JARWINX_OLLAMA_URL` | `http://127.0.0.1:11434`     | URL base de Ollama                |
| `JARWINX_MODEL`     | `jarwinx:7b`                    | Modelo a usar                     |
| `AKI_SOCKET`      | `/run/winx/aki.sock`          | Socket AKI del kernel             |
| `JARWINX_VOICE`     | `0`                           | Habilitar voz (`1` = activar)     |
| `SPEECH_SOCKET`   | `/run/winx/speech.sock`       | Socket de winx-speech             |

## ADR relacionados

- [ADR-0012](../../docs/decisions/) — Wake-word "JarWinX"
- [ADR-0010](../../docs/decisions/) — jarwinx-meet

## Licencia

Código propio bajo **MIT** ("WinX OS Project Contributors"). El campo
`license: "MIT AND Apache-2.0"` de `package.json` reserva la compatibilidad con
opencode (Apache 2.0) por si en el futuro se vendoriza su TUI; **mientras no se
incluya código de opencode, aplica sólo MIT**.

## Memoria conversacional local (ADR-0003)

JarWinX recuerda lo conversado y a la persona con la que habla (por texto o voz),
todo en el equipo — el sistema es cerrado, nada sale fuera. Implementado en
`src/memory.ts` (`ConversationMemory`) y expuesto por la superficie IPC para que
el resto de herramientas del sistema (intelligence.wxapp, jarwinx-flow) lo usen.

- **Persistencia**: JSONL append-only local (`JARWINX_MEMORY_PATH`, por defecto
  `$JARWINX_STATE_DIR/memory.jsonl`). Opt-out con `JARWINX_MEMORY=0`.
- **Recuerdo (RAG)**: recuperación léxica por solapamiento de términos + recencia,
  sin depender de un modelo (offline, poca RAM); enchufable a un `Embedder` para
  recuperación vectorial.
- **Interlocutor**: cada turno lleva `speaker`; se guardan "hechos" de perfil por
  persona (nombre, ciudad, preferencias…).
- **Inyección en el chat**: `jarwinx.chat` fija el interlocutor, persiste los
  turnos y antepone al LLM la memoria relevante (perfil + fragmentos recordados)
  sin contaminar el historial de sesión.

Métodos IPC (JSON-RPC sobre `/run/winx/jarwinx.sock`):

```
memory.append   { role, text, speaker?, channel? }   -> { ok }
memory.recall   { query, limit?, speaker? }           -> { hits: [{ts,speaker,role,text,score}] }
memory.recent   { limit?, speaker? }                  -> { turns: [...] }
memory.remember { speaker?, key, value }              -> { ok }
memory.profile  { speaker? }                          -> { profile }
memory.forget   {}                                    -> { ok }
```

`tools.list` anuncia además `jarwinx.memory_recall` (descubrible y llamable por
`tools.call`), junto a `jarwinx.aiml_match`. Ninguna toca el catálogo AKI v1.2
congelado (8.3): son tools dinámicas de Tier 3 servidas por el shell.

## RAG vectorial (embeddings locales, opcional)

El recall de la memoria es léxico por defecto (offline, sin modelo). Para recall
**semántico** por embeddings, define `JARWINX_EMBED_MODEL` (p.ej.
`nomic-embed-text`): JarWinX usa el endpoint de embeddings del **Ollama local**
(`src/embedder.ts`, `JARWINX_OLLAMA_URL`). Los turnos se vectorizan al guardarse y
`jarwinx.chat` recupera por coseno. Sin el env, se mantiene el recall léxico.

## Targeting de categorías AIML

Las frases que el AIML NO resuelve (caen al LLM) se registran LOCALMENTE
(`src/targeting.ts`, `JARWINX_TARGETING_PATH`; opt-out `JARWINX_TARGETING=0`) y se
agrupan por frecuencia: son los huecos del cerebro AIML, candidatos a cubrir.

Métodos IPC:

```
aiml.targeting        { limit?, minCount? }   -> { candidates: [{norm,count,samples,lastTs}] }
aiml.targeting_clear  {}                      -> { ok }
aiml.learn            { pattern, template }   -> { ok, error? }
```

`aiml.learn` añade la categoría **en caliente** al motor (resuelve al instante) y
la persiste en `user-categories.aiml` (`JARWINX_AIML_USER_CATEGORIES`), que se
carga al arrancar y prevalece sobre el corpus. La utilidad
`tools/aiml-targeting.ts` vuelca los candidatos como plantillas `<category>` listas
para rellenar:

```
JARWINX_TARGETING_PATH=… bun tools/aiml-targeting.ts --limit 30 --min-count 2
```

## Conocimiento del sistema (RAG del WINXOS SDK) + aprendizaje en reposo (ADR-0092)

JarWinX indexa el **WINXOS SDK** (`apps/SDK`, scope canónico **`@winxos/*`**; las
referencias `@winx/*` legadas se mapean a `@winxos/*`) y las docs del repo en un RAG
LOCAL del sistema (`src/knowledge.ts` + `src/indexer.ts`), para explicar/generar/operar
el propio sistema con conocimiento de primera mano. Todo local (ADR-0003).

- Índice **incremental** (sólo reindexa lo cambiado, por hash), en **lotes**.
- Recall léxico por defecto; **semántico** con `JARWINX_EMBED_MODEL` (embeddings Ollama).
- `jarwinx.chat` antepone al LLM los fragmentos del SDK más relevantes (junto a la memoria).

Métodos IPC + tool descubrible:

```
knowledge.recall   { query, limit?, source? }  -> { hits: [{path,title,source,text,score}] }
knowledge.reindex  {}                          -> { ok }   (reindex completo, admin)
# tools.list / tools.call exponen además: jarwinx.sdk_recall
```

**Aprendizaje en reposo** (`src/idle_learner.ts`): durante la inactividad (sin actividad
del usuario `idleAfterMs` y sistema no ocupado) reindexa el SDK por lotes y revisa los
candidatos de targeting. Cede ante actividad (`onActivity`/`markActivity`) y trabaja
acotado. Variables: `JARWINX_KNOWLEDGE=0` (desactiva el RAG del sistema),
`JARWINX_IDLE_LEARN=0` (desactiva el trabajo en reposo), `JARWINX_IDLE_AFTER_MS`,
`JARWINX_KNOWLEDGE_ROOTS` (default `apps/SDK,docs`), `JARWINX_REPO_ROOT`.

### Gate de autoaprendizaje (opt-in del usuario)

El idle learner (redacción de borradores de categorías en reposo) **no arranca por
defecto**: está detrás de un ajuste persistido y compartido en
`/var/lib/winx/jarwinx.json` con la forma `{ "selfLearning": boolean }`. Al arrancar,
`src/main.ts` (~L209–217) lee ese fichero con `readFileSync`; si falta o no es `true`,
el autoaprendizaje queda **OFF** (no consume CPU en reposo ni acumula borradores). Sólo
si `selfLearning === true` **y** `JARWINX_IDLE_LEARN !== "0"` se construye e inicia el
`IdleLearner` (que, además de reindexar, redacta **un** borrador por ciclo del candidato
de targeting más frecuente aún sin borrador).

Este ajuste es el que activa/desactiva el toggle **Ajustes → JarWinX → Autoaprendizaje**
(escribe el JSON vía `pkexec` y hace `systemctl try-restart jarwinx.service`). El env
`JARWINX_IDLE_LEARN=0` sigue funcionando como override de despliegue (fuerza OFF).

### Presencia y aprobaciones pendientes (`src/presence.ts`)

El shell publica su estado de presencia para el **Orbe** del panel en
`/run/winx/intelligence-state.json` (escritura atómica tmp+rename con merge, para no
pisar el campo `paused` que escribe el orbe). Además del estado
(`idle`/`thinking`/`working`/…), `setPendingApprovals(n)` publica el campo
**`pendingApprovals`**: el nº de borradores de autoaprendizaje que esperan aprobación
humana. El topbar del panel (`LearningAlert.tsx`) lee ese campo vía
`intelligence.getState` y muestra un badge que abre Intelligence para revisarlos.

> Las acciones autónomas que toquen áreas congeladas (ABI, catálogo AKI v1.2, kernel,
> claves) requieren aprobación humana (Gate §8.3) — ver ADR-0092.

## Borrador asistido de categorías (Fase 3, ADR-0092)

JarWinX puede **proponerse a sí mismo** nuevas categorías AIML: el LLM local + el RAG
del SDK redactan un `<template>` para los candidatos del targeting más frecuentes. Los
borradores quedan en **cola de revisión** (`pending`); NO se aplican solos. En reposo,
el idle learner redacta un borrador por ciclo (`src/drafter.ts`).

```
aiml.draft_generate { limit?, minCount? }  -> { drafts: [{id,pattern,template,sources,status,...}] }
aiml.drafts         { status? }            -> { drafts }
aiml.draft_edit     { id, template }       -> { draft }     (revisión humana)
aiml.draft_approve  { id }                 -> { ok, pattern }   (aplica vía aiml.learn)
aiml.draft_reject   { id }                 -> { ok }
```

Aprobar un borrador lo añade al motor en caliente y lo persiste en `user-categories.aiml`.
Variables: `JARWINX_DRAFTER=0` (desactiva), `JARWINX_DRAFTS_PATH`.

## Orquestación de build autónomo (Fase 4, ADR-0092 §8.3)

JarWinX puede recompilar sus herramientas Tier 3 / wxapps y construir addons `.wxpkg`
de forma autónoma, **en sandbox, con auditoría y rollback** (`src/orchestrator.ts`).
**Nunca** toca áreas congeladas (Tier 0/1: kernel, ABI/NT syscalls, catálogo AKI,
claves, loader PE, OpenAPI): se **bloquean** y se encolan para aprobación humana (§8.3).
`src/components.ts` registra los componentes gestionables y su receta de build.

- **Clasificador §8.3**: por `tier` y por las rutas que el build toca.
- **Sandbox + rollback**: checkpoint A/B antes; rollback ante fallo (Checkpointer
  inyectable; el real usa A/B btrfs vía AKI).
- **Auditoría**: cadena de hash verificable de cada acción (`HashChainAudit`).

```
component.register { name, tier, cwd, command, paths? }  -> { ok, component }
component.list     {}                                    -> { components }
build.plan         { name }                              -> { plan: {classification, steps} }
build.run          { name }                              -> { result: {status, logs, rolledBack} }
build.queue        {}                                    -> { blocked: [...] }   (§8.3 pendientes)
build.audit        { limit? }                            -> { entries, valid }
```

Opt-in: `JARWINX_BUILD=1` activa el orquestador (por defecto plan/dry-run);
`JARWINX_AUTONOMOUS_BUILD=1` habilita la ejecución real en sandbox. El alcance está
fijado a `tier3-tool`, `wxapp`, `wxpkg-addon`. Los builds **no** se exponen como tool
descubrible por el LLM (acción sensible): sólo por métodos IPC explícitos.
