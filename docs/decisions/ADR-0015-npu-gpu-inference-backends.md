# ADR-0015: Backends de inferencia acelerada por NPU/GPU (Vulkan + NPU)

- **Estado**: aceptado
- **Tier afectado**: 0 (AKI) + 3 (JarWinX Shell / intelligence)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.3](../../archivo/docs/MEJORAS.md), [INNOVATIONS.md](../INNOVATIONS.md), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)

## Contexto

La inferencia local (Ollama + llama.cpp) corre hoy en CPU. El hardware ARM64
objetivo (Snapdragon X Elite, Apple Neural Engine, NPUs Intel/AMD) y las GPU
modernas quedan sin explotar. **Vulkan compute** ofrece aceleración
multiplataforma; los backends NPU específicos aportan eficiencia adicional. Todo
manteniendo inferencia **100 % local** (ADR-0003).

## Decisión

Añadir backends de aceleración a la pila de inferencia:

1. **Vulkan compute** como backend acelerado multiplataforma (x86-64 + aarch64).
2. Backends **NPU específicos** donde existan (selección por capacidad de HW).
3. El **AKI** detecta el hardware y selecciona el backend óptimo en arranque del
   servicio de inferencia; degrada a CPU si no hay acelerador.
4. Empaquetar `ollama.wxpkg` con Vulkan habilitado.
5. Planificado para **v1.1** (rendimiento IA).

## Consecuencias

### Positivas
- Tokens/s mucho mayores y menor consumo en laptops ARM64.
- Extiende la pestaña IA de `winx-taskmgr` (tokens/s, VRAM → +uso NPU).

### Negativas / riesgos
- Variabilidad de drivers Vulkan/NPU por HW; matriz de pruebas amplia.

### Acciones derivadas
- [ ] Build de Ollama/llama.cpp con backend Vulkan.
- [ ] Detección de HW + selección de backend en AKI.
- [ ] Métrica NPU en `winx-taskmgr` (pestaña IA).

## Verificación

Benchmark tokens/s CPU vs Vulkan vs NPU en HW representativo; `privacy-audit.yml`
verde (cero red). Fallback a CPU verificado.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md), [INNOVATIONS.md](../INNOVATIONS.md)
- ADRs relacionados: ADR-0003, ADR-0010, ADR-0040
