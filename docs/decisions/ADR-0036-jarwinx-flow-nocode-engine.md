# ADR-0036: JarWinX Flow — Motor de automatización No-Code nativo (Tier 3)

- **Estado**: aceptado (aprobación humana 2026-05-29)
- **Tier afectado**: 3 (servicio opcional)
- **Autores**: @core-team
- **Fecha**: 2026-05-20

## Contexto

WinX necesita una capa de automatización visual No-Code que permita a usuarios
técnicos y no técnicos orquestar herramientas del sistema, flujos IA y
conectores de terceros sin escribir código.

La solución más madura del mercado en este espacio es **n8n**
([github.com/n8n-io/n8n](https://github.com/n8n-io/n8n), 189k estrellas,
631 releases, MCP nativo, 400+ integraciones). Sin embargo, tras evaluación
(documentada en `docs/04_Aplicaciones_Addons.md §2.7`), n8n queda bloqueado
para el WinX Store oficial por su licencia **Sustainable Use License**
(fair-code, no OSI-approved), que viola las políticas de dependencias del
proyecto (`PROJECT-GUIDELINES.md §6.3`, ADR-0004).

Adicionalmente, n8n requiere **Node.js externo** como runtime. WinX ya incluye
**WinX-JR** (fork de Bun, Tier 3) como runtime TypeScript nativo, lo que hace
posible construir un motor equivalente sin dependencias adicionales.

El AKI (Tier 0) expone sus herramientas mediante **MCP sobre UNIX socket**,
un protocolo de alto nivel ideal para ser consumido como "nodos" en un editor
de flujos. No existe hoy ningún componente WinX que explote esta superficie.

## Decisión

WinX desarrolla **JarWinX Flow** (`jarwinx-flow`): motor de automatización visual
No-Code de licencia MIT, nativo Tier 3, inspirado conceptualmente en n8n pero
implementado desde cero.

Componentes:

1. **`jarwinx-flowd`** — daemon Rust (Tier 3).  
   Motor de ejecución de flujos. Escucha WebSocket/REST en `localhost:XXXX`
   (puerto configurable, sin exponer al exterior). Comunica con AKI/MCP vía
   UNIX socket `/run/winx/aki.sock`.

2. **`jarwinx-flow-ui`** — frontend `.wxapp` TypeScript + React + Material UI.  
   Editor visual de flujos, ejecutado en WinX-JR. Se comunica con
   `jarwinx-flowd` únicamente por localhost.

3. **Formato de flujo: `.lflow`** — JSON firmado con minisign.  
   Portables, verificables y reproducibles. Importación de workflows n8n
   (formato JSON) planificada para v1.x.

**Arquitectura:**

```
┌──────────────────────────────────┐
│   JarWinX Flow UI  (.wxapp)        │  TypeScript + React + MUI (WinX-JR)
└──────────────────┬───────────────┘
                   │ WebSocket / REST (localhost)
┌──────────────────▼───────────────┐
│   jarwinx-flowd  (Rust daemon)     │  Tier 3 — systemd unit opcional
└──────────────────┬───────────────┘
                   │ UNIX socket /run/winx/aki.sock
┌──────────────────▼───────────────┐
│   AKI / MCP Broker  (Tier 0)     │
└──────────────────────────────────┘
         │           │          │
      Ollama   winx-speech  JarWinX Files  …
```

**Nodos v1.0 mínimos:**

| Nodo | Tipo |
| --- | --- |
| `JarWinX AI` | Acción — inferencia Ollama |
| `MCP Tool` | Acción — invocar cualquier AKI tool |
| `FileSystem` | Acción — leer/escribir local |
| `HTTP Request` | Acción — HTTP whitelisted |
| `Schedule` | Trigger — cron |
| `Manual` | Trigger — botón |
| `If / Switch` | Lógica condicional |
| `Code (JS)` | Sandbox WinX-JR |
| `Speech Input` | Trigger — voz (requiere winx-speech) |
| `Notification` | Acción — notificación NT escritorio |

**Restricciones de tier no negociables:**

- `jarwinx-flowd` NO bloquea boot (arranque lazy bajo demanda).
- Nodos `HTTP Request` respetan whitelist del Privacy Firewall.
- Nodos con acceso a hardware requieren permiso en WinX Settings → IA/MCP.
- El sandbox `Code (JS)` usa aislamiento de WinX-JR; sin acceso directo al sistema.
- `jarwinx-flow-ui` solo se comunica con `jarwinx-flowd` por localhost; cero egress.

## Alternativas consideradas

### Alternativa A — Empaquetar n8n como addon Tier 4

- Pros: solución madura, 400+ integraciones, comunidad activa.
- Contras: Sustainable Use License **no OSI-approved** (viola ADR-0004 y
  §6.3 PROJECT-GUIDELINES); requiere Node.js externo ya que WinX-JR no es
  Node.js completo; sin integración nativa AKI/MCP; flujos sin firma.
- **Descartada**: bloqueo de licencia es inapelable per policy.

### Alternativa B — Fork n8n con cambio de licencia

- Pros: hereda funcionalidad completa.
- Contras: la Sustainable Use License no permite re-licenciar; el tamaño del
  proyecto (monorepo ~1 GB) añade deuda de mantenimiento enorme; contribuciones
  upstream cerradas al fork.
- **Descartada**: inviable legal y operativamente.

### Alternativa C — Recomendar n8n vía repo de terceros sin alternativa nativa

- Pros: mínimo esfuerzo.
- Contras: WinX no ofrece funcionalidad equivalente; limita el ecosistema
  nativo; no integra con AKI.
- **Descartada como única solución**; se documenta n8n como opción de
  terceros (§3.2 del documento de addons) pero WinX también desarrolla JarWinX Flow.

### Alternativa D — JarWinX Flow completo en TypeScript (sin daemon Rust)

- Pros: un único runtime (WinX-JR).
- Contras: el motor de ejecución de flujos requiere gestión de procesos,
  scheduling y comunicación con kernel que es más robusto en Rust; menos
  eficiente para flujos de larga duración.
- **Descartada**: el daemon Rust mejora aislamiento y rendimiento. El frontend
  sigue siendo TypeScript (.wxapp).

## Consecuencias

### Positivas

- WinX dispone de automatización No-Code nativa, 100% MIT, sin dependencias
  externas.
- La integración directa con MCP/AKI convierte JarWinX Flow en una superficie
  de scripting visual para todas las herramientas del kernel.
- Los flujos `.lflow` son reproducibles, firmados y auditables.
- Posible compatibilidad de importación con n8n (formato JSON) amplía
  el ecosistema sin adquirir su licencia.

### Negativas / riesgos

- Coste de desarrollo no trivial: dos componentes nuevos (daemon + webapp).
- El número de nodos v1.0 será muy inferior a los 400+ conectores de n8n.
- Usuarios que ya usen n8n esperarán mayor compatibilidad; gestionar expectativas.
- Riesgo de feature-creep: JarWinX Flow debe ceñirse al scope Tier 3
  (no bloquear boot, no reemplazar JarWinX Shell).

### Acciones derivadas

- [ ] Abrir issue `tier3/jarwinx-flow` + `design-discussion` en el tracker del proyecto.
- [ ] Definir API REST/WebSocket de `jarwinx-flowd` (OpenAPI 3.1, contrato v0.1).
- [ ] Definir esquema JSON de `.lflow` (JSON Schema draft-07).
- [ ] Prototipar `jarwinx-flowd` mínimo: ejecución de flujo con nodo `Manual` + `JarWinX AI`.
- [ ] Evaluar librerías Rust para WebSocket server (`tokio-tungstenite`) y
  scheduler (`cron` crate).
- [ ] Evaluar librería de canvas de flujos compatible React (`@xyflow/react` MIT) para el editor visual de nodos.
- [ ] Añadir `jarwinx-flow` a `docs/03_Desktop_y_Servicios.md §Tier3` una vez
  aprobado este ADR.
- [ ] Actualizar `docs/06_Fuentes_OSS.md` con nuevas dependencias (requiere PR review).

## Verificación

- `cargo clippy --deny warnings` + `cargo test` para `jarwinx-flowd` en x86_64 y aarch64.
- Test de integración: flujo mínimo (Manual → JarWinX AI → Notification) pasa
  en QEMU ambas arquitecturas.
- `jarwinx-flowd` no aparece en la cadena de inicio del sistema mínimo
  (`winx-minimal`); solo arranca bajo demanda o si está habilitado en
  WinX Settings.
- Auditoría de red: tcpdump confirma cero egress no autorizado durante
  ejecución de flujo sin nodo HTTP Request.

## Referencias

- Documentos: [04_Aplicaciones_Addons.md §2.7](../04_Aplicaciones_Addons.md),
  [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md)
- ADRs relacionados: ADR-0010 (AKI/MCP Broker), ADR-0035 (WinX-JR),
  ADR-0004 (licencias OSI), ADR-0007 (marca JarWinX)
- Proyecto externo evaluado: [n8n](https://github.com/n8n-io/n8n)
