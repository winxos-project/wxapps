# WinX Recall (`winx-recall`)

> **Estado**: ✅ implementado (funcional, parcial) · **Tier**: 3 (core) + 2 (GUI) · ⚠️ **requiere decisión de privacidad**
> **Stack**: 🦀 núcleo Rust + `.wxapp` React 18 + MUI v6 (winx-jr) con **UI de consentimiento**
> **Convierte/integra**: screenpipe (MIT, ya es Rust) · 100 % local
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) + [ADR-0003](../../../docs/decisions/ADR-0003-privacy-by-design.md)

Historial local de pantalla/audio con búsqueda IA (fork/integración de screenpipe).
**Opt-in explícito** con UI de consentimiento; sin él no captura nada. 100 % local.

## Integración AKI (MCP-first)
Provee `recall.search` / `recall.timeline` (sujeto a consentimiento). Consume `fs.read_file`.

## Tarea a realizar
- [ ] **UI de consentimiento explícita** (opt-in por defecto OFF) + zonas/apps excluidas.
- [ ] Núcleo Rust: captura local (fork/integración screenpipe), índice cifrado.
- [ ] Tools AKI `recall.*` con confirmación; borrado/retención configurable.
- [ ] Búsqueda IA local (sin red).
- [ ] Auditoría de privacidad antes de GA (decisión de equipo).

## Estructura
`src/App.tsx` (UI: visor de línea temporal con búsqueda por texto y agrupado por hora) · `src/main.tsx` (entry) · `src/timeline.ts` (helpers puros `filterSnapshots`/`groupByHour`) · `tests/timeline.test.ts`. Sin sidecar: el núcleo Rust (captura/índice cifrado) aún no está implementado.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [ADR-0003](../../../docs/decisions/ADR-0003-privacy-by-design.md) · [NATIVIZACION §3.5](../../../docs/NATIVIZACION.md)


## Estado (2026-06-19)

🟢 **Visor de línea temporal implementado** (búsqueda por texto + agrupado por hora, datos locales demo).
**Pendiente**: UI de consentimiento explícita (opt-in OFF por defecto), núcleo Rust (fork/integración screenpipe + índice cifrado), tools AKI `recall.*` y búsqueda IA local.
