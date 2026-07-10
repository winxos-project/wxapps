# ADR-0074: Firmware no-libre en la ISO — excepción acotada a ADR-0004

- **Estado**: aceptado (2026-06-18, aprobación §8.3 concedida — excepción a política de licencias)
- **Tier afectado**: infra (ISO) / transversal
- **Autores**: @maintainers-iso
- **Fecha**: 2026-06-18

## Contexto

[ADR-0004](ADR-0004-license-and-osi-only-dependencies.md) exige dependencias solo OSI y
[ADR-0003](ADR-0003-privacy-by-design.md) privacidad por diseño. Pero el arranque gráfico en
hardware real requiere **firmware de GPU no-libre**: en Intel moderno la **GuC/HuC es
obligatoria** (sin ella i915 no expone render-node → sin `/dev/dri/renderD*` → el escritorio
cae a Weston). En Debian Trixie ese firmware se separó a **`firmware-intel-graphics`**
(no está en `firmware-misc-nonfree`). Igual aplica a `firmware-amd-graphics`. Sin estos
blobs, la experiencia WinX no arranca en GPUs Intel/AMD comunes.

## Decisión

1. Se permite incluir **firmware de dispositivo no-libre estrictamente necesario para el
   arranque y la funcionalidad de hardware** (GPU GuC/HuC/DMC, Wi-Fi, etc.) en la ISO live,
   como **excepción acotada y documentada** a ADR-0004. En concreto: `firmware-intel-graphics`,
   `firmware-amd-graphics` y `firmware-misc-nonfree`.
2. La excepción **se limita a firmware redistribuible** (no a software de userspace ni a
   componentes con telemetría). El firmware **no abre red** y no viola ADR-0003.
3. Debe declararse en el **SBOM** (ADR-0050) con su licencia, y listarse en
   `THIRD-PARTY-NOTICES.md`.
4. **No se ofrece un perfil de ISO "100% libre" separado.** El proyecto **asume el firmware
   propietario redistribuible** como parte de la ISO base: es la opción pragmática para
   garantizar arranque gráfico acelerado en el hardware común (Intel/AMD). Mantener un perfil
   libre paralelo añade superficie de build y QA sin demanda real (ponytail/YAGNI). Si en el
   futuro surge esa necesidad, se reabrirá con un ADR específico.

## Alternativas consideradas

### Alternativa A — ISO 100% libre (única o como perfil paralelo)
- Pros: cumple ADR-0004 a rajatabla.
- Contras: el escritorio no arranca acelerado en Intel/AMD modernos; inaceptable para v1.0.
- **Descartada** (también como perfil opcional, decisión 2026-06-18): se asume el firmware
  propietario redistribuible en la ISO base; no se mantiene una variante libre paralela.

### Alternativa B — Descarga de firmware en primer arranque
- Contras: requiere red (contra deny-all/ADR-0003 en primer boot) y complica el live.

## Consecuencias

### Positivas
- Arranque gráfico acelerado en HW real; excepción trazable en SBOM + notices.

### Negativas / riesgos
- Desviación de "solo OSI"; mitigada por el alcance (solo firmware redistribuible, sin red).

### Acciones derivadas
- [x] Aprobación §8.3 concedida (2026-06-18).
- [ ] Listar el firmware incluido en `THIRD-PARTY-NOTICES.md` y en el SBOM por release.

## Verificación

- Build: `update-initramfs` sin `Possible missing firmware` críticos; `renderD128` presente.
- Auditoría de licencias: cada blob con su licencia en el SBOM.

## Referencias

- ADRs relacionados: ADR-0003, ADR-0004, ADR-0050, ADR-0073
- NOTAS-INGENIERIA.md §9.23
