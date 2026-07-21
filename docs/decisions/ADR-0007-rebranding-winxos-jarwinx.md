# ADR-0007: Rebranding a "WinX OS" y "JarWinX" + nuevos dominios públicos

- **Estado**: aceptado
- **Tier afectado**: 0, 1, 2, 3, 4, infra
- **Autores**: @core-team
- **Fecha**: 2026-05-26
- **Consolida** (decisiones previas integradas en su totalidad en este ADR; sus archivos independientes han sido retirados):
  - ADR de naming y marca (n.º 0011 antiguo) — convención de marcas y eliminación de nombres de terceros.
  - ADR de identidad IA y wake word (n.º 0012 antiguo) — nombre de la IA, wake word, regla de prefijo y esquema de sockets/namespaces.
  - Ver «Reglas consolidadas de naming e identidad IA» al final, con los términos ya rebrandeados (`lumex-` → `jarwinx-`).

## Contexto

Los nombres originales del proyecto presentan **dos riesgos legales y de marca** que se han confirmado tras revisión preliminar:

1. **"WinX"** (a secas) colisiona con productos y marcas registradas previas (entre otras, un reproductor multimedia comercial y varias utilidades Windows preexistentes). Aunque el sufijo `-OS` reduce la colisión, "WinX" usado standalone como nombre de sistema operativo no es defendible.
2. **"LumeX"** colisiona con marcas registradas activas en categorías cercanas (iluminación inteligente, electrónica de consumo, healthtech). Mantenerla impediría el registro en EUIPO/USPTO.

Adicionalmente:

- El dominio `winx.org` no está disponible bajo control del proyecto, y `winx.com` está registrado por terceros.
- El proyecto ha asegurado **`winxos.eu`** (sistema operativo) y **`jarwinx.com`** (asistente IA y catálogo de modelos) como dominios definitivos.

Cuando se redactaron los ADR previos de naming (0011) e identidad IA (0012) estos riesgos no estaban evaluados. Hoy bloquean el roadmap de release pública (v0.1 ISO firmada con marca pública). Este ADR los **consolida y los deja sin efecto como documentos separados**.

## Decisión

Se renombra la marca del sistema operativo a **WinX OS** y la marca paraguas de los servicios Tier 3 conversacionales/IA/colaboración a **JarWinX**. El alcance es **mixto** (no se rompe ABI ni identificadores que ya son contratos congelados):

### 1. Marca del sistema operativo: `WinX` → `WinX OS`

| Forma canónica | Valor nuevo | Aplicado a |
| --- | --- | --- |
| PascalCase (UI, docs, marketing) | **WinX OS** (con espacio) | Documentación, splash, About, README, títulos |
| kebab-case (CLI/binarios/units **OS-tier**) | **winxos** | `winxos-init`, `winxos-pkg`, `winxos-installer`, `winxos-services`, `winxos-compositor`, `winxos-settings`, `winxos-store` (cliente), `winxos-update` (cliente) |
| snake_case (identificadores nuevos en código nuevo) | **winxos** | `winxos_pm`, `winxos_init_main` |
| Dominio raíz | **winxos.eu** | Documentación, manifests, código |

**Se mantiene `winx`/`winx-` (sin sufijo OS) cuando corresponde a:**

- Subsistema NT: `WinX-NT`, `winx-nt`, `kernel/winx-nt/`, `winx_nt::*` namespaces. Es nombre propio del subsistema, no marca.
- SDK de aplicaciones: `@winxos/*` (aki, ui, icons, desktop, registry, speech, web-bridge), `winx-af`, `winx-jr` (runtime Bun fork del SDK). Conforman la familia SDK consumida por terceros y romperla causaría daño desproporcionado.
- Triplets de toolchain ABI: `winx-x86_64`, `winx-aarch64`. Cambiarlos rompería todos los manifests `.wxapp` ya escritos.
- Formatos de archivo: `.wxapp`, `.wxpkg`, `.wxsi`. Son extensiones registradas en MIME del sistema.
- Reverse-DNS de aplicaciones: `org.winx.*` (apps oficiales) y `com.winxapps.*` (apps de terceros bajo el dominio Store oficial). Son IDs estables y forman parte del contrato del Store.
- Directorios `kernel/winx-nt/`, `kernel/linux-fork/arch/*/winx/`, `kernel/linux-fork/drivers/winx/`. Pertenecen al subsistema NT y al fork del kernel; el sufijo `winx` aquí es marcador técnico, no marca.
- Repos hermanos `winx-store-server`, `winx-update-server` (infra backend): mantienen nombre interno; el branding visible al usuario sale por `store.winxos.eu` y `update.winxos.eu`.

