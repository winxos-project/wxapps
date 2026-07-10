# ADR-0050: SBOM (SPDX/CycloneDX) + atestación SLSA/in-toto por release

- **Estado**: aceptado
- **Tier afectado**: infra (build)
- **Autores**: @core-team
- **Fecha**: 2026-06-02
- **Documentos relacionados**: [docs/MEJORAS.md §14.4](../../archivo/docs/MEJORAS.md), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md)

## Contexto

WinX ya firma ISOs con **minisign** y persigue **builds reproducibles**
(ADR-0045), pero no genera un **SBOM** (Software Bill of Materials) ni
**atestación** verificable de la cadena de build. Sin SBOM no hay trazabilidad
binario→fuente; sin atestación no se puede detectar compromiso de cadena de
suministro de forma independiente.

Existe `toolchain/upstream-pins.lock` (TOML con url/sha/fecha por upstream) que
es la fuente natural del SBOM, y `*.winx.json` (manifiesto firmado por ISO).

## Decisión

Cada release genera:

1. **SBOM en SPDX 2.3 JSON y CycloneDX 1.5 JSON** a partir de
   `toolchain/upstream-pins.lock` + el manifiesto `*.winx.json` de la ISO.
2. **Atestación in-toto / SLSA** del pipeline reproducible (predicado con los
   hashes de entrada y el `repro-cert-<arch>.txt`).
3. El SBOM y la atestación se firman con la clave release minisign y se publican
   junto a la ISO (`<basename>.spdx.json`, `<basename>.cdx.json`,
   `<basename>.intoto.jsonl`).
4. Implementación inicial: script `toolchain/scripts/generate-sbom.py` (offline,
   sin red). Planificado para **v1.2**.

## Consecuencias

### Positivas
- Trazabilidad completa de cada binario de la ISO hasta su fuente y commit.
- Auditoría independiente y detección de compromisos de cadena de suministro.

### Negativas / riesgos
- El SBOM debe mantenerse sincronizado con los pins (job CI de verificación).

### Acciones derivadas
- [x] Script `toolchain/scripts/generate-sbom.py` (SPDX + CycloneDX desde pins + manifiesto).
- [x] Job CI que falla si el SBOM no cubre todos los pins (`.github/workflows/sbom.yml`, verifica cobertura + determinismo).
- [ ] Paso de atestación in-toto/SLSA en el pipeline reproducible.
- [ ] Firma minisign de SBOM + atestación y publicación junto a la ISO.

## Verificación

`generate-sbom.py` produce SPDX/CycloneDX válidos (validación de esquema);
cobertura = 100 % de los pins; atestación verificable con clave release.
Offline: `privacy-audit.yml` verde (cero red en generación).

## Referencias

- Documentos: [MEJORAS.md](../../archivo/docs/MEJORAS.md)
- ADRs relacionados: ADR-0045
