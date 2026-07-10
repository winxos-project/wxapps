# ADR-0014: Rootfs con snapshots A/B (btrfs/bcachefs) y updates atómicos

- **Estado**: aceptado
- **Tier afectado**: 0 + infra (Update)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Supersedes**: —
- **Documentos relacionados**: [docs/MEJORAS.md §14.2](../../archivo/docs/MEJORAS.md), [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md), [12_FileSystem.md](../12_FileSystem.md)

## Contexto

WinX System Update aspira a rollback offline-first, pero el diseño no fija el
mecanismo de snapshots a nivel de filesystem. El daemon `winxos-update` aún no
existe en el código (descrito sin directorio). Sin un mecanismo atómico, un
update fallido de Tier 0/1 puede dejar el sistema sin arrancar.

Modelos de referencia: ChromeOS (A/B con dm-verity) y openSUSE MicroOS
(btrfs + snapper + transactional-update).

## Decisión

Adoptar un rootfs con **subvolúmenes A/B sobre btrfs** (bcachefs como ruta
experimental futura) para el sistema base:

1. Dos slots (A/B): el update se escribe en el slot inactivo y se conmuta al
   reiniciar; si el boot falla, **rollback automático** al slot previo.
2. Integración con los canales `stable`/`beta`/`nightly` del Update Server.
3. El daemon `winxos-update` (a crear) orquesta descarga → verificación minisign
   → escritura en slot inactivo → marca boot-once → confirmación tras boot OK.
4. Encaja con dm-verity del rootfs RO (ADR-0024 / S3).
5. Planificado para **v2.0** (rebase mayor), compatible con A/B desde el instalador.

## Alternativas consideradas

### Alternativa A — Updates in-place sobre ext4
- Pros: simple; ya en uso en la ISO live.
- Contras: no atómico; sin rollback; riesgo de brick en updates Tier 0/1.
- Descartada porque: contradice el objetivo de update offline-first con rollback.

### Alternativa B — OSTree (libostree)
- Pros: probado (Fedora Silverblue); deduplicación por contenido.
- Contras: modelo de árbol inmutable distinto al layout NT/WinX; mayor fricción con `.wxpkg`.
- Descartada (por ahora) porque: btrfs A/B encaja mejor con el modelo de slots y dm-verity.

## Consecuencias

### Positivas
- Updates de Tier 0/1 verdaderamente atómicos con rollback instantáneo.
- Snapshots locales para puntos de restauración del usuario.

### Negativas / riesgos
- Doble ocupación de espacio (dos slots).
- btrfs requiere configuración cuidadosa (subvolúmenes, snapshots, quota).

### Acciones derivadas
- [ ] ADR de daemon `winxos-update` (orquestación A/B).
- [ ] `winxos-installer`: opción de layout btrfs A/B.
- [ ] Definir esquema de subvolúmenes en `12_FileSystem.md`.
- [ ] Hook de confirmación boot-once en `winxos-init`.

## Verificación

Update simulado con slot corrupto → boot detecta fallo → rollback automático al
slot previo (test en QEMU). Verificación de firma minisign antes de conmutar slot.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md), [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md), [12_FileSystem.md](../12_FileSystem.md)
- ADRs relacionados: ADR-0044, ADR-0024
