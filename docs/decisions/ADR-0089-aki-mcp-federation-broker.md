# ADR-0089: AKI MCP Federation — broker de servidores MCP externos en `winx-akid`

- **Estado**: aceptado
- **Tier afectado**: 0 (AKI / `winx-akid`) — transversal con 2 (GUI `winx-mcp`) y 4 (Store)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-25
- **Documentos relacionados**: [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) (broker MCP), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (`winx-akid` userspace), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) (ABI freeze del catálogo), [ADR-0003](ADR-0003-privacy-by-design.md) (cero red por defecto), [ADR-0016](ADR-0016-aki-hardened-isolation.md) (aislamiento), [ADR-0075](ADR-0075-jarwinx-shell-multimode-mcp-marketplace.md) (MCP Marketplace), [ADR-0044](ADR-0044-store-and-update-server.md)/[ADR-0045](ADR-0045-reproducible-builds-and-signing.md) (Store + firma), [ADR-0079](ADR-0079-winx-vault-password-manager.md) (vault), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md)

---

## Contexto

El AKI (`winx-akid`) es un **broker MCP** con un catálogo **congelado** de 43 tools del
sistema (v1.2, ADR-0010/0008), accesible solo por UNIX socket y **sin red** (ADR-0003). Es
la superficie por la que JarWinX Shell y las apps `.wxapp` orquestan el SO.

El ecosistema MCP de la comunidad ofrece **miles** de servidores (datos, APIs, dev-tools,
búsqueda…). Queremos **ampliar las capacidades del AKI** conectando servidores MCP
**externos** sin (a) abrir la red del broker, (b) romper el catálogo congelado, ni (c)
debilitar el modelo deny-all/auditoría. La pieza de distribución (MCP Marketplace,
`winxos-mcp-<tool>.wxpkg`) y la GUI (`winx-mcp` → `org.winxos.mcp`) ya están previstas
(ADR-0075); falta el **contrato de runtime** del broker: cómo `winx-akid` ejecuta/proxya
servidores MCP externos y expone sus tools de forma segura.

## Decisión

### 1. Submódulo de federación en `winx-akid` (no un daemon aparte)

`winx-akid` incorpora un submódulo **MCP Federation** que ejecuta/proxya servidores MCP
externos y **expone sus tools por el mismo broker** (mismo socket `/run/winx/aki.sock`,
mismo modelo de permisos y auditoría). Unifica catálogo, autorización y log en una sola
superficie. El núcleo Ring-0-latencia (ADR-0071) no se toca.

### 2. Namespacing — el catálogo congelado NO cambia

- Las tools externas se exponen como **`mcp.<servidor>.<tool>`** (p. ej.
  `mcp.github.search_issues`), un namespace **dinámico y opt-in** disjunto de las 43 tools
  core. El catálogo core (ADR-0008) permanece **congelado e intacto**: la federación es
  **aditiva**, no modifica la ABI funcional.
- `aki.listTools()` devuelve core + federadas, cada una etiquetada con `origin`
  (`core` | `mcp:<servidor>`) y `trust` (`verified` | `manual`).
- Grupo de gestión nuevo **`mcp.*`** (admin), añadido por semver minor (precedente:
  `clipboard.*` ADR-0017).

### 3. Superficie de gestión `mcp.*` (consumida por la GUI `winx-mcp`)

| Tool | Nivel | Efecto |
|---|---|---|
| `mcp.search` / `mcp.list_servers` / `mcp.server_info` | L1 | catálogo y estado |
| `mcp.server_tools` | L1 | tools que publicaría un servidor |
| `mcp.install` / `mcp.uninstall` | L3 | añade/retira un servidor |
| `mcp.enable` / `mcp.disable` | L2 | activa/desactiva |
| `mcp.set_config` | L2 | env/args/secretos (secretos vía `winx-vault`) |
| `mcp.health` | L1 | health-check |

