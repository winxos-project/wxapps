# WinX Classroom (`winx-classroom`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr)
> **Propuesta**: catálogo §6 (innovación)

Modo educativo que explica los componentes del SO al usuario (qué hace cada proceso,
cómo funciona el kernel, los tiers) con ayuda de **JarWinX Shell**.

## Integración AKI (MCP-first)
Consume `process.list` (procesos en vivo para explicar) y JarWinX Shell (explicaciones).
Solo lectura; sin acciones sobre el sistema.

## Tarea a realizar
- [x] Lecciones interactivas: tiers, kernel/NT, AKI, servicios, privacidad.
- [ ] "Explica este proceso" sobre datos en vivo (`process.list`) vía JarWinX Shell.
- [ ] Recorridos guiados por las apps del sistema (sandbox de solo lectura).
- [ ] Contenido localizable (es_ES/en_US).

## Estructura
`src/App.tsx` (UI: cursos y lecciones interactivas con progreso, `GlassCard`) · `src/main.tsx` (entry) · `src/course.ts` (helpers de progreso `progress`/`overall`) · `tests/course.test.ts`. Sin sidecar (solo lectura, datos locales).

## Referencias
[NATIVIZACION.md](../../../docs/NATIVIZACION.md) · [10_Catalogo_Servicios §11.6](../../../docs/10_Catalogo_Servicios.md)


## Estado (2026-06-19)

🟢 **UI implementada**: cursos con lecciones interactivas (toggle de completado) y progreso por curso/global. App de solo lectura sin sidecar.
**Pendiente**: "Explica este proceso" en vivo vía JarWinX Shell y contenido localizable (es_ES/en_US).
