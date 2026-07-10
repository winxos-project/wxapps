<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# ROADMAP — JarWinX Flow

Plan de implementación por fases del motor No-Code Tier 3. Basado en
[ADR-0027](../../docs/decisions/ADR-0027-jarwinx-flow-nocode-engine.md).

Leyenda: ⬜ no iniciada · 🟡 en curso · ✅ completada.

Cada fase debe pasar CI multi-arch (`x86_64` + `aarch64`), `clippy --deny
warnings`, `biome check`, y auditoría de privacidad (cero egress no
whitelisted) antes de cerrarse.

---

## Resumen de fases

| Fase | Nombre | Entregable verificable | Estado |
| ---- | ------ | ---------------------- | ------ |
| F0 | Contratos y esquemas | `lflow.schema.json` + `flow.v0.yaml` validados | ✅ |
| F1 | Daemon mínimo viable | `jarwinx-flowd` ejecuta un flujo `Manual → Notification` | ⬜ |
| F2 | Integración AKI/MCP | Nodos `MCP Tool` + `JarWinX AI` contra `/run/winx/aki.sock` | ⬜ |
| F3 | Editor visual MVP | `jarwinx-flow-ui` crea/edita/ejecuta flujos vía WS | ⬜ |
| F4 | Lógica y control de flujo | `If/Switch`, `Code(JS)` sandbox, `HTTP Request` whitelisted | ⬜ |
| F5 | Triggers y scheduling | `Schedule` (cron), `Speech Input`, persistencia + autostart | ⬜ |
| F6 | Firma, import/export, hardening | `.lflow` firmado minisign, import n8n JSON, auditoría | ⬜ |
| F7 | Empaquetado e ISO | systemd unit, `.wxpkg`, integración WinX Settings | ⬜ |

---

## F0 — Contratos y esquemas ✅

Objetivo: congelar las interfaces antes de escribir lógica.

- [x] JSON Schema draft-07 del formato `.lflow` (`schemas/lflow.schema.json`).
- [x] Contrato REST/WS `jarwinx-flowd` v0 (`openapi/flow.v0.yaml`).
- [ ] Validar ejemplos `.lflow` contra el schema en CI (`ajv` o `jsonschema` Rust).

Definición del modelo de datos:

- Un **flujo** = `{ id, name, version, nodes[], edges[], triggers[] }`.
- Un **nodo** = `{ id, type, params, position }`.
- Una **arista** = `{ from: nodeId.port, to: nodeId.port }`.
- Una **ejecución** = grafo dirigido evaluado topológicamente desde triggers.

## F1 — Daemon mínimo viable (`jarwinx-flowd`)

Objetivo: ejecutar el flujo más simple end-to-end sin UI.

- [ ] Crate `flowd/` (Rust, edition 2021, MSRV 1.79).
- [ ] Servidor Axum 0.8 escuchando solo en `127.0.0.1:<port>` configurable.
- [ ] `POST /v0/flows` (cargar), `POST /v0/flows/{id}/run` (ejecutar), `GET /v0/runs/{id}` (estado).
- [ ] Motor de ejecución: orden topológico (Kahn), propagación de salidas a entradas.
- [ ] Nodo `Manual` (trigger) y nodo `Notification` (acción → `notifications.send` vía AKI mock en F1).
- [ ] Tests unitarios del motor (DAG, ciclos detectados → error) + integración HTTP.
- **Salida verificable**: `curl` carga un `.lflow` `Manual → Notification` y la notificación se dispara.

## F2 — Integración AKI/MCP

Objetivo: convertir el motor en superficie de scripting del kernel.

- [ ] Cliente MCP sobre UNIX socket `/run/winx/aki.sock` (reusar patrón de `jarwinx-mesh`).
- [ ] Nodo `MCP Tool`: invoca cualquier tool del AKI (`fs.*`, `notifications.*`, …) según entitlements.
- [ ] Nodo `JarWinX AI`: inferencia Ollama vía AKI (prompt → texto, streaming opcional).
- [ ] Mapeo de errores `STATUS_*`/MCP a estados de nodo (`ok`/`error`/`skipped`).
- [ ] Respeto de permisos: si una tool no está autorizada en WinX Settings → nodo falla con mensaje claro.
- **Salida verificable**: flujo `Manual → JarWinX AI → Notification` resume un texto con el modelo local.

## F3 — Editor visual MVP (`jarwinx-flow-ui`)

Objetivo: crear y ejecutar flujos desde una `.wxapp`.

