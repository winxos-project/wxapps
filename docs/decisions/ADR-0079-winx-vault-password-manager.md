# ADR-0079: `winx-vault` — gestor de contraseñas nativo (convierte KeePassXC)

- **Estado**: aceptado
- **Tier afectado**: 2 (app de escritorio) + 0 (tools AKI)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [ADR-0003](ADR-0003-privacy-by-design.md), [ADR-0017](ADR-0017-aki-clipboard-tools.md), [docs/NATIVIZACION.md §3.4](../NATIVIZACION.md)

---

## Contexto

KeePassXC (GPL-2.0+) es el gestor de contraseñas del catálogo. Es una app de
escritorio crítica para la privacidad pero (a) introduce copyleft fuerte en el Store
y (b) no se integra con el AKI ni con `winx-clipboard-manager`. El formato **KDBX**
es abierto, por lo que la interoperabilidad se preserva sin reescribir cripto.

## Decisión

Se crea **`winx-vault`** (🦀 Nativo Rust + `.wxapp`, patrón P1 de ADR-0078):

- **Núcleo Rust**: lectura/escritura **KDBX 4** vía crate `keepass`; KDF Argon2id;
  cifrado AES-256/ChaCha20 con crates **RustCrypto** (nunca cripto propia, ADR-0078 §1).
- **UI `.wxapp`** React+MUI+Glass.
- **Integración**: tools AKI `vault.list` / `vault.get` / `vault.put` (con
  confirmación y desbloqueo), y autollenado vía `winx-clipboard-manager` con borrado
  temporizado del portapapeles (ADR-0017).
- **Privacidad**: 100 % local; sin red salvo import/export explícito.

## Alternativas consideradas

### Alternativa A — Empaquetar KeePassXC
- Pros: cero desarrollo.
- Contras: GPL en el Store; sin AKI; look ajeno. **Descartada** (ADR-0078 §4: aporta las 3 palancas).

### Alternativa B — Formato propio en vez de KDBX
- Pros: control total.
- Contras: rompe interoperabilidad y obliga a diseñar/auditar un formato cripto nuevo.
- **Descartada**: KDBX es abierto y auditado.

## Consecuencias

### Positivas
- Quita GPL del Store; integración AKI/clipboard; Glass DS; interoperable (KDBX).

### Negativas / riesgos
- Manejo de cripto: mitigado usando crates auditadas y revisión de seguridad del núcleo.
- Paridad de features con KeePassXC (TOTP, attachments) → roadmap incremental.

### Acciones derivadas
- [ ] Núcleo Rust KDBX 4 (lectura/escritura, Argon2id, RustCrypto).
- [ ] Tools AKI `vault.*` con desbloqueo y confirmación.
- [ ] UI `.wxapp` + autollenado vía clipboard con borrado temporizado.
- [ ] Auditoría de seguridad del núcleo antes de GA.

## Verificación

- Abre y guarda un `.kdbx` creado por KeePassXC sin pérdida (round-trip).
- `vault.get` requiere desbloqueo; el portapapeles se borra tras N segundos.
- `tcpdump` → cero red salvo import/export explícito.

## Referencias

- ADRs relacionados: ADR-0078 (estrategia), ADR-0017 (clipboard), ADR-0003 (privacidad), ADR-0004 (licencias)
