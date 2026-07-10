# WinX Security Audit (`winx-security-audit`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr)
> **Propuesta**: catálogo §6 (innovación) · **ADR**: [ADR-0016](../../../docs/decisions/ADR-0016-aki-hardened-isolation.md)

Ejecuta auditorías de seguridad locales: permisos de archivos, servicios activos,
reglas nftables y revisión del log de auditoría del AKI.

## Integración AKI (MCP-first)
Consume `fs.read_file`, `svc.list`, `net.firewall.list`; lee el log encadenado del AKI
(ADR-0016). Sin acciones destructivas (solo informe + recomendaciones).

## Tarea a realizar
- [ ] Chequeos: permisos sensibles, servicios expuestos, reglas firewall, SUID, etc.
- [ ] Verificación de integridad del log de auditoría AKI (hash-chain).
- [x] Informe con severidad + recomendaciones (accionables vía otras apps).
- [ ] Programación opcional de auditorías (JarWinX Flow).

## Estructura
`src/App.tsx` (UI: informe de hallazgos con severidad + recomendación ALIA y re-auditar, vía `ToolListApp`) · `src/main.tsx` (entry) · `src/audit.ts` (`summarize` + `recommendationFor`) · `src/sidecar.ts` (cliente TS `audit.*` — `list`/`run` — con fallback de datos demo) · `tests/` (`app.test.ts`, `audit.test.ts`).

> Sidecar Rust nativo aún no implementado (solo cliente TS con fallback demo). Chequeos reales (permisos/SUID/firewall) y verificación hash-chain del log AKI pendientes.

## Referencias
[ADR-0016](../../../docs/decisions/ADR-0016-aki-hardened-isolation.md) · [NATIVIZACION.md](../../../docs/NATIVIZACION.md)
