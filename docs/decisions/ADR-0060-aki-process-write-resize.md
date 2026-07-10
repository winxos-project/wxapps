# ADR-0060: Ampliación del catálogo AKI a v1.1 — tools `process.write` y `process.resize`

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: 0 (Kernel / AKI)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-11
- **Supersede / Consolida**: amplía el catálogo congelado por [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) (v1.0 → v1.1, aditivo)
- **Documentos relacionados**: [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0016](ADR-0016-aki-hardened-isolation.md), [ADR-0059](ADR-0059-winx-terminal-react-mui.md), [ADR-0053](ADR-0053-aki-shim-userspace.md)

---

## Contexto

`winx-terminal` (ADR-0059) necesita interactividad PTY completa: enviar entrada del usuario a un proceso shell (`process.write`) y propagar cambios de tamaño de la ventana a la PTY (`process.resize`). El catálogo AKI v1.0 (40 tools, congelado RF3 2026-06-01 por ADR-0008) incluye `process.spawn/kill/list/info/wait` pero ninguna tool de E/S interactiva.

Modificar el catálogo congelado requiere aprobación humana explícita (§8.3). **Concedida el 2026-06-11** (blanket approval de sesión, registrada en esta cabecera).

## Decisión

1. El catálogo AKI pasa de **v1.0 (40 tools) a v1.1 (42 tools)**. El cambio es **estrictamente aditivo**: ningún `ToolId` existente cambia de discriminante, firma ni semántica; los clientes v1.0 siguen funcionando sin cambios.

> **Catalogo AKI (nota 2026-06-18):** el catalogo VIGENTE es **v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). Estado de implementacion: **12 tools reales boot-verificadas / 31 ENOSYS** (NOTAS-INGENIERIA.md §9.25-9.26). Fuente canonica del catalogo: `kernel/aki/src/tools/` + `dispatch.rs`. El broker se reubica a daemon userspace `winx-akid` por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md).
2. Nuevas tools:

| Tool | ToolId | Params | Semántica |
|------|--------|--------|-----------|
| `process.write` | `ProcWrite = 40` | `{"pid":N,"data_b64":"..."}` | Escribe bytes en el stdin/PTY de un proceso lanzado vía `process.spawn` por el mismo agente |
| `process.resize` | `ProcResize = 41` | `{"pid":N,"cols":N,"rows":N}` | Ajusta el tamaño de la PTY (TIOCSWINSZ) de un proceso propio |

3. **Restricción de propiedad**: ambas tools solo operan sobre procesos creados por el mismo agente (misma conexión AKI) vía `process.spawn`. Operar sobre PIDs ajenos devuelve `PERMISSION_DENIED`.
4. **Matriz de permisos**: `System` y `User` permitidos; `Restricted` denegado. Sandbox: `NS_PID` + `PROFILE_PROCESS` (mismo perfil que el resto de mutaciones `process.*`).
5. `aki-shim` (ADR-0053) debe implementar ambas tools dentro de la ventana de 30 días definida en ADR-0051 §4.
6. La numeración v1.1 queda congelada bajo las mismas reglas RF3: futuras ampliaciones requieren nuevo ADR + aprobación 8.3.

## Consecuencias

**Positivas**: habilita el terminal oficial (ADR-0059) y cualquier app interactiva futura (REPL, depuradores) sin canales laterales fuera del AKI; el modelo de auditoría/sandbox del AKI cubre también la E/S interactiva.

**Negativas / a gestionar**: `process.write` es una primitiva poderosa (inyección de input a shells); mitigada por la restricción de propiedad, la matriz deny-all y el audit log encadenado (ADR-0016). El bitset u64 de permisos admite hasta 64 tools; quedan 22 libres.

## Verificación

- `cargo test` en `kernel/aki` con casos: discriminantes 40/41 estables, tabla dispatch de 42 entradas, matriz de permisos (`User` sí, `Restricted` no), rechazo de PID ajeno.
- `winx-terminal` envía input y resize a un bash vivo en VBox (rc5+).

## Referencias

- [ADR-0008: ABI Freeze v1.0 RF3](ADR-0008-abi-freeze-v1-rf3.md)
- [ADR-0059: winx-terminal](ADR-0059-winx-terminal-react-mui.md)
- `kernel/aki/src/perms.rs`, `broker.rs`, `dispatch.rs`, `tools/process.rs`
