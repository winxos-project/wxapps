# ADR-0097: winx-cmd — procesador de comandos clean-room (subsystems/winx-cmd)

- **Estado**: aceptado
- **Tier afectado**: 1 (`subsystems/winx-cmd/`, C)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0059](ADR-0059-winx-terminal-react-mui.md) (terminal gráfico, distinto), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) (cliente AKI del builtin `/?ai`), [ADR-0001](ADR-0001-four-tier-separation.md)

> Documenta retroactivamente un área construida (`subsystems/winx-cmd/`, ~20,6k LOC) sin ADR
> canónico (Apéndice A de `ROADMAP-Faltantes.md`).

---

## Contexto

WinX necesita un intérprete de comandos compatible con `cmd.exe` para scripts `.bat`/`.cmd` y
para el modo TTY de Tier 1 (un Tier 1 debe ser usable **sin GUI**, [ADR-0001](ADR-0001-four-tier-separation.md)).
Es distinto del terminal gráfico `winx-terminal` ([ADR-0059](ADR-0059-winx-terminal-react-mui.md)):
`winx-cmd` es el **intérprete**, no la ventana.

## Decisión

`subsystems/winx-cmd/` (C, clean-room de `cmd.exe`, Tier 1) provee:

- El intérprete de comandos completo (builtins, variables, redirección, `.bat`/`.cmd`).
- Un builtin de IA **`/?ai`** que actúa como **cliente AKI** ([ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)):
  `ai/winx_ai.{c,h}` construye JSON-RPC/MCP, parsea la respuesta y habla por el UNIX socket del AKI.

Reglas:

1. Tier 1: sin GUI; funciona en TTY. El socket AKI es IPC local, no red ([ADR-0003](ADR-0003-privacy-by-design.md)).
2. Clean-room: sin código de Microsoft; comportamiento observable como contrato.

## Consecuencias

- **Positivas**: shell Win32 nativo para TTY y scripts; acceso a la IA local desde la línea de comandos.
- **Riesgos**: falta cablear el builtin `/?ai` en `cmdtable.c`; paridad total con `cmd.exe` es trabajo continuo.

## Verificación

- Cliente AKI del builtin `/?ai`: unit test que compila con `-Werror` — commit `babc5cb`.
- [ ] Cablear `/?ai` en `cmdtable.c` y prueba E2E contra el daemon AKI.

## Referencias

- `subsystems/winx-cmd/README.md`, [ADR-0059](ADR-0059-winx-terminal-react-mui.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md).
