# ADR-0058: Modelo de hosts segmentados y bundles firmados inter-tier

- Estado: aceptado
- Tier afectado: transversal (arquitectura de despliegue)
- Autores: @core-team
- Fecha: 2026-06-05
- Supersede / Consolida: —
- Gate §8.3: Parcial (bundles firmados implican `release.key` §8.3 signing ceremony)
- Documentos relacionados: [ADR-0044](ADR-0044-store-and-update-server.md) (Store + Update server), [ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md) (rootfs A/B), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) (builds reproducibles + firma), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) (ABI freeze RF3)

---

## Contexto

WinX OS tiene 4 tiers con componentes en distintos lenguajes y runtimes.
El despliegue actual muele todo en un único rootfs, dificultando:
- Actualización atómica de un tier sin recompilar los otros.
- Verificación de integridad por tier (no solo por ISO completa).
- Distribución incremental en canales delta.

## Decisión

### 1. Bundles por tier

Cada tier se empaqueta en un **bundle firmado** con `release.key` (Ed25519 minisign):

| Bundle           | Contenido                                              | Firma   |
|------------------|--------------------------------------------------------|---------|
| `tier0.bundle`   | kernel bzImage + initrd + AKI + HAL                    | `release.key` |
| `tier1.bundle`   | libc, ntdll, DLLs Win32, lsass, csrss, services, pkg   | `release.key` |
| `tier2.bundle`   | compositor, apps React+MUI, panel, launcher, settings   | `release.key` |
| `tier3.bundle`   | jarwinx-shell, meet, mesh, speech, intelligence, jr    | `release.key` |
| `tier4.bundle`   | vscodium.wxpkg + addons oficiales firmados              | `store.key` |

### 2. Hosts segmentados en producción

Cada bundle se sirve desde un host CDN diferente:

```
cdn.winxos.eu/tier0/<version>/tier0.bundle
cdn.winxos.eu/tier1/<version>/tier1.bundle
cdn.winxos.eu/tier2/<version>/tier2.bundle
cdn.winxos.eu/tier3/<version>/tier3.bundle
cdn.winxos.eu/addons/<name>/<version>/<name>.wxpkg
```

### 3. Verificación en `winxos-update`

```
winxos-update apply tier2 --version 1.0.1
```
1. Descarga `tier2.bundle` + `tier2.bundle.minisig` de CDN.
2. Verifica firma con `keys.winxos.eu/release.pub`.
3. Extrae en `@staging/tier2/`.
4. Swap en próximo boot (ver [ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md) btrfs A/B).

### 4. ISO completa = ensamblado de bundles

`build-live-iso.sh` descarga (o usa artefactos locales) los 4 bundles y los ensambla en el rootfs del live ISO.

## Consecuencias

- El proceso de `release.key` signing ceremony se documenta en `SECURITY.md §signing` (§8.3).
- `winxos-update` debe verificar firmas antes de cualquier write en `@staging`.
- Tier 4 addons firmados con `store.key` distinto de `release.key`.

## Referencias

- [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) — builds reproducibles y firma.
- [ADR-0044](ADR-0044-store-and-update-server.md) — Store y Update server.
- [ADR-0014](ADR-0014-btrfs-ab-rootfs-atomic-updates.md) — rootfs btrfs A/B con updates atómicos.
- [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) — ABI freeze v1 (RF3).
