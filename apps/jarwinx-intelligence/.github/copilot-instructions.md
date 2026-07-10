# Instrucciones para agentes IA — proyecto `intelligence`

> Guía operativa para que cualquier agente IA continúe el desarrollo sin perder
> contexto. Resume las **decisiones acordadas**, las **convenciones** y los
> **errores conocidos**. Léela entera antes de tocar código.

## Documentos canónicos (orden de prioridad)

1. **[ROADMAP-INTELLIGENCE.md](../ROADMAP-INTELLIGENCE.md)** v3.2 — única fuente de
   verdad del **plan**. Incluye el «snapshot de implementación real» (§A ya hecho,
   §B pendiente, §C externo, §D orden de ataque).
2. **[PROGRESS.md](../PROGRESS.md)** — estado de hitos de un vistazo.
3. **[AGENTS.md](../AGENTS.md)** — contrato del ecosistema WinX OS JR / JarWinX
   Server: formato `.wxapp`, `wxapp.toml`, APIs `@winx/*`, modelo de seguridad.
4. **El código manda**: si la doc y el código divergen, gana el código; actualiza
   la doc (snapshot del roadmap + PROGRESS.md) al terminar.

`ROADMAP.md` (raíz) y `archive/` son **históricos**: no planificar allí.

## Qué es este proyecto

`.wxapp` de agente IA empresarial **en español** para **WinX OS JR** (fork de Bun),
con auto-extensión vía MCP dinámico y un **Núcleo Vivo** (LiveCore) autónomo
supervisado. Dos apps + SDK:

- `apps/wxapps/intelligence/` — el agente (`org.winx.intelligence`).
- `apps/jarwinx/avatar/` — avatar de presencia (`org.winx.jarwinx.avatar`).
- `sdk/packages/@winx/{web-bridge,aki,desktop,biome-config}` — SDK compartido.

## Stack y reglas duras

- **Runtime**: WinX OS JR (Bun). Binario local: `C:\Dell\Datos\node\bun.exe` (v1.3.2).
- **Lenguaje**: TypeScript `strict`, ES2022. **Prohibido `any`** → usar `unknown` +
  type guards.
- **UI**: React 18 + MUI v6. Componentes funcionales. Colores **solo** vía
  `useWinXTheme()` / tokens del tema (nunca hardcodeados).
- **Tests**: `bun test`. **Accesibilidad** con axe (WCAG 2.1 AA) obligatoria en UI.
- **Lint**: Biome (`@winx/biome-config`).
- **Privacidad**: sin telemetría, sin analytics, sin red salvo dominios declarados
  en `wxapp.toml [app.permissions] network`.
- **SPDX** en cada fichero nuevo:
  ```ts
  // SPDX-License-Identifier: MIT
  // Copyright (c) 2026 WinX Project Contributors
  ```

## ⚠️ Regla crítica: tests sin `node_modules`

`node_modules` **no está instalado**. `bun test` solo funciona si los ficheros
testeables **no importan valores** de `@winx/*`.

- ✅ `import type { X } from "@winx/web-bridge";` → el `import type` lo borra Bun.
- ❌ `import { createAkiBridge } from "@winx/aki";` (import de valor) → rompe los
  tests. Solo permitido en código **exclusivo de UI** (p. ej. `useAgent.ts`), que
  no se cubre con tests unitarios.
- Para dependencias de runtime opcionales (p. ej. `@winx/interwinx`), usar
  **import dinámico** con fallback no-op (patrón de `PresencePublisher.ts`).

## Definición de Hecho (DoD) de cada fichero nuevo

1. Tipos `strict`, sin `any`.
2. Sin imports de **valor** de `@winx/*` en lógica testeable (usar `import type`).
3. Test unitario en `__tests__/` (inyectar dependencias para testear sin red/FS).
4. Cabecera SPDX MIT.
5. `bun test` y `tsc --noEmit` en verde.
6. Actualizar el snapshot del roadmap (§A/§B) y `PROGRESS.md`.