### 2. Marca paraguas conversacional: `LumeX` → `JarWinX`

JarWinX se convierte en **sub-marca paraguas** para los servicios Tier 3 con sesgo IA y colaboración. Todos los componentes que llevaban prefijo `lumex-*` se renombran:

| Origen | Destino | Categoría |
| --- | --- | --- |
| LumeX Shell | **JarWinX Shell** | asistente IA conversacional (canónico) |
| `lumex-shell` (binario) | `jarwinx-shell` | |
| `lumexd` (daemon) | `jarwinxd` | |
| LumeX Meet | **JarWinX Meet** | videoconferencia P2P |
| `lumex-meet`, `lumex-meetd` | `jarwinx-meet`, `jarwinx-meetd` | |
| LumeX Server | **JarWinX Server** | acceso remoto al escritorio vía navegador |
| `lumex-server` | `jarwinx-server` | |
| LumeX Mesh | **JarWinX Mesh** (ADR-0038) | discovery P2P |
| `lumex-mesh` | `jarwinx-mesh` | |
| LumeX Flow | **JarWinX Flow** (ADR-0036) | motor no-code |
| `lumex-flow` | `jarwinx-flow` | |
| Wake word "Lumex" (ex ADR de identidad IA, 0012) | **"JarWinX"** | reconocimiento de voz |
| `lumex.local` / `lumex.system` (host names) | `jarwinx.local` / `jarwinx.system` | |
| Tema addon `lumex-matrix` | `jarwinx-matrix` | |
| Tema addon `lumex-neon` | `jarwinx-neon` | |

### 3. URLs públicas

| URL antigua | URL nueva | Uso |
| --- | --- | --- |
| `winx.org` | **`winxos.eu`** | landing del SO |
| `store.winx.org` | **`store.winxos.eu`** | API y frontend Store |
| `update.winx.org` | **`update.winxos.eu`** | API System Update |
| `cdn.winx.org` | **`cdn.winxos.eu`** | binarios `.wxpkg` y `wxsi` |
| `keys.winx.org` | **`keys.winxos.eu`** | claves públicas minisign |
| `meet.winx.org` | **`meet.winxos.eu`** | salas JarWinX Meet |
| `lumex.winx.org` | **`remote.winxos.eu`** | landing JarWinX Server (acceso remoto) |
| _(nuevo)_ | **`jarwinx.com`** | landing producto IA |
| _(nuevo)_ | **`models.jarwinx.com`** | catálogo de modelos LLM descargables |
| _(nuevo)_ | **`docs.winxos.eu`** | mdbook con documentación pública |

Todas las URLs `jarwinx.com` son **solo marketing/producto IA + catálogo de modelos**. Cualquier endpoint técnico operativo del sistema (Store, Update, claves, Meet, Server, CDN) vive bajo **`*.winxos.eu`** para coherencia operativa y un único dominio que el firewall debe permitir.

### 4. Email y contacto

- `dev@winx.org` → `dev@winxos.eu`
- `security@winx` (placeholder) → `security@winxos.eu`
- `legal@winx.org` → `legal@winxos.eu`
- `hello@jarwinx.com` para consultas comerciales sobre la IA

### 5. Nombre legal del proyecto

- `WinX Project Contributors` → **`WinX OS Project Contributors`** (todas las cabeceras SPDX nuevas)
- Las cabeceras SPDX existentes con `WinX Project Contributors` se actualizan en este mismo PR.

## Alternativas consideradas

### Alternativa A — Solo rebranding visible, sin tocar binarios

- **Pros**: rename 100% reversible y limitado a docs/UI.
- **Contras**: incoherencia entre lo que ve el usuario en pantalla (`WinX OS`) y los binarios (`winx-pkg`, `winx-init`). Soporte y documentación divergen. Confunde a desarrolladores nuevos.
- **Descartada porque**: la coherencia mínima requiere que los binarios OS-tier (los que ve el usuario en `systemctl`, `ps`, logs, paquetes Store) reflejen la marca correcta.

### Alternativa B — Rename completo a `winxos-*` / `@winxos/*` (incluido SDK y ABI)

