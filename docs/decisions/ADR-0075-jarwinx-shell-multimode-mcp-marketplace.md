# ADR-0075: JarWinX Shell multi-modo (Architect/Coder/Debugger) y MCP Marketplace

- **Estado**: aceptado
- **Tier afectado**: 3 (JarWinX Shell) — transversal con 0 (AKI) y 4 (Store)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [INNOVATIONS.md §1](../INNOVATIONS.md) (Kilo Code), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md), [ADR-0042](ADR-0042-alia-llm-provider-v2.md), [ADR-0044](ADR-0044-store-and-update-server.md)

> Formaliza la propuesta reservada como **ADR-0075** en INNOVATIONS.md §5
> (los números 0019/0020/0021 y la renumeración intermedia 0038/0039/0040 quedaron
> ocupados; ver nota de numeración en INNOVATIONS.md).

---

## Contexto

JarWinX Shell (cuyo motor real es `apps/jarwinx-intelligence`, AutoBot Phi-4-mini-es) es hoy
un agente de propósito general: un único contexto de sistema con todas las tools AKI
disponibles. El análisis de Kilo Code (INNOVATIONS §1) muestra dos carencias:

1. **Sin modos especializados**: cargar las 40+ tools en cada conversación
   desperdicia contexto, reduce precisión y da al usuario menos control sobre qué
   capacidades expone el agente en cada tarea.
2. **Sin descubrimiento de tools MCP**: no hay forma de instalar nuevas tools MCP
   desde la UI; toda ampliación es manual.

## Decisión

### 1. Modos de agente con perfil de whitelist AKI

JarWinX Shell expone **modos especializados**, cada uno con un perfil de tools AKI
predefinido y un *system prompt* propio:

| Modo | Propósito | Whitelist AKI (ejemplo) |
|------|-----------|-------------------------|
| `plan` (Architect) | Planificación, specs, descomposición | `fs.read/list`, `pkg.list`, `svc.list` |
| `code` (Coder) | Edición, tests, diff | `fs.*`, `process.*`, `pkg.*`, `shell.exec` |
| `debug` (Debugger) | Trazado de errores, logs | `process.list`, `fs.read`, journal/log |

El cambio de modo es explícito (UI/CLI `--mode`) y el perfil de whitelist se aplica
en el AKI, no solo en el prompt (defensa en profundidad alineada con ADR-0016/0056).

### 2. MCP Marketplace integrado en el WinX Store

- El Store distribuye paquetes `winxos-mcp-<tool>.wxpkg` con metadatos MCP
  (capabilities, permisos, whitelist AKI) — extiende ADR-0044.
- JarWinX Shell descubre las tools MCP instaladas vía `aki.listTools()`.
- *Settings → IA / MCP* muestra el catálogo con toggle por tool.

## Alternativas consideradas

### Alternativa A — Mantener un único agente de propósito general
- Pros: simplicidad.
- Contras: peor precisión, más tokens, menos control de exposición de tools.
- **Descartada**: el coste de contexto y la superficie de capacidades no se gestionan.

### Alternativa B — Modos solo en el prompt (sin perfil AKI real)
- Pros: trivial de implementar.
- Contras: no es una frontera de seguridad; un prompt puede ignorarse.
- **Descartada**: el perfil de whitelist debe aplicarse en el AKI.

## Consecuencias

### Positivas
- Menos contexto por tarea → mejor precisión y coste.
- Control granular y auditable de qué tools expone cada modo.
- El Store se convierte en canal de extensión de tools MCP.

### Negativas / riesgos
- Mantenimiento de perfiles de whitelist por modo.
- El Marketplace amplía la superficie: cada tool MCP de terceros debe firmarse y
  declararse (misma política que `.wxpkg`, ADR-0044/0045).

### Acciones derivadas
- [ ] Definir el esquema de perfiles de modo (`mode -> whitelist AKI`).
- [ ] Implementar `--mode plan|code|debug` en el cliente y la aplicación del perfil en el AKI.
- [ ] Metadatos MCP en el manifest `.wxpkg` + vista *Settings → IA / MCP*.
- [ ] Registrar el componente en `docs/10_Catalogo_Servicios.md` antes de codear.

## Verificación

- En modo `plan`, una tool fuera de la whitelist (`process.kill`) es rechazada por el AKI.
- `aki.listTools()` refleja una tool MCP recién instalada desde el Store.
- El cambio de modo cambia el conjunto de tools efectivo (test de contrato).

## Referencias

- Documentos: [INNOVATIONS.md](../INNOVATIONS.md), [MEJORAS.md §10/§12](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0010, ADR-0016, ADR-0056 (placement AKI userspace), ADR-0044