## Modelo de seguridad (no relajar nunca)

- **Confianza por origen**: L1 = tools AKI del kernel (pre-aprobadas, sin diálogo);
  L2 = MCP externos (aprobación al añadir); L3 = MCP dinámicos (gate humano antes
  de registrar).
- **Control graduado C0–C3** (ortogonal a L1/L2/L3): C0 observación (sin
  confirmación) → C3 administración (confirmación siempre). El `LiveCore` autónomo
  se limita a **C0–C1** salvo elevación temporal aprobada por el humano.
- El autogobierno **nunca** modifica `wxapp.toml` ni se auto-concede permisos.
- Toda acción autónoma se audita con flag `initiated_by: "autonomous"`.
- Validar args con rutas anti path-traversal en L2/L3.

## Contrato de presencia (productor → consumidor)

Fuente única: `sdk/packages/@winx/web-bridge/src/presence.ts`.

- Intelligence **publica** `AgentPresenceEvent` en el canal InterWinX
  `PRESENCE_CHANNEL = "org.winx.intelligence:state.changed"` vía
  `agent/runtime/PresencePublisher.ts`.
- El avatar **se suscribe** (`apps/jarwinx/avatar/src/hooks/useAvatarState.ts`) y
  pronuncia `VoicePrompt` por TTS cuando el estado es `asking`.
- 8 estados: `idle | perceiving | thinking | working | communicating | correcting | asking | paused`.
- `asking` y `paused` son **sticky** (no auto-idle).

## Convenciones de nombres

| Concepto | Convención | Ejemplo |
| -------- | ---------- | ------- |
| Componentes React | PascalCase | `ChatView.tsx` |
| Hooks | camelCase `use*` | `useAgent.ts` |
| Tipos / interfaces | PascalCase | `AgentPresenceEvent` |
| Carpetas | kebab-case | `tools/aki/` |
| Commits | Conventional + tier | `feat(tier4/intelligence): …` |

## Próximo trabajo (orden sin ambigüedad)

Hito activo: **M1**. Crear en este orden (ver ROADMAP §D):

1. `agent/tools/Tool.ts`
2. `agent/tools/ToolRegistry.ts`
3. `agent/tools/aki/AkiToolRegistry.ts`
4. `agent/runtime/EventBus.ts`
5. `agent/runtime/Runtime.ts`
6. `agent/service.ts`

No rehacer lo de §A del snapshot (ya está y probado). `phi4/` es proyecto
**externo**: M1 puede arrancar contra `JarWinXLlmClient` (genérico
OpenAI-compatible) sin esperar al gate REQUISITO-0.

## Entorno Windows / PowerShell — gotchas

- **No usar `&&`** para encadenar (PS 5.1 no lo soporta): usar `;`.
- Tras un `bun test` (salida larga), el terminal puede devolver "no output" y el
  **primer token del siguiente comando se corrompe**. Patrón fiable:
  1. `& 'C:\Dell\Datos\node\bun.exe' test *> "$env:TEMP\out.txt"`
  2. comando flush desechable: `Write-Output flush`
  3. `Get-Content "$env:TEMP\out.txt" -Tail 8`
- Nunca encadenar `bun test | Out-String` ni pipes complejos: corrompe el buffer.
- Editar ficheros del repo desde PS con UTF-8 sin BOM
  (`[System.IO.File]::WriteAllText(p, t, (New-Object System.Text.UTF8Encoding $false))`),
  nunca `Get-Content | Set-Content -Encoding UTF8`.

## No hacer

- No crear ficheros markdown de documentación de cambios salvo petición explícita.
- No añadir telemetría, analytics ni llamadas a red no declaradas.
- No usar componentes de clase React ni `elevation > 0` por defecto en `Paper`.
- No introducir imports de valor `@winx/*` en lógica con tests.
- No bajar la cobertura ni dejar `bun test` / `tsc` en rojo.
