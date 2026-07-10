# ADR-0081: `winx-api` — cliente HTTP/REST nativo (convierte Postman)

- **Estado**: aceptado
- **Tier afectado**: 2 (app de desarrollo)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [ADR-0036](ADR-0036-jarwinx-flow-nocode-engine.md), [docs/NATIVIZACION.md §3.2](../NATIVIZACION.md)

---

## Contexto

Postman es **propietario** (no OSI, viola ADR-0004) y su catálogo lo marca como
"evaluar alternativa OSS". Es una app de UI web (apta para P2). En vez de empaquetar
Bruno/Hoppscotch, se construye un cliente nativo que además comparte modelo con el
nodo HTTP de **JarWinX Flow** (ADR-0036).

## Decisión

Se crea **`winx-api`** (🟢 Nativo `.wxapp`):

- **UI `.wxapp`** React+MUI+Glass: colecciones, entornos, variables, historial,
  pruebas (assertions) y generación de snippets.
- **Modelo de petición compartido** con el nodo `HTTP Request` de JarWinX Flow:
  una colección `winx-api` se puede exportar como pasos de un flujo `.lflow`/`.jxf`.
- **Privacidad**: respeta la whitelist del Privacy Firewall; sin cuenta ni nube;
  colecciones en disco local (formato abierto, importable desde OpenAPI/Postman).

## Alternativas consideradas

### Alternativa A — Empaquetar Postman
- Pros: familiar.
- Contras: propietario (ADR-0004), telemetría, cuenta cloud. **Descartada**.

### Alternativa B — Empaquetar Bruno/Hoppscotch (OSI)
- Pros: OSI, menos desarrollo.
- Contras: sin integración con Flow/AKI; otro Electron/stack. **Descartada** a favor
  de nativo por la sinergia con Flow (ADR-0078 §4).

## Consecuencias

### Positivas
- Quita propietario; sinergia directa con JarWinX Flow; import desde OpenAPI/Postman.

### Negativas / riesgos
- Paridad de features con Postman (runners, mocks) → roadmap incremental.

### Acciones derivadas
- [ ] Modelo de petición/colección compartido con el nodo HTTP de Flow.
- [ ] Import de colecciones Postman + OpenAPI.
- [ ] UI `.wxapp` (colecciones, entornos, assertions, historial).

## Verificación

- Importa una colección Postman y una spec OpenAPI y ejecuta sus peticiones.
- Una petición de `winx-api` se exporta a un paso de flujo de JarWinX Flow.
- Peticiones a dominios no permitidos las bloquea el Privacy Firewall.

## Referencias

- ADRs relacionados: ADR-0078, ADR-0036 (Flow), ADR-0004 (licencias)
