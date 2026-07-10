# ADR-0016: Aislamiento reforzado del AKI (seccomp/namespaces + log encadenado)

- **Estado**: aceptado (**reorientado** por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md), 2026-06-17)
- **Tier afectado**: 0 (AKI)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Reorientado por**: [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) — el aislamiento seccomp/namespaces aquí descrito pasa a aplicarse al **daemon userspace `winx-akid`** en lugar de a un módulo Ring 0. Los mecanismos (seccomp-bpf, namespaces, rate-limiting, log hash-chain) **se conservan íntegros**; cambia el sujeto protegido.
- **Documentos relacionados**: [docs/MEJORAS.md §14.4](../../archivo/docs/MEJORAS.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [INNOVATIONS.md](../INNOVATIONS.md)

## Contexto

El **AKI** es la superficie más sensible: un agente IA con tools MCP puede tocar
procesos, ficheros, red y registro. El modelo de permisos es granular (40 tools

> **Catalogo AKI (nota 2026-06-18):** el catalogo VIGENTE es **v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). Estado de implementacion: **12 tools reales boot-verificadas / 31 ENOSYS** (NOTAS-INGENIERIA.md §9.25-9.26). Fuente canonica del catalogo: `kernel/aki/src/tools/` + `dispatch.rs`. El broker se reubica a daemon userspace `winx-akid` por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md).
v1.0, control C0–C3), pero el **aislamiento del dispatch** puede endurecerse para
contener un agente comprometido.

> Toca `kernel/aki/` (superficie congelada RF3). Requiere aprobación §8.3.
> Esta decisión es **propuesta-aceptada para v2.0**; no modifica el catálogo
> congelado de 40 tools — endurece el *cómo* se ejecutan, no el *qué*.

## Decisión

El dispatch de tools MCP del AKI se ejecuta con aislamiento reforzado:

1. **Dominio aislado por tool**: namespaces (mount/pid/net) + **seccomp-bpf** con
   el conjunto mínimo de syscalls por tool.
2. **Rate-limiting por agente** (cuota de invocaciones/tiempo) para contener
   abuso o bucles.
3. **Log de auditoría con hash encadenado** (append-only, cada entrada incluye el
   hash de la anterior) → a prueba de manipulación retroactiva.
4. No cambia el catálogo de 40 tools ni el ABI MCP (ADR-0008); cambia el sandbox
   de ejecución. Planificado para **v2.0**.

## Consecuencias

### Positivas
- Un agente comprometido no escala más allá de sus capabilities declaradas.
- El log append-only se vuelve verificable e inmutable retroactivamente.

### Negativas / riesgos
- Overhead por tool (creación de sandbox); mitigable con pools/reuso.
- Perfiles seccomp por tool requieren mantenimiento al añadir/cambiar tools.

### Acciones derivadas
- [ ] Perfiles seccomp-bpf por tool (allowlist mínima de syscalls).
- [ ] Namespaces por dispatch + límites de red (deny-all salvo declarado).
- [ ] Rate-limiter por agente.
- [ ]