- **Pros**: máxima coherencia léxica.
- **Contras**: rompe (a) triplets de toolchain `winx-x86_64` ya documentados como ABI v1, (b) namespaces SDK `@winxos/*` que ya tienen plantillas, ejemplos y documentación publicada, (c) reverse-DNS `org.winx.*`/`com.winxapps.*` marcados como reservados en el catálogo Store, (d) URLs internas registry/inventory que dependen de paths con `winx`. Coste de migración desproporcionado al beneficio.
- **Descartada porque**: el sufijo `-OS` resuelve el conflicto de marca al nivel visible al usuario; los identificadores internos `winx-*` no aparecen en branding público y forman parte de contratos congelados.

### Alternativa C — Mantener "LumeX" cambiando solo el shell IA a "JarWinX"

- **Pros**: cambio mínimo.
- **Contras**: no resuelve el conflicto de marca de "LumeX" para Meet/Server, y deja un prefijo `lumex-*` huérfano (un solo componente). Confuso.
- **Descartada porque**: la decisión legal afecta a **toda** la marca "LumeX", no solo al producto IA.

## Consecuencias

### Positivas

- Marca defendible legalmente, registrable en EUIPO/USPTO.
- Dominios bajo control del proyecto (`winxos.eu`, `jarwinx.com`).
- Un único dominio raíz para todos los endpoints técnicos (`*.winxos.eu`) simplifica el firewall deny-all y la auditoría tcpdump.
- El sufijo `OS` deja claro que el proyecto es un sistema operativo completo (no una herramienta o utility).
- JarWinX como sub-marca paraguas IA da identidad propia al producto conversacional sin ensuciar la marca del SO.

### Negativas / riesgos

- **PR enorme** (~266 archivos modificados, ~5000 ocurrencias). Mitigación: rename guiado por mapa cerrado de regex, verificación con tests CI tras merge.
- ADRs 0010, 0011, 0012, 0026, 0027, 0028 quedan renombrados de fichero (lumex- → jarwinx-). Los enlaces relativos en otros docs deben actualizarse en el mismo PR.
- Documentación externa publicada antes del rename (si existe) queda desactualizada. Aceptable: v0.1 aún no liberada.
- Confusión inicial en desarrolladores acostumbrados a "LumeX": la primera semana post-rename, mantener una nota visible en `README.md` indicando "LumeX se llamaba antes…".
- Wake word "JarWinX" tiene 2 sílabas más que "Lumex" → STT latency aumenta ~150 ms. Aceptable; se mide en CI con `tests/speech/wake-word-latency.test.ts`.

### Acciones derivadas

- [x] Renombrar archivos ADR `ADR-0034..0012` y `ADR-0038..0028` (cambiar slug `lumex-` → `jarwinx-`).
- [x] Bulk replace texto en `docs/`, `README.md`, `kernel/README.md`, `openapi/*.yaml`, `themes/`, `SDK/`, `icons/`, `assets/*.md`, `.github/copilot-instructions.md`.
- [x] Renombrar directorios `themes/addons/lumex-matrix/` → `themes/addons/jarwinx-matrix/`, `themes/addons/lumex-neon/` → `themes/addons/jarwinx-neon/`.
- [x] Actualizar `docs/10_Catalogo_Servicios.md` (catálogo canónico) con los nuevos nombres.
- [x] Actualizar `docs/HOSTS.md` con la nueva tabla de URLs.
- [x] Actualizar `openapi/store.v1.yaml` y `openapi/update.v1.yaml`: `servers.url` apuntando a `*.winxos.eu`.
- [x] Actualizar `.github/copilot-instructions.md` §3.5 (convención de nombres) y §1 (referencias docs/07-08-09).
- [ ] Registrar trademark "WinX OS" y "JarWinX" en EUIPO (acción legal, fuera de scope técnico).
- [ ] Adquirir certificados TLS Let's Encrypt para `*.winxos.eu` y `jarwinx.com` (infra ops).
- [ ] DNS: configurar zone files para `winxos.eu` y `jarwinx.com` con los subdominios listados arriba.
- [ ] Crear redirects 301 desde el dominio antiguo (si en algún momento se obtiene control) hacia `winxos.eu`.
- [ ] Sprint de comunicación pública: blog post + entrada en Hacker News explicando el rename antes de v0.1.

### NO se renombra (alcance excluido por diseño)

