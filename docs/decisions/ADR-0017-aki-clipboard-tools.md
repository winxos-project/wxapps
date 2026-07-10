# ADR-0017: Grupo de tools MCP `clipboard.*` en AKI (Tier 2 obligatorio)

- **Estado**: aceptado
- **Tier afectado**: 0 (AKI) + 2 (Desktop)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Aprobación §8.3**: ratificado por humano (2026-06-02) — adición a la superficie MCP de `kernel/aki/`.
- **Documentos relacionados**: [apps/SDK/packages/@winxos/aki](../../apps/SDK/packages/@winxos/aki/README.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)

## Contexto

El catálogo MCP de AKI v1.0 está **congelado en 40 tools** (ADR-0008, RF3) y no

> **Catalogo AKI (nota 2026-06-18):** el catalogo VIGENTE es **v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). Estado de implementacion: **12 tools reales boot-verificadas / 31 ENOSYS** (NOTAS-INGENIERIA.md §9.25-9.26). Fuente canonica del catalogo: `kernel/aki/src/tools/` + `dispatch.rs`. El broker se reubica a daemon userspace `winx-akid` por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md).
incluye acceso al **portapapeles**. Apps de productividad legítimas (p. ej.
`winx-clipboard-manager`, gestores de snippets, utilidades de pegado) requieren
leer y escribir el portapapeles del compositor (Wayland `wl-clipboard`), algo que
hoy es imposible: `process.spawn` no captura stdout, así que no se puede leer el
contenido copiado.

El fichero fuente-de-verdad del catálogo
(`apps/SDK/packages/@winxos/aki/src/tools.d.ts`) indica explícitamente que las
nuevas tools se solicitan mediante **issue + ADR**.

> Toca la superficie MCP de `kernel/aki/` → requiere aprobación §8.3. Es una
> adición **aditiva**: no modifica ni elimina ninguna de las 40 tools congeladas
> de v1.0, por lo que no rompe la ABI de cliente existente.

## Decisión

El portapapeles es un recurso de sistema básico para cualquier escritorio. Se
añade el grupo `clipboard.*` al catálogo MCP de AKI como **grupo obligatorio de
Tier 2** (la primera capa donde existe compositor), no como extra opcional:

1. `clipboard.read` → `{ args: {}; result: string }` — texto actual del portapapeles.
2. `clipboard.write` → `{ args: { text: string }; result: void }`.
3. Sujeto a entitlement explícito en `manifest.winx.toml` (`mcp_tools`).
4. Implementación vía `wl-clipboard` en el compositor (Tier 2), expuesta por AKI.
5. Disponible siempre que haya GUI (Tier 2): toda ISO Desktop lo incluye. La
   adición se hace **directamente** en el catálogo canónico
   (`apps/SDK/packages/@winxos/aki/src/tools.d.ts`), ya ratificada §8.3; no se usan
   augmentaciones TS locales.

## Alternativas consideradas

### Alternativa A — `process.spawn` con `wl-paste`/`wl-copy`
- Pros: no toca el catálogo.
- Contras: `process.spawn` solo devuelve `{ pid }`, **no captura stdout** → no se
  puede leer el contenido del portapapeles. **Descartada porque** es inviable.

### Alternativa B — daemon propio de la app con su MCP tool
- Pros: aislado por app.
- Contras: cada app reimplementa acceso al compositor; duplicación y riesgo de
  permisos. **Descartada porque** el portapapeles es un recurso de sistema que
  debe mediarse de forma central por AKI.

## Consecuencias

### Positivas
- Habilita toda una clase de apps de productividad respetando privacidad.
- Acceso al portapapeles mediado y auditado por AKI (entitlements + log).

### Negativas / riesgos
- Amplía la superficie MCP (de 40 a 42 tools). El freeze de v1.0 (ADR-0008) se
  mantiene como registro histórico; esta es una adición ratificada §8.3 sobre él.
- El portapapeles puede contener datos sensibles → entitlement estricto + sin red.

### Acciones derivadas
- [x] Añadir `clipboard.read` / `clipboard.write` a `tools.d.ts` (catálogo canónico).
- [x] Eliminar la augmentación TS local de `winx-clipboard-manager`.
- [ ] Implementar el backend `wl-clipboard` en el compositor y exponerlo en AKI.
- [ ] Actualizar el dispatcher `kernel/aki/` con las dos tools (impl runtime).

## Verificación

`winx-clipboard-manager` lee/escribe el portapapeles real vía AKI; entitlement
ausente ⇒ llamada denegada; `privacy-audit.yml` verde (cero red).

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0010, ADR-0008
