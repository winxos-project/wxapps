# ADR-0023: Arranque paralelo e instrumentación de boot

- **Estado**: aceptado
- **Tier afectado**: 1 (Sistema Base)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.3](../../archivo/docs/MEJORAS.md), [ADR-0001](ADR-0001-four-tier-separation.md), [02_Sistema_Base.md](../02_Sistema_Base.md)

## Contexto

El objetivo de release es **boot a desktop <8 s** (NVMe x86-64). `winxos-init`
(PID 1) arranca los servicios del sistema (lsass/services/csrss) de forma
**secuencial**. Sin paralelización ni instrumentación, es difícil alcanzar el
objetivo y detectar regresiones de boot en CI.

## Decisión

`winxos-init` (PID 1) incorpora:

1. **Arranque paralelo** de servicios sin dependencias entre sí (grafo de
   dependencias explícito; los independientes arrancan concurrentemente).
2. **Instrumentación de boot**: timestamps por fase (kernel→init→servicios→sesión)
   expuestos en un log estructurado (`/run/winx/boot-timing.json`).
3. **Readahead** del rootfs para precargar binarios críticos.
4. Planificado para **v1.2** (cadena de suministro / arranque).

## Consecuencias

### Positivas
- Tiempos de arranque por debajo del objetivo.
- Diagnóstico de regresiones de boot en CI (comparación de fases).

### Negativas / riesgos
- El grafo de dependencias debe ser correcto (un orden mal declarado provoca carreras).

### Acciones derivadas
- [ ] Grafo de dependencias de servicios en `winxos-init` (paralelo donde sea seguro).
- [ ] Emisión de `boot-timing.json` por fase.
- [ ] Job CI que falla si el boot supera el presupuesto temporal.

## Verificación

`boot-timing.json` muestra fases concurrentes; tiempo total a sesión <8 s en
NVMe x86-64 (QEMU/HW). CI compara contra presupuesto y detecta regresión.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md), [02_Sistema_Base.md](../02_Sistema_Base.md)
- ADRs relacionados: ADR-0001