| Identificador | Razón |
| --- | --- |
| `@winxos/aki`, `@winxos/desktop`, `@winxos/ui`, `@winxos/icons`, `@winxos/registry`, `@winxos/speech`, `@winxos/web-bridge`, `winx-af` | SDK público; rompería plantillas/ejemplos y todos los `package.json` de apps de terceros. |
| `winx-jr` | Runtime fork de Bun usado por el SDK; vinculado conceptualmente al SDK. |
| Triplets `winx-x86_64`, `winx-aarch64` | ABI v1 congelado (ADR-0002). |
| `org.winx.*`, `com.winxapps.*` | Reverse-DNS reservados en el catálogo Store. |
| `.wxapp`, `.wxpkg`, `.wxsi`, `wxapp_*` | Formatos de archivo registrados. |
| `WinX-NT`, `winx-nt`, `kernel/winx-nt/` | Nombre propio del subsistema NT (no marca, marcador técnico). |
| `kernel/linux-fork/arch/*/winx/`, `kernel/linux-fork/drivers/winx/` | Parches en árbol del kernel; sufijo técnico. |
| `winx-store-server`, `winx-update-server` (repos infra) | Nombres internos; el branding visible sale por subdominios. |
| Identificador del repo workspace (`c:\prg\winx\`) | Carpeta local de trabajo; cada desarrollador la nombra como quiera. |

## Reglas consolidadas de naming e identidad IA (ex ADR-0007 y 0012)

Estas reglas provienen de los ADR previos de naming (0011) e identidad IA (0012) y
**siguen vinculantes**, con los términos ya rebrandeados según las tablas anteriores.

### A. Marcas paralelas y eliminación de marcas de terceros (ex 0011)

- **Dos espacios de marca**: `winx-`/`winxos-` para sistema/infraestructura/kernel; `jarwinx-` para la IA y apps de usuario final con identidad propia.
- **Prohibido usar como nombre propio** de un componente WinX cualquier marca de terceros: «Copilot», «Office», «PowerToys», «AI Shell», «Windows Explorer/Terminal». Renombrados canónicos vinculantes:

  | Nombre prohibido | Nombre canónico |
  | --- | --- |
  | WinX AI Shell / `winx-ai-shell` | **JarWinX Shell** / `jarwinx-shell` |
  | WinX Copilot / `winx-copilot` | **JarWinX Meet** / `jarwinx-meet` |
  | WinX Explorer / `winx-explorer` | **JarWinX Files** / `jarwinx-files` |
  | WinX Terminal / `winx-terminal` | **JarWinX Console** / `jarwinx-console` |
  | PowerToys WinX / `powertoys-winx` | **JarWinX Tweaks** / `jarwinx-tweaks` |
  | MCP scope `copilot.*` | `meet.*` |
  | MCP scope `office.*` | `docs.*` |
  | `provides = ["office-suite"]` | `provides = ["document-suite"]` |

- **Atribución upstream obligatoria** (nominative fair use + cláusula MIT) en el `README.md` de cada componente: Files (fork de Files Community), Console (fork de Windows Terminal), Shell (fork de OpenCode), Tweaks (fork de Microsoft PowerToys), Meet (clean-room inspirado en project-raven). Citar el upstream solo como «fork de X» / «basado en X».
- **Linter `tools/lint/forbidden-names.txt`**: rechaza en CI los nombres prohibidos (`WinX Copilot`, `WinX Explorer`, `WinX Terminal`, `PowerToys WinX`, `WinX AI Shell`, `winx-copilot*`, `winx-explorer`, `winx-terminal`, `winx-ai-shell`, `powertoys-winx`, `copilot.*`, `office.*`, `office-suite`), con excepción para líneas de atribución («fork de», «basado en», «inspirado en», nombre legal del upstream).

> **Enmienda de naming del terminal ([ADR-0059](ADR-0059-winx-terminal-react-mui.md), 2026-06-11).**
> El terminal oficial pasó a llamarse **`winx-terminal`** (React+MUI+xterm.js), **retirando** el fork
> de `foot` que se llamaba `jarwinx-console`. Por tanto, la fila «WinX Terminal → JarWinX Console» de
> la tabla anterior queda **superada**: el nombre canónico es `winx-terminal` y `jarwinx-console` se
> considera retirado. El linter `forbidden-names.txt` debe **excluir `winx-terminal`** de la lista de
> prohibidos (ya no colisiona con marca de terceros: «Terminal» como sustantivo común no es marca, y
> el componente no se presenta como «Windows Terminal»).

### B. JarWinX como identidad de la IA y wake word (ex 0012)

- **JarWinX es el nombre propio y único de la IA local del sistema** (no es SaaS, no tiene cuenta cloud; toda inferencia ocurre en el host). Capitalización exacta `JarWinX`; identificador en minúsculas `jarwinx` (un token).
- **Wake word oficial**: `es_ES` → **«Hola JarWinX»**, `en_US` → **«Hey JarWinX»**. Única wake word soportada por `winx-speech`; **desactivada por defecto** (opt-in en `WinX Settings → IA / MCP → Voz`); detección 100% local (whisper.cpp `tiny.en` + clasificador propio), sin envío de audio fuera del host. Prohibido shippear con frases que evoquen asistentes de terceros.
- **Regla del prefijo `jarwinx-`** — un componente lo lleva **si y solo si** cumple las tres condiciones: (1) es Tier 3 o superior; (2) depende funcionalmente de IA local (LLM/STT/TTS/embeddings/ASR) para su valor principal; (3) se presenta al usuario con identidad propia (icono/menú/app/servicio visible). Excepciones requieren PR review (§8.3 copilot-instructions). NO llevan prefijo IA: `winx-speech` (infra de voz reutilizable), `winx-jr` (runtime JS agnóstico), el AKI/MCP Broker Tier 0 (la IA se construye **sobre** AKI, no es AKI).
- **Recursos canónicos del subsistema JarWinX**:

  | Recurso | Ruta / nombre | Propietario / permisos |
  | --- | --- | --- |
  | Socket control JarWinX Shell | `/run/winx/jarwinx.sock` | `_jarwinx:winx`, `0660` |
  | Socket control JarWinX Meet | `/run/winx/jarwinx-meet.sock` | `_jarwinx:winx`, `0660` |
  | Socket control JarWinX Mesh | `/run/winx/jarwinx-mesh.sock` | `_jarwinx:winx`, `0660` |
  | Canal STT → JarWinX | `/run/winx/jarwinx-stt.sock` | `_jarwinx:winx`, `0660` |
  | Config / datos por usuario | `~/.config/winx/jarwinx/`, `~/.local/share/winx/jarwinx/` | `0700` |
  | Audit IA (acciones sobre AKI) | `/var/log/winx/jarwinx-audit.log` | append-only, hash chain |
  | MCP scope reservado | `jarwinx.*` | tools internos del subsistema IA |

  Cuenta de servicio `_jarwinx` (uid en el rango reservado de servicios IA, asignado por `winxos-init`).
- **Branding visual**: logotipo original (no derivado de terceros); avatar de JarWinX **no antropomórfico** (glifo abstracto pulsante); el glifo de marca aparece como acento en el icono de la app, nunca sustituye al icono funcional.

## Verificación

- **CI grep guard**: nuevo job `rename-guard` que falla si encuentra (a) ocurrencias de `\bLumeX\b`, `\bLumex\b`, `\blumex[-_]` en cualquier archivo trackeado, (b) `\bwinx\.org\b`, (c) wake word literal `"Lumex"` en código.
- `tools/lint/forbidden-names.txt` (regla A) pasa sin errores en CI.
- **Tests linkcheck**: `mdbook test` + `lychee docs/` no encuentra enlaces rotos tras el rename.
- **OpenAPI contract test**: `spectral lint openapi/*.yaml` valida que `servers.url` apunte a `*.winxos.eu`.
- **Inventario manual**: ejecutar `pwsh ./tools/scripts/rename-audit.ps1` (a crear) y revisar que el reporte salga limpio.

## Referencias

- Documentos actualizados: [README](../../README.md), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [02_Sistema_Base.md](../02_Sistema_Base.md), [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md), [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md), [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md), [09_JarWinX_Server.md](../09_JarWinX_Server.md) (renombrado desde `09_LumeX_Server.md`), [10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md), [HOSTS.md](../HOSTS.md), [.github/copilot-instructions.md](../../.github/copilot-instructions.md).
- ADRs relacionados: los ADR previos de naming (0011) e identidad IA (0012) quedan consolidados aquí; [ADR-0034](ADR-0034-jarwinx-meet.md), [ADR-0038](ADR-0038-jarwinx-mesh-p2p-mdns.md), [ADR-0036](ADR-0036-jarwinx-flow-nocode-engine.md), [ADR-0037](ADR-0037-jarwinx-server-remote-browser-access.md) (renombrados de fichero `lumex-` → `jarwinx-`).
- Política de marcas: pendiente registrar en EUIPO/USPTO.
