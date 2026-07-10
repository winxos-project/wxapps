# ADR-0024: Verified/measured boot multi-arquitectura + dm-verity

- **Estado**: aceptado
- **Tier afectado**: 0 + 1
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.4](../../archivo/docs/MEJORAS.md), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md), [ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md)

## Contexto

El diseño contempla Secure Boot (shim) en x86-64, pero la cadena de confianza de
arranque en **ARM64 (m1n1/U-Boot)** queda menos definida. La firma minisign cubre
hoy la ISO, pero no se extiende la verificación **desde el bootloader hasta el
rootfs** en tiempo de arranque.

## Decisión

Extender la verificación de integridad desde firmware hasta userspace (measured
boot) en **ambas arquitecturas**:

1. **x86-64**: UEFI Secure Boot (shim + clave WinX pinada).
2. **ARM64**: cadena m1n1/U-Boot con firma verificada de kernel + initramfs.
3. **dm-verity** sobre el rootfs de **solo lectura** (hash tree firmado con clave
   WinX), de modo que cualquier manipulación del sistema base se detecta en boot.
4. Compatible con el modelo A/B de ADR-0014 (cada slot con su árbol verity).
5. Planificado para **v1.4** (seguridad de arranque).

## Consecuencias

### Positivas
- Garantía de integridad desde firmware hasta userspace en ambas arch.
- Detección de manipulación del sistema base (rootfs RO verificado).

### Negativas / riesgos
- Gestión de claves de firmware (Secure Boot) en HW heterogéneo ARM64.
- Updates deben regenerar el árbol verity por slot (coordinar con ADR-0014).

### Acciones derivadas
- [ ] Generación de árbol dm-verity firmado en el pipeline de ISO.
- [ ] Cadena de arranque verificada ARM64 (m1n1/U-Boot) documentada.
- [ ] Claves WinX pinadas en shim (x86-64).

## Verificación

Boot con rootfs manipulado → dm-verity falla y bloquea/rollback; cadena de firma
verificada en QEMU (OVMF) y en HW ARM64 representativo.

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0045, ADR-0014