`mcp.install`/`mcp.enable` **no** autorizan las tools del servidor: solo lo registran.
Cada tool federada sigue deny-all hasta autorización explícita (§5).

### 4. Transporte a los servidores externos

- **Local (stdio)** — por defecto para `local`/`embedded`: `winx-akid` **spawnea** el
  servidor como proceso hijo **sandboxeado** y habla MCP JSON-RPC por stdio. **Sin red.**
- **Remoto (HTTP/SSE)** — solo para servidores `cloud`, **opt-in por servidor**: el egress
  va **únicamente** a los destinos declarados, a través del **Privacy Firewall** (ADR-0003).
  Nunca por defecto. El broker AKI sigue siendo **UNIX-socket-only hacia los clientes**
  (ADR-0010); la red de la federación es una excepción **declarada, acotada y auditada**
  gestionada por `winx-akid`, no una apertura general del broker.

### 5. Modelo de seguridad (deny-all reforzado)

- **Deny-all por tool federada** (ADR-0010 §4): autorización por agente + por tool desde
  *WinX Settings → IA/MCP* y la GUI `winx-mcp`. **Instalar ≠ autorizar.**
- **Sandbox** del proceso MCP externo: caps drop, seccomp, namespaces, FS acotado
  (ADR-0016); sin red salvo egress declarado.
- **Dos niveles de confianza**:
  - `verified` — `winxos-mcp-<tool>.wxpkg` **firmado** (minisign, ADR-0045) desde el WinX
    Store (curado/moderado), con capabilities + whitelist + egress declarados.
  - `manual` — servidor MCP arbitrario añadido por el usuario: **avisos explícitos**,
    sandbox más estricto, **sin** auto-autorización, marcado `untrusted` en la UI.
- **Egress**: solo destinos declarados vía Privacy Firewall; `local`/`embedded` sin red.
- **Secretos** (API keys de servidores cloud) en `winx-vault` (ADR-0079), nunca en claro.
- **Auditoría inmutable** de cada invocación federada en `aki-audit.log` (hash chain
  blake2s, ADR-0010 §4); las destructivas requieren confirmación interactiva.
- **Licencias** (ADR-0004): los servidores MCP de terceros son **addons opt-in** (clase
  Tier 4); pueden tener licencias no-MIT, pero se muestran y se **excluyen del core**. El
  Store oficial solo lista los compatibles/firmados.

### 6. Distribución y GUI

- Distribución: `winxos-mcp-<servidor>.wxpkg` (ADR-0075 §2, `docs/16_Estructura_Repositorio.md`
  → `winxos-mcp-tool/`), firmado, con metadatos MCP (capabilities, egress declarado, whitelist).
- GUI: **`winx-mcp` (`org.winxos.mcp`, Tier 2 `.wxapp`)** es el front-end de gestión que
  consume `mcp.*`. Su catálogo (~2.6k servidores) alimenta `mcp.search`/`mcp.install`.
- Clientes de las tools federadas: JarWinX Shell (ADR-0075) y el **agente Coder de WinX
  Crea** (vía `aki.listTools()` + `capabilities.ts`), sin acoplamiento.

## Alternativas consideradas

### A — Cada cliente (JarWinX) conecta directo a los servidores MCP externos
- Pros: simple; cliente MCP estándar.
- Contras: **bypassa** el deny-all/auditoría/permisos del AKI; egress sin control; cada
  cliente reimplementa MCP y gestión de secretos; superficie de red difusa.
- **Descartada**: rompe el modelo de seguridad del AKI (ADR-0010/0003).

### B — Daemon de federación Tier 3 separado (no `winx-akid`)
- Pros: aísla el código de terceros del broker.
- Contras: dos sockets/catálogos; permisos y auditoría **fragmentados**; `aki.listTools()`
  no vería las tools federadas sin un bridge.
- **Descartada**: queremos **un** broker, **un** catálogo y **un** log. El aislamiento se
  logra con el sandbox por servidor (§5), no separando el broker.