- [ ] Scaffold con `bun create winx-app jarwinx-flow-ui --template desktop-app`.
- [ ] Canvas de nodos con `@xyflow/react` (MIT): añadir/conectar/borrar nodos.
- [ ] Paleta de nodos lateral + panel de parámetros por nodo (MUI forms).
- [ ] Cliente WS al daemon (`@winx/web-bridge` para runtime native|web).
- [ ] Ejecutar flujo y ver estado por nodo en vivo (colores ok/error/running).
- [ ] **Política UX** (ADR-0032 addendum): TitleBar con cierre/min/max siempre visible, click-derecho en nodos (duplicar/borrar/desconectar), tooltips on-hover, Ctrl+Z/Ctrl+Y undo/redo del canvas, paleta de comandos Ctrl+Shift+P, dark mode, ARIA, i18n es_ES/en_US.
- **Salida verificable**: usuario construye y ejecuta visualmente el flujo de F2.

## F4 — Lógica y control de flujo

- [ ] Nodo `If` y `Switch` (ramas condicionales evaluadas en el motor).
- [ ] Nodo `Code (JS)`: sandbox winx-jr aislado, sin acceso a syscalls, timeout + límite de memoria.
- [ ] Nodo `HTTP Request`: cliente HTTP que **solo** permite URLs en la whitelist del Privacy Firewall.
- [ ] Expresiones de plantilla (`{{ $node.output }}`) para mapear datos entre nodos.
- [ ] Tests: rama condicional, sandbox no escapa, HTTP a URL no-whitelisted → bloqueado.

## F5 — Triggers y scheduling

- [ ] Nodo `Schedule` (cron, crate `cron` o `tokio-cron-scheduler`).
- [ ] Nodo `Speech Input` (trigger por voz, requiere `winx-speech`; degradación elegante si ausente).
- [ ] Persistencia de flujos en `/var/lib/winx/flow/` + estado de runs.
- [ ] Reanudación de flujos programados al arrancar el daemon (lazy, no en boot).
- [ ] Tests de scheduler (cron dispara), degradación sin winx-speech.

## F6 — Firma, import/export y hardening

- [ ] Firma minisign de `.lflow` al exportar; verificación al importar.
- [ ] Importador de workflows n8n (JSON) → mapeo de nodos equivalentes (best-effort, documentar gaps).
- [ ] Auditoría: log de cada ejecución de nodo con acceso a fs/net en `/var/log/winx/flow/`.
- [ ] Rate limiting de la API local; rechazo de payloads `.lflow` malformados.
- [ ] Fuzzing del parser `.lflow` (cargo-fuzz) + KASAN en CI.

## F7 — Empaquetado e integración

- [ ] systemd unit `jarwinx-flowd.service` (opt-in, `WantedBy=` ninguno por defecto).
- [ ] `.wxpkg` de `jarwinx-flow-ui` firmado, instalable vía `winxos-pkg`.
- [ ] Panel en WinX Settings → IA/MCP para habilitar/deshabilitar el servicio y gestionar permisos.
- [ ] Documentar en `docs/03_Desktop_y_Servicios.md §Tier3` y `docs/06_Fuentes_OSS.md` (PR review).
- [ ] Smoke test en ISO Live (instalar `.wxpkg`, abrir UI, ejecutar flujo de ejemplo).

---

## Dependencias OSS nuevas (requieren PR review + update `06_Fuentes_OSS.md`)

| Dependencia | Licencia | Uso | Fase |
| ----------- | -------- | --- | ---- |
| `axum` 0.8 | MIT | servidor HTTP/WS local | F1 |
| `tokio` 1.x | MIT | runtime async | F1 |
| `tokio-tungstenite` | MIT | WebSocket | F3 |
| `tokio-cron-scheduler` / `cron` | MIT/Apache-2.0 | scheduling | F5 |
| `@xyflow/react` | MIT | canvas de nodos (UI) | F3 |
| `serde` / `serde_json` | MIT/Apache-2.0 | (de)serialización `.lflow` | F0 |
| `minisign-verify` | MIT | verificación de firma | F6 |

## Riesgos

- **Feature-creep**: ceñirse al scope Tier 3; no reemplazar JarWinX Shell.
- **Paridad n8n**: v1.0 tendrá muchos menos nodos; gestionar expectativas en docs.
- **Sandbox JS**: superficie de seguridad sensible; auditar el aislamiento winx-jr antes de F4 GA.
