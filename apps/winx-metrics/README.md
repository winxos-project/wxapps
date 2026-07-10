# WinX Metrics (`winx-metrics`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 3 (agente) + 2 (dashboard)
> **Stack**: 🦀 agente Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: Zabbix Agent (AGPL ⚠️) · **quita AGPL del catálogo**
> **ADR**: [ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md)

Agente de métricas nativo (Rust, MIT) + dashboard, en sinergia con `winx-taskmgr`.
Elimina el agente AGPL del catálogo. Grafana/Prometheus upstream para lo avanzado.

## Integración AKI (MCP-first)
Provee `metrics.list` / `metrics.read`. Consume `process.list` / `net.connections`.

## Tarea a realizar
- [ ] Agente Rust: CPU/RAM/disco/red/temperaturas + métricas Ollama/NPU/GPU.
- [x] Tools AKI `metrics.*`.
- [x] Dashboard `.wxapp` (reutilizar componentes de `winx-taskmgr`).
- [ ] Exportador opcional compatible Prometheus (local).

## Estructura
`src/App.tsx` (dashboard: carga, memoria, disco, procesos con auto-refresco 3 s) · `src/main.tsx` (entry) · `src/metrics.ts` (helpers de nivel/color de barras) · `src/sidecar.ts` (cliente TS `metrics.*`, con fallback de datos demo) · `tests/` (`app.test.ts`, `metrics.test.ts`) · `sidecar/` (agente Rust `winx-metricsd`: lee `/proc` en vivo — loadavg, meminfo, conteo de procesos — y sirve `metrics.snapshot` por JSON-RPC).

> El agente Rust ya lee CPU/RAM/procesos de `/proc`; disco, red, temperaturas y métricas Ollama/NPU/GPU siguen pendientes.

## Referencias
[ADR-0060](../../../docs/decisions/ADR-0060-catalog-nativization-strategy.md) · [NATIVIZACION §3.4/§3.5](../../../docs/NATIVIZACION.md)
