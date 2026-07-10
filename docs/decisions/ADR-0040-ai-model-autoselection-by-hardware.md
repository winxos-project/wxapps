# ADR-0040: Selección automática de modelo IA por perfil de hardware

- **Estado**: aceptado
- **Tier afectado**: 3 (Servicios IA / intelligence)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.3](../../archivo/docs/MEJORAS.md), [apps/jarwinx-intelligence](../../apps/jarwinx-intelligence/README.md), [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md)

## Contexto

El default histórico (Llama 3 8B) es pesado para hardware modesto. `apps/jarwinx-intelligence`
**ya adopta Phi-4-mini-es** (3.8B, MIT, fuerte en razonamiento y español), por lo
que R2 está parcialmente cerrado. Falta la **selección automática por perfil de
hardware**: en equipos <16 GB RAM debe usarse el modelo ligero; con GPU/NPU
suficiente, modelos 7–8B.

## Decisión

`apps/jarwinx-intelligence` (motor del asistente) selecciona el modelo por defecto según
el perfil de hardware detectado:

1. **<16 GB RAM o sin acelerador** → Phi-4-mini-es (3.8B) por defecto.
2. **GPU/NPU + ≥16 GB RAM** → modelo 7–8B (opcional, descargable).
3. Selección **automática en primer arranque**, con override manual persistente
   en config local (sin red).
4. La detección reutiliza el backend de ADR-0015 (AKI/HW probe).
5. Planificado para **v1.1**.

## Consecuencias

### Positivas
- JarWinX Shell usable en mucho más hardware sin degradar la experiencia.
- Menor huella de memoria y arranque del asistente más rápido por defecto.

### Negativas / riesgos
- Heurística de perfilado debe ser conservadora (evitar OOM).

### Acciones derivadas
- [x] Módulo de detección de HW (RAM, GPU/NPU, VRAM) en `apps/jarwinx-intelligence` (`agent/providers/model-selection.ts`, `hardwareProfileFromEnv`).
- [x] Tabla de perfiles → modelo recomendado (`selectDefaultModel` + test `model-selection.test.ts`).
- [x] Override persistente vía `JARWINX_MODEL_ID` integrado en `LlmClientFactory` (`resolveDefaultModelId`).
- [ ] Sonda HW real vía AKI (ADR-0015) en vez de pistas de entorno.
- [ ] UI de override en JarWinX Shell / Settings.

## Verificación

Test unitario de la heurística (entradas de HW → modelo esperado); arranque real
en equipo <16 GB elige Phi-4-mini sin OOM.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0007, ADR-0015
