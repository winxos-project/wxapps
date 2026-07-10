# ADR-0076: AKI Hooks System (pre/post tool execution)

- **Estado**: aceptado
- **Tier afectado**: 0 (AKI)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [INNOVATIONS.md §2](../INNOVATIONS.md) (Goose hooks), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0016](ADR-0016-aki-hardened-isolation.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)

> Formaliza la propuesta reservada como **ADR-0076** en INNOVATIONS.md §5.
> Toca la superficie AKI → requiere **aprobación humana §8.3** antes de implementar.

---

## Contexto

El AKI ejecuta tools MCP sin puntos de extensión pre/post. El análisis de Goose
(INNOVATIONS §2.C) demuestra que un sistema de hooks es esencial para: validación de
inputs, transformación de outputs, eventos inter-subsistema y enriquecimiento de
auditoría. El AKI ya tiene un log append-only con hash encadenado (ADR-0016), pero no
hay forma de interponer lógica alrededor de cada invocación.

> **Alineación con ADR-0056**: dado que el broker AKI se reclasifica a daemon
> userspace (`winx-akid`), los hooks se implementan **en el daemon userspace**, no
> como código de módulo kernel. Esto reduce el riesgo respecto a la propuesta
> original (que asumía hooks en Ring 0).

## Decisión

### 1. Trait `AkiHook` en `winx-akid`

```rust
pub trait AkiHook: Send + Sync {
    fn pre_invoke(&self, ctx: &InvokeCtx) -> Result<(), AkiError>;
    fn post_invoke(&self, ctx: &InvokeCtx, result: &ToolResult);
}
```

- **Pre-hook**: valida (p. ej. que el path de `fs.write` esté dentro del sandbox
  declarado en el manifest `.wxapp`). Puede abortar la invocación.
- **Post-hook**: emite eventos al bus `@winxos/interwinx` (p. ej. `pkg.install` →
  notifica al gestor de paquetes) y enriquece el log de auditoría con contexto de app.

### 2. Registro y firma

Los hooks se cargan como **módulos firmados** con la clave de release WinX
(minisign, ADR-0045). Sin firma válida no se cargan. El orden de ejecución es
determinista y declarado.

## Alternativas consideradas

### Alternativa A — Sin hooks (status quo)
- Pros: superficie mínima.
- Contras: validación y eventos quedan dispersos en cada tool; no extensible.
- **Descartada**: bloquea casos de seguridad y de integración inter-subsistema.

### Alternativa B — Hooks como módulos kernel
- Pros: ninguno claro tras ADR-0056.
- Contras: máxima superficie de ataque en Ring 0.
- **Descartada**: ADR-0056 mueve el broker a userspace; los hooks lo siguen.

## Consecuencias

### Positivas
- Punto único para reforzar seguridad (path-jail) y emitir eventos.
- Auditoría enriquecida sin tocar cada tool.

### Negativas / riesgos
- Un hook mal escrito puede degradar la latencia de toda invocación → presupuesto de
  tiempo por hook + bypass de emergencia documentado.
- Superficie de carga de módulos → mitigada con firma obligatoria.

### Acciones derivadas
- [ ] **§8.3**: aprobación humana para tocar la superficie AKI.
- [ ] Implementar el trait `AkiHook` en `winx-akid` (base `aki-shim`, ADR-0053).
- [ ] Pre-hook de path-jail + post-hook de eventos `@winxos/interwinx`.
- [ ] Verificación de firma de hooks (minisign).

## Verificación

- Un `fs.write` fuera del sandbox declarado es bloqueado por el pre-hook.
- Un `pkg.install` dispara el evento post-hook esperado.
- Un módulo de hook sin firma válida no se carga.

## Referencias

- Documentos: [INNOVATIONS.md](../INNOVATIONS.md), [MEJORAS.md §12](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0010, ADR-0016 (log encadenado), ADR-0056 (daemon userspace), ADR-0045 (firma)
