# SDK/ — WinX Application Development Kit

> Punto de entrada **único** para desarrolladores humanos e IA que quieran construir aplicaciones `.wxapp` para **WinX** sobre `winx-jr` (fork de Bun) con **React 18 + Material UI v6** y la iconografía oficial **Font Awesome 7** del sistema.
>
> **Estado**: scaffolding preliminar (v0.1) — los paquetes `@winx/*` aquí son **esqueletos TypeScript** con tipos públicos y stubs. La implementación nativa vive en `kernel/` (AKI) + `subsystems/` (winx-jr runtime) y se conecta por IPC/FFI en el equipo destino. Estos stubs permiten autocompletado, tipado estricto, tests con mocks y CI desde el día uno.

---

## 1. ¿Para quién es este SDK?

| Perfil | Por dónde empezar |
| --- | --- |
| Dev nuevo en WinX | [GETTING_STARTED.md](GETTING_STARTED.md) → copia [templates/desktop-app](templates/desktop-app/) |
| Dev migrando React.js | Guía oficial: [docs/manuals/developer/wxapp_Developer_Guide.md §6](../docs/manuals/developer/wxapp_Developer_Guide.md) |
| Agente IA generando apps | [AGENTS.md](AGENTS.md) — instrucciones, restricciones y ejemplos canónicos |
| Contribuidor al SDK | [packages/README.md](packages/README.md) + [.github/PROJECT-GUIDELINES.md](../.github/PROJECT-GUIDELINES.md) §3 |

---

## 2. Documentación canónica (fuentes de verdad)

Este SDK **no duplica** documentación. Las fuentes autoritativas son:

| Tema | Documento canónico |
| --- | --- |
| Guía completa del desarrollador `.wxapp` (≈1500 líneas) | [docs/manuals/developer/wxapp_Developer_Guide.md](../docs/manuals/developer/wxapp_Developer_Guide.md) |
| Runtime `winx-jr` (Bun fork) + formato `.wxapp` | [docs/03_Desktop_y_Servicios.md §11](../docs/03_Desktop_y_Servicios.md) |
| Catálogo canónico de componentes y SDKs | [docs/10_Catalogo_Servicios.md](../docs/10_Catalogo_Servicios.md) |
| Iconografía (Font Awesome 7 — uso, licencia, `winx-icon://`) | [docs/FONTAWESOME-Icons.md](../docs/FONTAWESOME-Icons.md) |
| Temas y design tokens | [docs/WinX_themes.md](../docs/WinX_themes.md) |
| Publicación en el Store (`.wxpkg`, firma minisign) | [docs/07_WinX_StoreAndUpdate.md](../docs/07_WinX_StoreAndUpdate.md) |
| JarWinX Server (modo web) | [docs/09_JarWinX_Server.md](../docs/09_JarWinX_Server.md) |
| AKI / MCP broker (cómo el sistema expone tools al runtime) | [docs/01_Arquitectura_Kernel.md](../docs/01_Arquitectura_Kernel.md) + ADR-0005 |
| InterWinX (IPC entre apps) | [docs/08_InterWinX_com.md](../docs/08_InterWinX_com.md) |

Los archivos en [SDK/docs/](docs/) son **resúmenes operativos** orientados a la acción inmediata (1-3 páginas), con enlaces a los canónicos para profundizar.

---

## 3. Estructura

```
SDK/
├── README.md                      ← este archivo
├── GETTING_STARTED.md             ← quickstart paso a paso (15 min)
├── AGENTS.md                      ← instrucciones para agentes IA
├── CHANGELOG.md                   ← histórico de versiones del SDK
│
├── docs/                          ← resúmenes operativos
│   ├── 01-architecture.md         ← cómo encaja .wxapp en WinX
│   ├── 02-sdk-reference.md        ← índice de APIs @winx/*
│   ├── 03-design-language.md      ← MUI theming + Fluent + iconos
│   ├── 04-icons.md                ← winx-icon:// y <FaIcon />
│   ├── 05-manifest.md             ← manifest.winx.toml
│   ├── 06-entitlements.md         ← permisos MCP y firewall
│   ├── 07-publishing.md           ← .wxpkg, firma, Store
│   └── 08-testing.md              ← unit + visual + QEMU
│
├── templates/                     ← plantillas listas para `cp -r`
│   ├── README.md
│   ├── desktop-app/               ← app de escritorio React+MUI completa
│   ├── applet/                    ← applet para WinX Settings
│   ├── mcp-tool/                  ← tool MCP custom que tu app expone
│   └── ai-assistant-app/          ← app con ai.chat streaming + voz
│
├── examples/                      ← apps end-to-end compilables
│   ├── README.md
│   ├── hello-world/               ← mínimo viable (≈30 LOC)
│   ├── notes/                     ← fs.* + registry + notifications
│   └── ai-summarizer/             ← ai.chat + speech.synthesize
│
├── packages/                      ← stubs TypeScript del SDK
│   ├── README.md
│   ├── @winx/
│   │   ├── desktop/               ← Window, Menu, Tray, Dialog, Clipboard, Shell
│   │   ├── aki/                   ← cliente MCP (42 tools) + useAKI()
│   │   ├── registry/              ← NT Registry tipado
│   │   ├── ui/                    ← MUI extensions: WinXThemeProvider, TitleBar, Acrylic…
│   │   ├── icons/                 ← <FaIcon name="folder" /> + winx-icon://
│   │   ├── speech/                ← STT/TTS (Tier 3)
│   │   └── web-bridge/            ← dual native/web (JarWinX Server)
│   └── winx-af/                   ← meta-paquete: re-exporta todos los @winx/*
│
└── tools/                         ← utilidades dev
    ├── create-winx-app/           ← scaffolder CLI (consumido por `bun create winx-app`)
    └── winx-check-deps/           ← valida package.json contra restricciones WinX
```