### C — Passthrough transparente (proxy sin namespace ni permisos)
- Pros: trivial.
- Contras: sin deny-all, sin namespace, colisiones con el core, sin auditoría.
- **Descartada**: viola ADR-0010 y ADR-0008.

## Consecuencias

### Positivas
- El AKI se vuelve **extensible** con el ecosistema MCP **sin** abrir su red ni tocar el
  catálogo congelado; un solo modelo de permisos/auditoría para core + federadas.
- JarWinX Shell y WinX Crea ganan capacidades nuevas automáticamente (vía `aki.listTools()`).
- Distribución firmada y curada por el Store; ruta `manual` para power users con guardarraíles.

### Negativas / riesgos
- Superficie de terceros **muy amplia** (~26k servidores en el catálogo): el riesgo se
  acota con firma, sandbox, deny-all, egress declarado y avisos `untrusted`.
- Complejidad en `winx-akid` (spawning, proxy MCP, egress por Privacy Firewall).
- Los servidores `cloud` implican red: **opt-in explícito, nunca por defecto** (ADR-0003).
- `mcp.*` es un grupo nuevo de la ABI: cambios incompatibles → bump semver + aprobación (ADR-0008 §8.3).

### Acciones derivadas
- [~] Submódulo MCP Federation en `winx-akid` (crate `winx-akid/`): registro
      (install/enable/disable/list), namespacing `mcp.<srv>.<tool>`, deny-all, cliente
      MCP stdio (`initialize`/`tools.list`/`tools.call`) y **servidor de socket UNIX**
      `/run/winx/aki.sock` (dispatch `invoke`/`listTools` + gestión `mcp.*`) implementados
      + tests. Pendiente: sandbox reforzado (seccomp/ns), auditoría hash-chain,
      integración del catálogo core (kernel/aki).
- [ ] Egress `cloud` vía Privacy Firewall con allowlist declarada por servidor.
- [x] Namespacing `mcp.<servidor>.<tool>` + tags `origin`/`trust` en el catálogo federado (`FederationRegistry::list_tools`).
- [ ] Empaquetado `winxos-mcp-<tool>.wxpkg` firmado + metadatos (capabilities, egress, whitelist).
- [x] GUI `winx-mcp` (`org.winxos.mcp`) consumiendo `mcp.*` (ver `apps/winx-mcp/ROADMAP.md` Fase 6).
- [~] Tests: deny-all + namespacing (✓ en `winx-akid`); sandbox sin red / auditoría / core 43 tools (pendiente).

## Verificación
- `aki-cli tools.list` sigue devolviendo exactamente las **43 tools core** (sin federadas) cuando no hay servidores instalados.
- Tras `mcp.install` + `mcp.enable`, las tools del servidor aparecen como `mcp.<srv>.<tool>` con `origin=mcp:<srv>` en `aki.listTools()`, pero **no** son invocables sin autorización explícita.
- Un servidor `local` no abre ningún socket de red (`ss -tup` sin entradas del proceso sandbox).
- Un servidor `cloud` solo alcanza destinos declarados; el Privacy Firewall bloquea el resto (log).
- Cada invocación federada deja entrada en `aki-audit.log` con hash chain válido.

## Referencias
- [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md), [ADR-0003](ADR-0003-privacy-by-design.md), [ADR-0016](ADR-0016-aki-hardened-isolation.md), [ADR-0075](ADR-0075-jarwinx-shell-multimode-mcp-marketplace.md), [ADR-0044](ADR-0044-store-and-update-server.md)/[ADR-0045](ADR-0045-reproducible-builds-and-signing.md), [ADR-0079](ADR-0079-winx-vault-password-manager.md)
- `apps/winx-mcp/ROADMAP.md` (Fase 6) · `docs/16_Estructura_Repositorio.md` (`winxos-mcp-tool/`)
