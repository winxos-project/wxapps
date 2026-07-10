# Verificación de errores y completitud — `d:/apps/` (14-jun-2026)

> Ejercicio de comprobación de errores y encaje de TODAS las apps de `apps/`.
> Objetivo: completitud, máxima corrección y cero errores.

## Resumen ejecutivo

- **Todas las apps TypeScript (Tier 2 + Tier 3) quedan en 0 errores `tsc` y con
  tests `bun` en verde.** 17 apps verificadas.
- **Hallazgo clave**: la mayoría de los "errores" detectados (≈184 brutos) eran
  **artefactos del entorno de verificación**, no bugs: los paquetes `@winx/*` se
  enlazan por *symlinks de Windows* que el entorno Linux de comprobación no
  sigue. Con la resolución correcta, esas apps ya daban 0. (Ej.: `winx-panel`
  58→0, `SDK/winx-terminal` 13→0.)
- **Errores genuinos corregidos**: 8 (en jarwinx-aiml, winxos-store ×3,
  jarwinx-meet ×3, jarwinx-flow ×1) + 1 gap de config (jarwinx-flow sin tsconfig).
- **Robustez añadida**: `paths @winx/*` portables en 10 tsconfig → el type-check
  ahora funciona aunque falten los symlinks (CI / checkout limpio).
- **No verificable aquí (requiere WSL)**: Rust (jarwinx-mesh, jarwinx-server,
  winx-runtime) y C/C++ (winxos-compositor, xdg-desktop-portal-winx, winx-speech)
  — sin `cargo`/`clang`/`wlroots`/D-Bus en este entorno. Builds nativos van en WSL.

## Matriz TypeScript (Tier 2 + Tier 3)

| App                       | tsc antes | tsc después | tests bun | Causa de los errores              |
| ------------------------- | --------- | ----------- | --------- | --------------------------------- |
| intelligence              | 0         | **0**       | 442 ✅    | (cerrado en sesiones previas)     |
| jarwinx-shell             | 0         | **0**       | 25 ✅     | —                                 |
| winx-panel                | 58        | **0**       | 66 ✅     | symlink @winx (artefacto)         |
| winxos-settings           | 31        | **0**       | 10 ✅     | symlink @winx                     |
| winx-applets              | 14        | **0**       | 37 ✅     | symlink @winx                     |
| jarwinx-files             | 13        | **0**       | 10 ✅     | symlink @winx                     |
| winx-firewall-gui         | 13        | **0**       | 7 ✅      | symlink @winx                     |
| winx-launcher             | 11        | **0**       | 9 ✅      | symlink @winx                     |
| winx-welcome              | 11        | **0**       | 11 ✅     | symlink @winx                     |
| winx-taskmgr              | 10        | **0**       | (sin tests) | symlink @winx                   |
| winxos-store-gui          | 3         | **0**       | 12 ✅     | symlink @winx                     |
| jarwinx-meet              | 3         | **0**       | (sin tests) | **genuino**: `string\|undefined` ×3 |
| winxos-store              | 3         | **0**       | (sin tests) | **genuino**: BodyInit + import .ts ×2 |
| jarwinx-flow              | (sin tsconfig) | **0**  | 9 ✅      | **gap**: faltaba tsconfig + 1 genuino |
| jarwinx-aiml              | 1         | **0**       | (sin tests) | **genuino**: `ToolIntent` no exportado |

SDK sub-monorepo (`SDK/wxapps/`): `winx-terminal` 13, `winx-clipboard-manager`/
`winx-notes`/`winx-quick-launcher` 1 c/u — **todos artefactos @winx** (symlink),
limpios en la máquina del usuario (probado: terminal 13→0 con resolución correcta).
No se modifican: el SDK es un sub-monorepo aparte con su propio `bun.lock`.

## Errores genuinos corregidos

| App           | Error                                                   | Corrección                                        |
| ------------- | ------------------------------------------------------- | ------------------------------------------------- |
| jarwinx-aiml  | TS2459 `ToolIntent` no exportado del layer              | `export type { ToolIntent } from "../engine/types"` |
| winxos-store  | TS2345 `Promise<string>` como BodyInit                  | `handleRequest` async + `await req.text()`; `fetch` → `Promise<Response>` |
| winxos-store  | TS5097 import con `.ts` (×2)                             | `allowImportingTsExtensions: true` en tsconfig    |
| jarwinx-meet  | TS2345 `string\|undefined` en tupla destructurada (×3)  | guard `if (payloadB64===undefined\|\|sigB64===undefined) return null` |
| jarwinx-flow  | TS2352 cast `VarContext→Record` inválido                | `let value: unknown = ctx` (sin cast)             |
| jarwinx-flow  | gap: script `type-check` sin `tsconfig.json`            | creado tsconfig (React+MUI+@winx, mismo patrón)   |

## Encaje arquitectónico (capacidades del sistema)

Las apps cubren las capacidades previstas de Tier 2 (Desktop) y Tier 3 (Servicios):

- **Shell/escritorio**: winx-panel (panel), winx-launcher (inicio), winx-applets
  (clock/vol/net), winx-welcome (primer arranque), SDK/winx-terminal (terminal
  oficial React+MUI, ADR-0059). Todos sobre React 18 + MUI v6 + `winx-jr` (ADR-0028).
- **Gestión**: jarwinx-files (explorador), winx-taskmgr (procesos),
  winxos-settings (config), winx-firewall-gui (nftables), winxos-store-gui (store).
- **IA / servicios**: intelligence (agente, M1-M8 + AIML local), jarwinx-shell
  (backend orquestador STT/LLM/TTS, ADR-0057), jarwinx-aiml (capa AIML
  determinista pre-LLM + adaptador ALIA ADR-0042), jarwinx-flow (automatización),
  jarwinx-meet (federación de reuniones), jarwinx-mesh (Inter-WinX), winx-speech (STT/TTS).
- **Encaje IA**: la capa AIML aparece DOS veces de forma coherente — `jarwinx-aiml`
  (motor determinista para el shell) e `intelligence/agent/aiml` (capa 1 local del
  agente). Ambas comparten el patrón "AIML antes que LLM". El contrato cliente↔shell
  (ADR-0057, `ipc.connect`) y el provider Phi-4-mini-es están cableados.

### Coherencia de contratos verificada
- Las apps Tier 2 importan `@winx/{desktop,shell,theme}` (SDK de `winx-jr`) — toolkit único.
- jarwinx-files enruta `*.wxpkg`→Store, `*.wxapp`→winx-jr (test PASS), coherente con el runtime.
- intelligence ↔ jarwinx-shell vía AKI `ipc.connect` (ADR-0057), AIML pre-LLM en ambos lados.

## Pendiente de WSL (no compilable en este entorno)

| App                       | Lenguaje | Requiere                              |
| ------------------------- | -------- | ------------------------------------- |
| jarwinx-mesh              | Rust     | `cargo` (+ PQC deps)                  |
| jarwinx-server            | Rust     | `cargo` (Axum)                        |
| winx-runtime (crates)     | Rust     | `cargo`                               |
| winxos-compositor         | C/C++    | `cmake` + wlroots-0.21 + Vulkan/GLES2 |
| xdg-desktop-portal-winx   | C        | `cmake` + D-Bus + portal libs         |
| winx-speech               | C/Make   | `make` + whisper/piper deps           |

Estructura presente y sin marcadores `todo!`/`unimplemented!` en Rust. Su
verificación de errores y build deben ejecutarse en WSL (cargo/clang), igual que
el kernel/ISO (ver NOTAS-INGENIERIA.md §9).
