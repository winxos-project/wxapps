# ADR-0096: services — Service Control Manager (subsystems/services)

- **Estado**: aceptado
- **Tier afectado**: 1 (`subsystems/services/`, Rust)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0023](ADR-0023-parallel-boot-instrumentation.md) (boot paralelo), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) (tools `svc.*` del catálogo AKI), [ADR-0001](ADR-0001-four-tier-separation.md)

> Documenta retroactivamente un área construida (`subsystems/services/`) sin ADR canónico
> (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

WinX necesita un gestor de servicios estilo SCM (Service Control Manager) que arranque, pare y
supervise servicios del sistema respetando dependencias, sin acoplar la lógica al PID 1. Es el
backend que sirve las tools `svc.*` del catálogo AKI ([ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)).

## Decisión

`subsystems/services/` (Rust, Tier 1) implementa un SCM con:

- **Grafo de dependencias** + supervisión de procesos (reinicio según política).
- **Clases de arranque** (`StartType`: Boot / System / Auto / Manual / Disabled); `start_all`
  arranca solo `Auto` + sus dependencias.
- **Control individual**: `start_service` / `stop_service` (detiene primero los dependientes) /
  `query`.
- **Servicios builtin** (p. ej. `WinXFirewall`, `Audiosrv`) registrados como unidades del SCM.

Reglas:

1. Tier 3 no entra en el arranque por defecto (regla de oro [ADR-0001](ADR-0001-four-tier-separation.md));
   un servicio de IA opcional nunca bloquea el boot.
2. El SCM es el consumidor canónico de `svc.*`; el daemon AKI ([ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md))
   le delega esas tools.

## Consecuencias

- **Positivas**: arranque ordenado por dependencias; control granular; superficie `svc.*` con backend real.
- **Riesgos**: el puente PipeWire de `Audiosrv` ([ADR-0088](ADR-0088-audio-subsystem-pipewire-bridge.md)) y
  otros builtins siguen parciales.

## Verificación

- Clases de arranque + control individual: 9 `cargo test` — commit `2a9a983`.
- [ ] Integración completa con el daemon AKI para `svc.*` end-to-end.

## Referencias

- `subsystems/services/README.md`, [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0088](ADR-0088-audio-subsystem-pipewire-bridge.md).
