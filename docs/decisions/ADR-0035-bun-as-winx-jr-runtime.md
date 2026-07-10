# ADR-0035: Bun (forkeado como `winx-jr`) como runtime JS/TS oficial, con JavaScriptCore enlazado dinámicamente

- **Estado**: aceptado
- **Tier afectado**: 3 (servicios) + transversal (SDK apps `.wxapp`)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [03_Desktop_y_Servicios.md §11](../03_Desktop_y_Servicios.md), [06_Fuentes_OSS.md](../06_Fuentes_OSS.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md)

---

## Contexto

WinX necesita un runtime para aplicaciones de usuario final modernas que cumpla:

1. **DX excelente**: TypeScript nativo, hot reload, npm ecosystem, tooling integrado.
2. **Rendimiento**: comparable o superior a Node.js / Electron.
3. **Single-file deploy**: las apps `.wxapp` deben ser binarios auto-contenidos.
4. **Multi-arquitectura**: target nativo x86-64 + aarch64.
5. **OSS auditable**, sin telemetría.
6. **Licencias compatibles** con redistribución MIT del SO (ver [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md)).

Opciones evaluadas:

- **A. Electron.** Descartado: ~100 MB por app, Chromium completo, ecosystem dominante en spyware-by-default, telemetría difícil de extirpar, no se alinea con privacidad.
- **B. Node.js.** Maduro pero sin single-file nativo (pkg/nexe son hacks), sin TS nativo, V8 con BSD-3 OK pero peso similar a Bun sin sus ventajas.
- **C. Deno.** TS nativo, single-file (`deno compile`), V8. Bueno técnicamente pero deno-deploy-leaning y npm-compat parcial.
- **D. Tauri (web view + Rust).** Excelente para apps GUI pequeñas pero exige WebView del sistema (no controlamos), no resuelve runtime IA-friendly server-side.
- **E. Bun.** Single-binary, TS nativo, npm-compat ≥95%, JavaScriptCore (LGPL 2.1), Rust+Zig+C++, MIT, sin telemetría intrusiva, `bun build --compile --target=...` produce binario single-file. **Elegida**.

## Decisión

### 1. Runtime oficial: `winx-jr` (WinX JS Runtime), fork de **Bun**

