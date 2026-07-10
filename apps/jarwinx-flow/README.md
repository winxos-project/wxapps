<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# JarWinX Flow

> Motor de automatización **No-Code** nativo de WinX (Tier 3). MIT, sin
> dependencias externas, integrado con AKI/MCP. Inspirado conceptualmente en
> n8n pero implementado desde cero. Ver [ADR-0027](../../docs/decisions/ADR-0027-jarwinx-flow-nocode-engine.md).

## Componentes

| Componente | Tier | Lenguaje | Rol |
| ---------- | ---- | -------- | --- |
| `jarwinx-flowd` | 3 | Rust + Axum + Tokio | Daemon de ejecución de flujos (WS/REST en localhost) |
| `jarwinx-flow-ui` | 3 | React 18 + MUI v6 (winx-jr) | Editor visual de nodos (`.wxapp`) |
| Formato `.lflow` | — | JSON firmado minisign | Flujos portables, reproducibles, auditables |

## Arquitectura

```
┌──────────────────────────────────┐
│   JarWinX Flow UI  (.wxapp)        │  React + MUI · @xyflow/react
└──────────────────┬───────────────┘
                   │ WS/REST localhost (contrato openapi/flow.v0.yaml)
┌──────────────────▼───────────────┐
│   jarwinx-flowd  (Rust daemon)     │  Tier 3 · systemd unit opt-in (lazy)
└──────────────────┬───────────────┘
                   │ UNIX socket /run/winx/aki.sock (MCP)
┌──────────────────▼───────────────┐
│   AKI / MCP Broker  (Tier 0)     │
└──────────────────────────────────┘
```

## Restricciones de tier (no negociables)

- `jarwinx-flowd` **no bloquea boot** (arranque lazy, opt-in vía `systemctl`).
- Nodos `HTTP Request` respetan la whitelist del Privacy Firewall.
- Nodos con acceso a hardware requieren permiso en WinX Settings → IA/MCP.
- El sandbox `Code (JS)` usa el aislamiento de winx-jr; sin acceso directo al sistema.
- `jarwinx-flow-ui` solo habla con `jarwinx-flowd` por **localhost**; cero egress.

## Estado

🟢 **Motor de flujos y editor implementados (TypeScript, in-process).** El `.wxapp`
ejecuta recetas paso a paso mediante el motor `src/engine/` (`FlowEngine` +
`ActionRunner` + `EventBus` + `VarContext` + `SpeechInput`), con un editor basado
en lista, recetas de ejemplo y ejecución con progreso en vivo. El daemon Rust
`jarwinx-flowd` (WS/REST) y las fases **F1–F7** del ROADMAP (sandbox `Code(JS)`,
scheduling, `HTTP Request` con whitelist, firma `.lflow`) siguen pendientes.

Ver [ROADMAP.md](ROADMAP.md).

Artefactos de contrato ya definidos en este directorio:

- [`schemas/lflow.schema.json`](schemas/lflow.schema.json) — esquema JSON draft-07 del formato `.lflow`.
- [`openapi/flow.v0.yaml`](openapi/flow.v0.yaml) — contrato REST/WS de `jarwinx-flowd` v0.

## Estructura

Layout real (el `.wxapp` con motor TS in-process; el daemon Rust `flowd/` aún no existe):

```
apps/jarwinx-flow/
├── README.md                 # este archivo
├── ROADMAP.md                # plan por fases
├── package.json · tsconfig.json · vite.config.ts · index.html
├── schemas/lflow.schema.json # formato de flujo (contrato)
├── openapi/flow.v0.yaml      # contrato daemon v0
├── examples/                 # recetas de ejemplo
├── src/
│   ├── main.tsx              # entry .wxapp
│   ├── App.tsx               # UI: editor de recetas (lista) + ejecución
│   ├── types.ts              # modelo Recipe / RecipeRun
│   └── engine/               # FlowEngine · ActionRunner · EventBus · VarContext · SpeechInput
└── tests/                    # speech-input.test.ts, …
```

> Pendiente (ROADMAP): daemon Rust `jarwinx-flowd` (Axum/Tokio) y editor visual de nodos.
