# ADR-0078: Estrategia de nativización del catálogo (apps propias sobre winx-jr / Rust)

- **Estado**: aceptado
- **Tier afectado**: transversal (2 / 3 / 4)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [docs/NATIVIZACION.md](../NATIVIZACION.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0033](ADR-0033-glass-design-system.md), [ADR-0035](ADR-0035-bun-as-winx-jr-runtime.md), [ADR-0039](ADR-0039-firewall-gui-react-mui.md), [ADR-0051](ADR-0051-winx-runtime-multiplatform.md), [ADR-0052](ADR-0052-webview-backend-wry.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)

> ADR paraguas. Fija el **criterio y los patrones** de nativización; cada app
> nativa concreta tiene su propio ADR (ADR-0079…) que se apoya en éste.

---

## Contexto

El catálogo (`apps/WinXOS - Catálogo Apps.md`) propone empaquetar como `.wxpkg`
muchas apps upstream. La política del proyecto es **construir propio mientras sea
viable** para ganar integración AKI/MCP, Glass DS (ADR-0033), privacidad (ADR-0003)
y reducir copyleft del Store (ADR-0004). El patrón ya existe y está probado:
`winx-firewall-gui` = `.wxapp` React+MUI sobre un sidecar que habla con nftables
(ADR-0039). Falta elevar esto a **estrategia** con un criterio claro de cuándo
reescribir y cuándo no.

## Decisión

### 1. Criterio: reescribir la experiencia, nunca el motor

La unidad de decisión es el **componente**, no la app:

- Se **reescriben**: GUI, orquestación, configuración e integración con el sistema.
- **No** se reescriben (se envuelven): motores de navegador, render ofimático,
  motores creativos (raster/vector/3D), códecs multimedia, primitivas
  criptográficas y protocolos de sincronización/VPN.

### 2. Cuatro veredictos por app

🟢 Nativo `.wxapp` · 🦀 Nativo Rust + `.wxapp` · 🔵 Híbrido (upstream + capa WinX) ·
⚪ Mantener upstream. La asignación por app vive en `docs/NATIVIZACION.md §3`.

### 3. Patrones técnicos obligatorios (P1–P4)

- **P1 — GUI + sidecar**: `.wxapp` + sidecar Rust que envuelve un CLI/lib y se expone
  por socket local o como tool MCP del AKI.
- **P2 — Embeber motor web**: reutilizar componentes maduros (Monaco, CodeMirror,
  xterm.js, pdf.js) en winx-jr en lugar de Electron (ADR-0052).
- **P3 — `@winxos/ui`**: biblioteca compartida de componentes Glass + hooks AKI.
- **P4 — MCP-first**: toda app nativa **debe** publicar sus acciones como tools AKI
  declaradas en el manifest `.wxapp`.

### 4. Tres palancas que justifican nativizar

Una nativización debe aportar **al menos una**: (a) integración AKI/MCP, (b) Glass DS,
(c) eliminar copyleft o telemetría del Store. Si no aporta ninguna → ⚪ mantener upstream.

### 5. Guardarraíles

No se reescriben: Firefox/Gecko, LibreOffice, GIMP/Krita/Inkscape/Blender/Kdenlive/
Darktable, VLC/OBS/Wireshark (motores), primitivas cripto, core de Syncthing/WireGuard,
ollama/llama.cpp/whisper.cpp/Piper, y los **servidores** self-host (se nativiza el
*cliente*, no el servidor).

## Alternativas consideradas

### Alternativa A — Empaquetar todo upstream (status quo)
- Pros: mínimo esfuerzo de desarrollo.
- Contras: sin integración AKI/IA, copyleft en el Store, Electron duplicado, look ajeno.
- **Descartada**: contradice "construir propio" y la diferenciación de WinXOS.

### Alternativa B — Reescribirlo todo (incluidos motores)
- Pros: control total.
- Contras: inviable (años/persona) e inseguro (cripto, códecs, motores).
- **Descartada**: la frontera de viabilidad está en el componente, no en la app.

## Consecuencias

### Positivas
- Catálogo coherente (Glass + AKI), menos copyleft, sin Electron duplicado.
- Cada app nativa es conducible por JarWinX Shell (MCP-first).

### Negativas / riesgos
- Esfuerzo de desarrollo sostenido → se prioriza por valor/esfuerzo (NATIVIZACION §5).
- Riesgo de divergencia funcional con upstream → mitigado conservando formatos/APIs
  abiertos (KDBX, WebDAV, REST de Syncthing, etc.).

### Acciones derivadas
- [ ] Crear el scaffold P1 (GUI + sidecar) y la lib `@winxos/ui` (P3) en el devkit.
- [x] ADRs por app de los quick wins: ADR-0079…0083 (aceptados 2026-06-18).
- [ ] Registrar cada app nativa en `docs/10_Catalogo_Servicios.md` antes de codear.

## Verificación

- Toda app nativa nueva declara tools MCP en su manifest (check de CI, P4).
- Ningún componente de la lista de guardarraíles (§5) tiene reimplementación propia.
- Cada nativización aceptada cita al menos una de las tres palancas (§4).

## Referencias

- Documentos: [NATIVIZACION.md](../NATIVIZACION.md), [Catálogo Apps](../../apps/WinXOS%20-%20Cat%C3%A1logo%20Apps.md)
- ADRs relacionados: ADR-0039 (patrón), ADR-0051/0052 (runtime/webview), ADR-0028/0033 (UI), ADR-0004 (licencias)
