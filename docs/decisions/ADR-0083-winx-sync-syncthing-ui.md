# ADR-0083: `winx-sync` — UI nativa de Syncthing sobre su REST API

- **Estado**: aceptado
- **Tier afectado**: 2 (GUI) + 3 (servicio)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [docs/NATIVIZACION.md §3.4](../NATIVIZACION.md)

---

## Contexto

Syncthing (MPL-2.0, OSI) ya está en el catálogo y su **core de sincronización es
probado y sensible** → guardarraíl ADR-0078 §5: **no se reescribe**. Lo que sí
conviene nativizar es su **UI web** (genérica, ajena a WinXOS) por un frontend Glass
integrado, conservando el daemon Syncthing y su **REST API**.

## Decisión

Se crea **`winx-sync`** (🟢 Nativo `.wxapp`, reskin sobre API):

- **UI `.wxapp`** React+MUI+Glass que consume la **REST API** de Syncthing (carpetas,
  dispositivos, estado, conflictos, versiones).
- **Core Syncthing se mantiene** como servicio Tier 3 (daemon upstream, sin fork).
- **Integración**: tool AKI `sync.status` para que JarWinX Shell informe del estado.
- `winx-notes` puede declarar una carpeta sincronizada vía `winx-sync` (caso de uso
  ya citado en el catálogo).

## Alternativas consideradas

### Alternativa A — Usar la UI web de Syncthing tal cual
- Pros: cero desarrollo.
- Contras: look ajeno, sin Glass ni AKI. **Descartada** (ADR-0078 §4b/§4a).

### Alternativa B — Reescribir el motor de sync
- Pros: ninguno.
- Contras: inviable e inseguro. **Descartada** (guardarraíl ADR-0078 §5).

## Consecuencias

### Positivas
- Experiencia Glass + AKI conservando el motor probado; esfuerzo contenido.

### Negativas / riesgos
- Acoplamiento a la REST API de Syncthing → fijar versión soportada y degradar con
  mensaje claro si la API cambia.

### Acciones derivadas
- [ ] Cliente de la REST API de Syncthing + UI `.wxapp` Glass.
- [ ] Tool AKI `sync.status`.
- [ ] Integración de carpeta sincronizada en `winx-notes`.

## Verificación

- Añade/edita una carpeta y un dispositivo desde la UI; se refleja en Syncthing.
- `sync.status` devuelve el estado de sincronización real.
- Si el daemon Syncthing está caído, la UI degrada con `unavailable` (no crash).

## Referencias

- ADRs relacionados: ADR-0078 (estrategia), ADR-0004 (licencias)
