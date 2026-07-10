# ADR-0077: Memoria persistente local para JarWinX Shell (SQLite cifrado)

- **Estado**: aceptado
- **Tier afectado**: 3 (JarWinX Shell / intelligence)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [INNOVATIONS.md §3](../INNOVATIONS.md) (mem0/letta/cognee), [ADR-0003](ADR-0003-privacy-by-design.md), [ADR-0042](ADR-0042-alia-llm-provider-v2.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)

> Formaliza la propuesta reservada como **ADR-0077** en INNOVATIONS.md §5.

---

## Contexto

JarWinX Shell no tiene memoria entre sesiones: el usuario repite contexto en cada
conversación. mem0, letta y cognee (INNOVATIONS §3) demuestran el valor de una capa
de memoria persistente local para agentes. La restricción innegociable es la
privacidad (ADR-0003): cero red, todo en el dispositivo.

## Decisión

### 1. Almacenamiento

- Memoria de usuario en `~/.config/jarwinx/memory.db`: **SQLite cifrado** (sqlcipher).
- Esquema **compatible con la API de mem0** para facilitar migración futura.
- **100 % local, cero llamadas de red.**

### 2. Tools AKI `memory.*`

Nuevas tools sujetas a confirmación explícita del usuario la primera vez:

- `memory.read` — recuperar contexto relevante.
- `memory.write` — persistir un hecho/preferencia.
- `memory.forget` — borrar (derecho al olvido, soporte de auditoría).

El acceso pasa por el AKI (auditado, ADR-0010/0056). El usuario puede inspeccionar y
purgar la memoria desde *Settings → IA*.

## Alternativas consideradas

### Alternativa A — Sin memoria persistente (status quo)
- Pros: máxima simplicidad y privacidad trivial.
- Contras: peor UX; el agente "olvida" todo.
- **Descartada**: el valor de la memoria local justifica el diseño con salvaguardas.

### Alternativa B — Memoria en servicio cloud (mem0 SaaS)
- Pros: gestionada.
- Contras: viola ADR-0003 (red + datos fuera del dispositivo).
- **Descartada**: incompatible con la privacidad por diseño.

## Consecuencias

### Positivas
- Continuidad de contexto entre sesiones sin coste de privacidad.
- API compatible con mem0 → portabilidad.

### Negativas / riesgos
- Gestión de la clave de cifrado (derivada del login del usuario; no en claro).
- Crecimiento del DB → política de retención/poda configurable.

### Acciones derivadas
- [ ] Esquema SQLite + capa sqlcipher; derivación de clave por usuario.
- [ ] Tools `memory.read/write/forget` con confirmación inicial.
- [ ] Panel *Settings → IA*: inspección y purga de memoria.
- [ ] Registrar en `docs/10_Catalogo_Servicios.md`.

## Verificación

- `tcpdump` durante uso de memoria → cero paquetes salientes.
- `memory.write` seguido de `memory.read` en otra sesión recupera el dato.
- `memory.forget` elimina el registro y deja traza en auditoría.
- El fichero `memory.db` es ilegible sin la clave (no texto en claro).

## Referencias

- Documentos: [INNOVATIONS.md](../INNOVATIONS.md), [MEJORAS.md §11.3/§12](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0003 (privacidad), ADR-0010/0056 (AKI), ADR-0042 (provider)