> **Relación con el repo final**: la guía del desarrollador ([wxapp_Developer_Guide.md §12.3](../docs/manuals/developer/wxapp_Developer_Guide.md)) describe la ubicación productiva como `apps/sdk/packages/@winx/*`. Esta carpeta `SDK/` es el **scaffolding canónico** mientras `apps/` no existe en el repo; al crearse `apps/` se moverá vía rename git preservando historia (ver `CHANGELOG.md`).

---

## 4. Stack oficial (no negociable)

| Capa | Tecnología | Versión | Licencia | Ref |
| --- | --- | --- | --- | --- |
| Runtime | `winx-jr` (fork Bun) | ≥ 1.1 | MIT | [03 §11](../docs/03_Desktop_y_Servicios.md) |
| Engine JS | JavaScriptCore | LGPL 2.1 (dyn-link) | LGPL 2.1 | [03 §11.4](../docs/03_Desktop_y_Servicios.md) |
| Framework UI | `react` + `react-dom` | ^18 | MIT | [03 §11.2](../docs/03_Desktop_y_Servicios.md) |
| Design system | `@mui/material` v6 | ^6 | MIT | idem |
| CSS-in-JS | `@emotion/react` + `@emotion/styled` | ^11 | MIT | idem |
| Iconografía | Font Awesome 7 Free (SVG) | 7.2.0 | CC BY 4.0 | [FONTAWESOME-Icons.md](../docs/FONTAWESOME-Icons.md) |
| Lenguaje | TypeScript `strict` | ^5 | Apache-2.0 | — |
| Linter/formatter | `@winx/biome-config` (Biome) | — | MIT | — |
| Test runner | `bun:test` | (built-in) | MIT | — |
| Theming | `@winx/ui` `WinXThemeProvider` | — | MIT | [WinX_themes.md](../docs/WinX_themes.md) |

**Frameworks excluidos sin ADR**: Vue, Svelte, Angular, Solid, Lit, Next.js, Remix, Electron, Tauri.
**Iconografías excluidas**: Material Symbols, Heroicons, Lucide, brand logos (incluso Font Awesome `brands/*`).

---

## 5. Empezar en 60 segundos

```bash
# Desde la raíz del repo, dentro de WSL2 Ubuntu 24.04
cd SDK
bun install                                # instala stubs + dev deps
cp -r templates/desktop-app /tmp/mi-app    # copia plantilla
cd /tmp/mi-app && bun install
bun run dev                                # http://localhost:3000 (AKI mock)
```

Tutorial completo: [GETTING_STARTED.md](GETTING_STARTED.md).

---

## 6. Garantías de tipos (importante para IAs)

Los paquetes en [packages/@winx/*](packages/) exponen **tipos públicos completos** aunque la implementación sea un stub que llama a `aki.call(...)`. Esto significa:

- `tsc --strict` te dará errores reales sobre el contrato (nombres de tools, shape de args, return types).
- Un agente IA puede leer `packages/@winx/aki/src/tools.d.ts` y conocer las 42 tools MCP disponibles (40 v1.0 + `clipboard.read/write`) sin alucinar.
- Los mocks de test (`@winx/aki/testing`) ya están tipados igual que la API real.

Si necesitas saber qué APIs existen, mira primero [packages/@winx/aki/src/tools.d.ts](packages/@winx/aki/src/tools.d.ts) antes de inventar.

---

## 7. Reglas de oro (resumen de PROJECT-GUIDELINES.md §2 y §5)

1. **Privacidad**: cero telemetría, cero llamadas a servicios cloud (Google, MS, OpenAI, Anthropic). IA local vía `aki.call("ai.chat", ...)`.
2. **Multi-arch**: toda `.wxapp` se compila a **x86_64 y aarch64**. CI bloquea PRs que no lo hagan.
3. **Mínimo privilegio**: declara en `manifest.winx.toml [entitlements]` solo las tools que realmente uses.
4. **Iconografía**: solo Font Awesome 7 Free vía `<FaIcon name="..." />` o `winx-icon://`. Nunca embeber SVGs propios para algo que ya exista en el catálogo (ver [04-icons.md](docs/04-icons.md)).
5. **Theming**: nunca hardcodear colores. Usar siempre `theme.palette.*` y `WinXThemeProvider`.
6. **Naming**: kebab-case en binarios/paquetes (`mi-app`), PascalCase en UI/docs (`Mi App`). Ver PROJECT-GUIDELINES.md §3.5.

---

## 8. Soporte

| Tipo | Canal |
| --- | --- |
| Bug en el SDK | GitHub Issues — label `sdk` |
| Propuesta de feature | Issue con label `sdk` + `enhancement` → ADR en `docs/decisions/` |
| Pregunta de desarrollo | Discord WinX `#developers` (cuando exista) |
| Seguridad | security@winx (no abrir issue público) |

---

**Última actualización**: 26 de mayo de 2026
**Versión SDK**: 0.1.0-scaffold
**Tier afectado**: Tier 2 (apps GUI) + Tier 3 (winx-jr runtime)
