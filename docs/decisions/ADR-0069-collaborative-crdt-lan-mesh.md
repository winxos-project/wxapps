# ADR-0069: Escritura colaborativa CRDT local/LAN sobre `jarwinx-mesh` (sin nube)

- **Estado**: aceptado
- **Tier afectado**: 2 (editor) + 3 (`jarwinx-mesh`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0038](ADR-0038-jarwinx-mesh-p2p-mdns.md),
  [ADR-0041](ADR-0041-mesh-postquantum-mlkem.md),
  [ADR-0070](ADR-0070-config-sync-hosts.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-9](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog pedía "escritura colaborativa" con CRDT (Yjs) — pero típicamente sobre un servidor en
la nube, lo que choca con ADR-0003 (cero egress). WinX ya tiene `jarwinx-mesh` P2P intra-LAN
([ADR-0038]) con cifrado post-cuántico ([ADR-0041]).

## Decisión

1. La edición colaborativa usa **CRDT** (evaluar **Yjs**/`automerge`, OSI) en el editor de
   `jarwinx-files`.
2. El transporte es **local/LAN exclusivamente sobre `jarwinx-mesh`** (X25519 + ML-KEM-768,
   [ADR-0041]). **No** hay servidor en la nube ni relay por defecto (ADR-0003); descubrimiento de
   pares por mDNS ([ADR-0038]).
3. Presencia (cursores/colores por usuario), resolución de conflictos por el propio CRDT e
   historial local.

## Consecuencias

**Positivas**: colaboración en tiempo real sin comprometer privacidad; reaprovecha mesh PQC ya
verificado.
**Negativas / a gestionar**: limitado a la misma LAN salvo que el usuario despliegue un relay
propio (self-host); el merge CRDT añade peso al documento.

## Referencias

CRDT (Yjs / automerge), `jarwinx-mesh` `wxmesh/1`, mDNS-SD.