- Upstream: [oven-sh/bun](https://github.com/oven-sh/bun) (MIT).
- Repo WinX: `apps/winx-jr/` con `upstream/` como submódulo y `patches/` para divergencias.
- Versión MSRV: tracking de la última estable Bun, con freezing antes de cada release WinX.

### 2. Engine JS: **JavaScriptCore** (no V8)

- JavaScriptCore (LGPL 2.1) es el engine embebido por Bun upstream.
- **Enlazado dinámico obligatorio** (cláusula LGPL): JSC se distribuye como `libjsc.so` separada en su propio `.wxpkg`.
- Justificación licencia: enlace dinámico permite que el binario `winx-jr` y las apps `.wxapp` sigan siendo MIT-friendly sin contaminar con LGPL.

### 3. Composición de lenguajes (alineado con upstream)

| Lenguaje | % aprox del runtime | Uso |
| --- | --- | --- |
| Rust | 46.5% | core runtime, FFI, networking |
| Zig | 32.3% | hot paths, parsers, bundler |
| C++ | 13.2% | bindings JSC, compat layer |

Toolchain: `cargo` + `zig 0.13` + `llvm-mingw` (para PE targets).

### 4. Targets de compilación

```
bun build --compile --target=winx-x86_64   miapp.ts
bun build --compile --target=winx-aarch64  miapp.ts
```

Targets cross-arch + cross-PE (Win32 nativo):

```
winx-x86_64
winx-aarch64
winx-x86_64-pe       # app Win32 nativa WinX
winx-aarch64-pe
```

Patches: `apps/winx-jr/patches/0002-winx-targets.patch`.

### 5. Formato `.wxapp`

Single-file generado por `bun build --compile`:

```
miapp.wxapp                     # binario único auto-contenido
├── runtime Bun embebido
├── JavaScriptCore (link dinámico)
├── código JS/TS + assets
└── manifest WinX (entitlements, MCP tools requeridos)
```

### 6. SDK: WinX-AF (Application Framework)

Plantillas oficiales bajo `apps/winx-jr/sdk/templates/`:

- `bun create winx-app <nombre>` — bootstrap app desktop.
- `bun create winx-applet <nombre>` — applet en Settings.
- `bun create winx-mcp-tool <nombre>` — herramienta MCP custom.

Bindings TypeScript de primer nivel:

```ts
import { Window, Menu, Tray } from "@winxos/desktop";
import { Registry } from "@winxos/registry";
import { Aki } from "@winxos/aki";            // cliente MCP
import { Speech } from "@winxos/speech";
import { Pkg } from "@winxos/pkg";
import { Mesh } from "@winxos/mesh";          // opcional, requiere jarwinx-mesh instalado
```

### 7. Privacidad

- Build con `WINX_TELEMETRY=OFF` (ver [ADR-0003](ADR-0003-privacy-by-design.md)).
- Parche `patches/0004-disable-bun-analytics.patch` (si upstream introduce analytics opt-out, lo extirpamos).
- npm registry por defecto: público (registry.npmjs.org) sin envío de identificadores de cliente; el usuario puede apuntar a un mirror local.

## Alternativas consideradas

### Alternativa A — Electron
- Pros: ecosistema enorme; VS Code, Slack, etc., son ejemplos de éxito.
- Contras: ~100 MB de Chromium por app; telemetría difícil de extirpar; privacidad deficiente; incompatible con el posicionamiento anti-bloat de WinX.
- **Descartada**: incompatible con ADR-0003 y con el objetivo de apps ligeras.

### Alternativa B — Node.js + pkg/nexe
- Pros: ecosistema npm maduro; muy conocido.
- Contras: single-file son hacks frágiles; sin TypeScript nativo; peso similar a Bun sin sus ventajas de rendimiento; `pkg` y `nexe` no reciben el mismo nivel de mantenimiento.
- **Descartada**: Bun resuelve todos los puntos débiles de Node con el mismo ecosistema.

### Alternativa C — Deno
- Pros: TypeScript nativo; `deno compile` para single-file; V8; seguridad por defecto.
- Contras: npm compat parcial (~80%); orientado hacia deno-deploy (servicio cloud); V8 es más grande que JSC para el caso desktop; menos IDEs lo soportan nativamente.
- **Descartada**: compatibilidad npm insuficiente para el ecosistema de apps de escritorio.

### Alternativa D — Tauri (Rust + WebView del sistema)
- Pros: apps muy ligeras; Rust seguro; excelente para GUIs simples.
- Contras: exige WebView del sistema (no controlamos la versión de WebKit2GTK en WinX); no resuelve el runtime server-side de apps más complejas; no TypeScript como first-class.
- **Descartada**: dependencia de WebView del sistema es frágil; no cubre todos los casos de uso de las apps WinX.

## Consecuencias

### Positivas

- DX muy superior a Electron/Node para apps de escritorio modernas.
- Apps `.wxapp` distribuibles como single-file de pocos MB (no ~100 MB Chromium).
- TypeScript first-class, ecosystem npm completo.
- Mismo runtime para desktop apps, MCP tools y CLI tooling.

### Negativas / riesgos

- JSC LGPL exige enlace dinámico → un `.wxpkg` adicional (`libjsc`) en la ISO base. Aceptable.
- Bun aún tiene aristas en algunos APIs Node; mitigado por su rápida velocidad de desarrollo.
- Mantenimiento del fork: tracking de upstream cada N semanas. Documentar deltas en `patches/`.

### Acciones derivadas

- [ ] Crear `apps/winx-jr/patches/0001-winx-targets.patch` para targets cross-arch + cross-PE.
- [ ] Crear `apps/winx-jr/patches/0002-disable-bun-analytics.patch` (si upstream introduce analytics).
- [ ] Publicar `libjsc.wxpkg` en el repo de paquetes local.
- [ ] Implementar templates SDK: `winx-app`, `winx-applet`, `winx-mcp-tool`.
- [ ] Documentar bindings `@winxos/desktop`, `@winxos/aki`, `@winxos/registry` en `docs/manuals/developer/`.

## Verificación

- `winx-jr --version` reporta la versión Bun base y la versión del fork WinX.
- `bun build --compile --target=winx-x86_64 hello.ts` produce un binario ELF x86-64 ejecutable.
- `bun build --compile --target=winx-aarch64 hello.ts` produce un binario ELF aarch64 ejecutable.
- `ldd winx-jr | grep libjsc` confirma enlace dinámico (no estático) de JavaScriptCore.
- `WINX_TELEMETRY=OFF bun run hello.ts` — sin tráfico de red a dominios externos (verificado con tcpdump).

## Referencias

- [03_Desktop_y_Servicios.md §11](../03_Desktop_y_Servicios.md) — winx-jr detallado.
- [06_Fuentes_OSS.md](../06_Fuentes_OSS.md) — JSC LGPL 2.1, Bun MIT.
- [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md) — política de licencias.
