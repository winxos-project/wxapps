# ADR-0041: Criptografía post-cuántica en JarWinX Mesh (X25519 + ML-KEM)

- **Estado**: aceptado
- **Tier afectado**: 3 (Servicios — JarWinX Mesh)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.4](../../archivo/docs/MEJORAS.md), [08_InterWinX_com.md](../08_InterWinX_com.md), [apps/jarwinx-mesh](../../apps/jarwinx-mesh/README.md)

## Contexto

`jarwinx-mesh` (federación entre equipos WinX, protocolo `wxmesh/1`) es un
componente **real** que cifra tráfico entre nodos. El handshake actual es clásico
(curva elíptica). Frente a la amenaza **"harvest now, decrypt later"**, conviene
adoptar un esquema **híbrido post-cuántico** antes de que sea urgente.

## Decisión

El handshake de `wxmesh/1` adopta un KEM **híbrido**:

1. **X25519 + ML-KEM (Kyber, FIPS 203)** en modo híbrido — el secreto compartido
   combina ambos, de modo que romper uno no compromete la sesión.
2. Negociación de versión: `wxmesh/1` clásico sigue soportado; `wxmesh/1+pq`
   anunciado y preferido cuando ambos extremos lo soportan.
3. Sin dependencia de red externa ni servicios cloud (sigue siendo P2P local).
4. Planificado para **v1.3**.

## Consecuencias

### Positivas
- Confidencialidad a futuro frente a adversarios con cómputo cuántico.
- El modo híbrido conserva la seguridad clásica si ML-KEM tuviera fallos.

### Negativas / riesgos
- Mensajes de handshake mayores (claves ML-KEM); coste menor en LAN.
- Requiere una librería ML-KEM auditada y de licencia compatible (OSI).

### Acciones derivadas
- [ ] Integrar ML-KEM (FIPS 203) híbrido con X25519 en el handshake `wxmesh/1+pq`.
- [ ] Negociación/compatibilidad con nodos solo-clásicos.
- [ ] Vector de pruebas de interoperabilidad híbrido.

## Verificación

Handshake híbrido interoperable entre dos nodos WinX; fallback a clásico con un
nodo antiguo; cero tráfico hacia internet (`privacy-audit.yml` verde).

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md), [08_InterWinX_com.md](../08_InterWinX_com.md)
- ADRs relacionados: ADR-0004 (mesh)
