# ADR-0070: Sincronización de configuración entre hosts cifrada sobre `jarwinx-mesh`

- **Estado**: aceptado
- **Tier afectado**: 3 (servicio `winx-syncd` sobre `jarwinx-mesh`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0038](ADR-0038-jarwinx-mesh-p2p-mdns.md),
  [ADR-0041](ADR-0041-mesh-postquantum-mlkem.md),
  [ADR-0016](ADR-0016-aki-hardened-isolation.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-10](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog pedía "sincronización de configuración entre hosts" (temas, dock, wallpaper,
preferencias). Hacerlo vía un servicio en la nube violaría ADR-0003. `jarwinx-mesh` ya ofrece
transporte cifrado intra-LAN ([ADR-0041]).

## Decisión

1. Un "**perfil de experiencia**" serializable y versionado (dock, wallpaper, tema, atajos,
   audio, idioma) se sincroniza entre hosts del mismo usuario.
2. El servicio `winx-syncd` (Tier 3) publica/recibe el perfil **cifrado sobre `jarwinx-mesh`**
   entre hosts emparejados; resolución *last-writer-wins* por timestamp.
3. Emparejamiento fuera de banda (código/QR) y lista de pares de confianza. **Nada sale de la
   LAN** salvo que el usuario configure un relay propio (self-host). Cero telemetría (ADR-0003).
4. Perfil **cifrado en reposo** + auditoría con el `AuditLog` encadenado existente ([ADR-0016]).
5. UI en Configuración: activar sync, elegir categorías, ver dispositivos, push/pull, conflictos.

## Consecuencias

**Positivas**: continuidad de experiencia entre máquinas sin nube; reaprovecha mesh PQC y
AuditLog.
**Negativas / a gestionar**: la resolución LWW puede perder cambios concurrentes — documentarlo;
el emparejamiento debe ser a prueba de errores.

## Referencias

`jarwinx-mesh` `wxmesh/1`, X25519 + ML-KEM-768, `AuditLog` BLAKE2s.
